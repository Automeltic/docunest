import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = Router();

const UpdateUserSchema = z.object({
  displayName: z.string().min(1).max(255).optional(),
  role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).optional()
});

router.get('/', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        _count: {
          select: {
            memberships: true,
            comments: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(users);
  } catch (error) {
    throw error;
  }
});

router.get('/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        memberships: {
          include: {
            project: {
              select: { id: true, name: true, slug: true }
            }
          }
        }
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

router.put('/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = UpdateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    if (req.params.id !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Cannot update other users', 'FORBIDDEN');
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: parsed.data,
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true
      }
    });

    res.json(user);
  } catch (error) {
    throw error;
  }
});

router.delete('/:id', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  try {
    if (req.params.id === req.user!.id) {
      throw new AppError(400, 'Cannot delete yourself', 'CANNOT_DELETE_SELF');
    }

    const user = await prisma.user.findUnique({
      where: { id: req.params.id }
    });

    if (!user) {
      throw new AppError(404, 'User not found', 'NOT_FOUND');
    }

    await prisma.user.delete({
      where: { id: req.params.id }
    });

    res.status(204).send();
  } catch (error) {
    throw error;
  }
});

export { router as userRoutes };
