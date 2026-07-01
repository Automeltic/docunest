import { Router, Request, Response } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '../index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = Router();

const CreateWebhookSchema = z.object({
  projectId: z.string().uuid(),
  url: z.string().url(),
  events: z.array(z.enum(['version.published', 'comment.created', 'user.joined'])),
  secret: z.string().optional()
});

const UpdateWebhookSchema = z.object({
  url: z.string().url().optional(),
  events: z.array(z.enum(['version.published', 'comment.created', 'user.joined'])).optional(),
  active: z.boolean().optional()
});

router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    const userProjects = await prisma.project.findMany({
      where: {
        members: {
          some: {
            userId: req.user!.id
          }
        }
      },
      select: { id: true }
    });

    const projectIds = userProjects.map(p => p.id);

    const webhooks = await prisma.webhook.findMany({
      where: {
        projectId: { in: projectIds }
      }
    });

    res.json(webhooks);
  } catch (error) {
    throw error;
  }
});

router.post('/', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = CreateWebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
      include: { members: true }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const membership = project.members.find(m => m.userId === req.user!.id);
    if (!membership || membership.role !== 'ADMIN') {
      throw new AppError(403, 'Only admins can manage webhooks', 'FORBIDDEN');
    }

    const secret = parsed.data.secret || crypto.randomBytes(32).toString('hex');

    const webhook = await prisma.webhook.create({
      data: {
        projectId: parsed.data.projectId,
        url: parsed.data.url,
        events: parsed.data.events,
        secret
      }
    });

    res.status(201).json({
      ...webhook,
      secret
    });
  } catch (error) {
    throw error;
  }
});

router.put('/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = UpdateWebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const webhook = await prisma.webhook.findUnique({
      where: { id: req.params.id },
      include: { project: { include: { members: true } } }
    });

    if (!webhook) {
      throw new AppError(404, 'Webhook not found', 'NOT_FOUND');
    }

    const membership = webhook.project.members.find(m => m.userId === req.user!.id);
    if (!membership || membership.role !== 'ADMIN') {
      throw new AppError(403, 'Only admins can manage webhooks', 'FORBIDDEN');
    }

    const updated = await prisma.webhook.update({
      where: { id: webhook.id },
      data: parsed.data
    });

    res.json(updated);
  } catch (error) {
    throw error;
  }
});

router.delete('/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const webhook = await prisma.webhook.findUnique({
      where: { id: req.params.id },
      include: { project: { include: { members: true } } }
    });

    if (!webhook) {
      throw new AppError(404, 'Webhook not found', 'NOT_FOUND');
    }

    const membership = webhook.project.members.find(m => m.userId === req.user!.id);
    if (!membership || membership.role !== 'ADMIN') {
      throw new AppError(403, 'Only admins can manage webhooks', 'FORBIDDEN');
    }

    await prisma.webhook.delete({
      where: { id: webhook.id }
    });

    res.status(204).send();
  } catch (error) {
    throw error;
  }
});

export async function triggerWebhooks(
  projectId: string,
  event: string,
  payload: any
): Promise<void> {
  const webhooks = await prisma.webhook.findMany({
    where: {
      projectId,
      active: true,
      events: { has: event }
    }
  });

  for (const webhook of webhooks) {
    const signature = webhook.secret
      ? crypto
          .createHmac('sha256', webhook.secret)
          .update(JSON.stringify(payload))
          .digest('hex')
      : '';

    try {
      await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Docunest-Signature': signature,
          'X-Docunest-Event': event
        },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      console.error(`Webhook delivery failed for ${webhook.url}:`, error);
    }
  }
}

export { router as webhookRoutes };
