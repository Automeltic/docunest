import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = Router();

const CreateCommentSchema = z.object({
  content: z.string().min(1),
  endpointId: z.string().uuid().optional(),
  versionId: z.string().uuid().optional()
});

const UpdateCommentSchema = z.object({
  content: z.string().min(1)
});

router.get('/:slug/versions/:version/comments', authenticate, async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const version = await prisma.version.findFirst({
      where: {
        projectId: project.id,
        version: req.params.version
      }
    });

    if (!version) {
      throw new AppError(404, 'Version not found', 'NOT_FOUND');
    }

    const endpointId = req.query.endpointId as string | undefined;

    const comments = await prisma.comment.findMany({
      where: {
        versionId: version.id,
        endpointId: endpointId || undefined
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true
          }
        },
        endpoint: {
          select: {
            id: true,
            method: true,
            path: true
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    res.json(comments);
  } catch (error) {
    throw error;
  }
});

router.post('/:slug/versions/:version/comments', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = CreateCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug },
      include: { members: true }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const membership = project.members.find(m => m.userId === req.user!.id);
    if (!membership && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Access denied', 'FORBIDDEN');
    }

    const version = await prisma.version.findFirst({
      where: {
        projectId: project.id,
        version: req.params.version
      }
    });

    if (!version) {
      throw new AppError(404, 'Version not found', 'NOT_FOUND');
    }

    const comment = await prisma.comment.create({
      data: {
        content: parsed.data.content,
        versionId: version.id,
        endpointId: parsed.data.endpointId,
        userId: req.user!.id
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true
          }
        },
        endpoint: {
          select: {
            id: true,
            method: true,
            path: true
          }
        }
      }
    });

    res.status(201).json(comment);
  } catch (error) {
    throw error;
  }
});

router.put('/:slug/versions/:version/comments/:commentId', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = UpdateCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const comment = await prisma.comment.findUnique({
      where: { id: req.params.commentId }
    });

    if (!comment) {
      throw new AppError(404, 'Comment not found', 'NOT_FOUND');
    }

    if (comment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Cannot edit others comments', 'FORBIDDEN');
    }

    const updated = await prisma.comment.update({
      where: { id: comment.id },
      data: { content: parsed.data.content },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true
          }
        }
      }
    });

    res.json(updated);
  } catch (error) {
    throw error;
  }
});

router.delete('/:slug/versions/:version/comments/:commentId', authenticate, async (req: Request, res: Response) => {
  try {
    const comment = await prisma.comment.findUnique({
      where: { id: req.params.commentId }
    });

    if (!comment) {
      throw new AppError(404, 'Comment not found', 'NOT_FOUND');
    }

    if (comment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Cannot delete others comments', 'FORBIDDEN');
    }

    await prisma.comment.delete({
      where: { id: comment.id }
    });

    res.status(204).send();
  } catch (error) {
    throw error;
  }
});

export { router as commentRoutes };
