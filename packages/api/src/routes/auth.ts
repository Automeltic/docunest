import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../index.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { AppError } from '../middleware/error.js';
import { nanoid } from 'nanoid';

const router = Router();

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(1).max(255).optional()
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string()
});

router.post('/register', authLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const { email, password, displayName } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(400, 'Email already registered', 'EMAIL_EXISTS');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email,
        displayName: displayName || email.split('@')[0],
        authProvider: 'local',
        authId: nanoid(),
        passwordHash: hashedPassword
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true
      }
    });

    const token = generateToken(user.id);

    res.status(201).json({
      user,
      token
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }
    throw error;
  }
});

router.post('/login', authLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { sessions: true }
    });

    if (!user || !user.passwordHash) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    const token = generateToken(user.id);

    await prisma.session.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role
      },
      token
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }
    throw error;
  }
});

router.post('/login/oauth/:provider', async (req: Request, res: Response) => {
  try {
    const { provider } = req.params;
    const { code } = req.body;

    if (!['github', 'google'].includes(provider)) {
      throw new AppError(400, 'Unsupported OAuth provider', 'INVALID_PROVIDER');
    }

    let accessToken: string;
    let oauthUser: any;

    if (provider === 'github') {
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code
        })
      });

      const tokenData = await tokenResponse.json();
      accessToken = tokenData.access_token;

      const userResponse = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json'
        }
      });

      oauthUser = await userResponse.json();
    } else if (provider === 'google') {
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          code,
          grant_type: 'authorization_code',
          redirect_uri: `${process.env.API_URL}/auth/callback/google`
        })
      });

      const tokenData = await tokenResponse.json();
      accessToken = tokenData.access_token;

      const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      });

      oauthUser = await userResponse.json();
    }

    let user = await prisma.user.findFirst({
      where: {
        authProvider: provider,
        authId: String(oauthUser.id)
      }
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: oauthUser.email || `${provider}_${oauthUser.id}@placeholder.com`,
          displayName: oauthUser.name || oauthUser.login || 'User',
          avatarUrl: oauthUser.avatar_url,
          authProvider: provider,
          authId: String(oauthUser.id)
        }
      });
    }

    const token = generateToken(user.id);

    await prisma.session.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('OAuth error:', error);
    throw new AppError(500, 'OAuth authentication failed', 'OAUTH_ERROR');
  }
});

router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        createdAt: true
      }
    });

    if (!user) {
      throw new AppError(404, 'User not found', 'NOT_FOUND');
    }

    res.json(user);
  } catch (error) {
    throw error;
  }
});

router.post('/logout', authenticate, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader) {
      const token = authHeader.substring(7);
      await prisma.session.deleteMany({
        where: { token }
      });
    }

    res.status(204).send();
  } catch (error) {
    throw error;
  }
});

function generateToken(userId: string): string {
  const jwtSecret = process.env.JWT_SECRET || 'development-secret';
  return jwt.sign({ userId }, jwtSecret, { expiresIn: '7d' });
}

export { router as authRoutes };
