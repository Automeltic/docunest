import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = Router();

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/)
});

const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional()
});

router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    const projects = await prisma.project.findMany({
      where: {
        members: {
          some: {
            userId: req.user!.id
          }
        }
      },
      include: {
        versions: {
          orderBy: { publishedAt: 'desc' },
          take: 1,
          select: {
            version: true,
            publishedAt: true,
            commitSha: true
          }
        },
        _count: {
          select: { versions: true }
        }
      },
      skip,
      take: limit,
      orderBy: { updatedAt: 'desc' }
    });

    const total = await prisma.project.count({
      where: {
        members: {
          some: {
            userId: req.user!.id
          }
        }
      }
    });

    res.json({
      data: projects.map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        slug: p.slug,
        latestVersion: p.versions[0] || null,
        versionCount: p._count.versions,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching projects:', error);
    res.status(500).json({ error: { message: 'Failed to fetch projects' } });
  }
});

router.post('/', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const { name, description, slug } = parsed.data;

    const existing = await prisma.project.findUnique({ where: { slug } });
    if (existing) {
      throw new AppError(400, 'Project slug already exists', 'SLUG_EXISTS');
    }

    const project = await prisma.project.create({
      data: {
        name,
        description,
        slug,
        members: {
          create: {
            userId: req.user!.id,
            role: 'ADMIN'
          }
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, email: true, displayName: true }
            }
          }
        }
      }
    });

    res.status(201).json(project);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }
    throw error;
  }
});

router.get('/:slug', authenticate, async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug },
      include: {
        versions: {
          orderBy: { publishedAt: 'desc' },
          take: 10
        },
        members: {
          include: {
            user: {
              select: { id: true, email: true, displayName: true, avatarUrl: true }
            }
          }
        }
      }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const membership = project.members.find(m => m.userId === req.user!.id);
    if (!membership && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Access denied', 'FORBIDDEN');
    }

    res.json(project);
  } catch (error) {
    throw error;
  }
});

router.put('/:slug', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = UpdateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug },
      include: {
        members: true
      }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const membership = project.members.find(m => m.userId === req.user!.id);
    if (!membership || !['ADMIN', 'EDITOR'].includes(membership.role)) {
      throw new AppError(403, 'Insufficient permissions', 'FORBIDDEN');
    }

    const updated = await prisma.project.update({
      where: { id: project.id },
      data: parsed.data
    });

    res.json(updated);
  } catch (error) {
    throw error;
  }
});

router.delete('/:slug', authenticate, async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug },
      include: {
        members: true
      }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const membership = project.members.find(m => m.userId === req.user!.id);
    if (!membership || membership.role !== 'ADMIN') {
      throw new AppError(403, 'Only admins can delete projects', 'FORBIDDEN');
    }

    await prisma.project.delete({
      where: { id: project.id }
    });

    res.status(204).send();
  } catch (error) {
    throw error;
  }
});

export { router as projectRoutes };
