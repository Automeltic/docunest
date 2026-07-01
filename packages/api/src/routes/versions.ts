import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';
import { extractEndpoints } from './utils.js';

const router = Router();

const PublishVersionSchema = z.object({
  version: z.string().min(1),
  commitSha: z.string().optional(),
  spec: z.any()
});

router.get('/:slug/versions', authenticate, async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    const versions = await prisma.version.findMany({
      where: { projectId: project.id },
      include: {
        endpoints: {
          select: {
            id: true,
            method: true,
            path: true,
            summary: true,
            tags: true
          }
        },
        _count: {
          select: { comments: true }
        }
      },
      skip,
      take: limit,
      orderBy: { publishedAt: 'desc' }
    });

    const total = await prisma.version.count({
      where: { projectId: project.id }
    });

    res.json({
      data: versions.map(v => ({
        id: v.id,
        version: v.version,
        commitSha: v.commitSha,
        publishedAt: v.publishedAt,
        createdAt: v.createdAt,
        endpointCount: v.endpoints.length,
        commentCount: v._count.comments
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    throw error;
  }
});

router.post('/:slug/versions', authenticate, async (req: Request, res: Response) => {
  try {
    const parsed = PublishVersionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid input', 'VALIDATION_ERROR');
    }

    const { version, commitSha, spec } = parsed.data;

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

    const existingVersion = await prisma.version.findUnique({
      where: {
        projectId_version: {
          projectId: project.id,
          version
        }
      }
    });

    if (existingVersion) {
      throw new AppError(400, 'Version already exists', 'VERSION_EXISTS');
    }

    const endpoints = extractEndpoints(spec);

    const newVersion = await prisma.version.create({
      data: {
        projectId: project.id,
        version,
        commitSha,
        spec,
        endpoints: {
          create: endpoints.map(ep => ({
            method: ep.method,
            path: ep.path,
            summary: ep.summary,
            description: ep.description,
            operationId: ep.operationId,
            parameters: ep.parameters,
            requestBody: ep.requestBody,
            responses: ep.responses,
            tags: ep.tags || [],
            deprecated: ep.deprecated || false
          }))
        }
      },
      include: {
        endpoints: true,
        project: {
          select: { slug: true }
        }
      }
    });

    res.status(201).json({
      id: newVersion.id,
      version: newVersion.version,
      commitSha: newVersion.commitSha,
      publishedAt: newVersion.publishedAt,
      endpointCount: newVersion.endpoints.length,
      portalUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/projects/${project.slug}/versions/${newVersion.version}`
    });
  } catch (error) {
    throw error;
  }
});

router.get('/:slug/versions/:version', authenticate, async (req: Request, res: Response) => {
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
      },
      include: {
        endpoints: true,
        project: {
          select: { slug: true, name: true }
        }
      }
    });

    if (!version) {
      throw new AppError(404, 'Version not found', 'NOT_FOUND');
    }

    res.json(version);
  } catch (error) {
    throw error;
  }
});

router.get('/:slug/versions/:version/diff', authenticate, async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { slug: req.params.slug }
    });

    if (!project) {
      throw new AppError(404, 'Project not found', 'NOT_FOUND');
    }

    const baseVersion = await prisma.version.findFirst({
      where: {
        projectId: project.id,
        version: req.params.version
      }
    });

    if (!baseVersion) {
      throw new AppError(404, 'Version not found', 'NOT_FOUND');
    }

    const compareVersionParam = req.query.compare as string;
    let compareVersion;

    if (compareVersionParam) {
      compareVersion = await prisma.version.findFirst({
        where: {
          projectId: project.id,
          version: compareVersionParam
        }
      });
    } else {
      const allVersions = await prisma.version.findMany({
        where: { projectId: project.id },
        orderBy: { publishedAt: 'desc' }
      });

      const currentIndex = allVersions.findIndex(v => v.id === baseVersion.id);
      if (currentIndex > 0) {
        compareVersion = allVersions[currentIndex + 1];
      }
    }

    if (!compareVersion) {
      res.json({
        base: baseVersion.spec,
        compare: null,
        diff: null,
        message: 'No previous version to compare'
      });
      return;
    }

    const diff = generateDiff(baseVersion.spec, compareVersion.spec);

    res.json({
      base: {
        version: compareVersion.version,
        spec: compareVersion.spec
      },
      compare: {
        version: baseVersion.version,
        spec: baseVersion.spec
      },
      diff
    });
  } catch (error) {
    throw error;
  }
});

router.get('/:slug/versions/:version/endpoints', authenticate, async (req: Request, res: Response) => {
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

    const endpoints = await prisma.endpoint.findMany({
      where: { versionId: version.id },
      orderBy: [{ path: 'asc' }, { method: 'asc' }]
    });

    res.json(endpoints);
  } catch (error) {
    throw error;
  }
});

router.get('/:slug/versions/:version/endpoints/:endpointId', authenticate, async (req: Request, res: Response) => {
  try {
    const endpoint = await prisma.endpoint.findUnique({
      where: { id: req.params.endpointId },
      include: {
        version: {
          include: {
            project: {
              select: { slug: true }
            }
          }
        }
      }
    });

    if (!endpoint) {
      throw new AppError(404, 'Endpoint not found', 'NOT_FOUND');
    }

    if (endpoint.version.project.slug !== req.params.slug) {
      throw new AppError(404, 'Endpoint not found', 'NOT_FOUND');
    }

    res.json(endpoint);
  } catch (error) {
    throw error;
  }
});

function generateDiff(spec1: any, spec2: any): any {
  const diff: any = {
    added: {},
    removed: {},
    modified: {}
  };

  const paths1 = spec1?.paths || {};
  const paths2 = spec2?.paths || {};

  for (const path of Object.keys(paths2)) {
    if (!paths1[path]) {
      diff.added[path] = paths2[path];
    } else {
      const pathDiff = compareObjects(paths1[path], paths2[path]);
      if (Object.keys(pathDiff).length > 0) {
        diff.modified[path] = pathDiff;
      }
    }
  }

  for (const path of Object.keys(paths1)) {
    if (!paths2[path]) {
      diff.removed[path] = paths1[path];
    }
  }

  return diff;
}

function compareObjects(obj1: any, obj2: any, path = ''): any {
  const diff: any = {};

  const allKeys = new Set([...Object.keys(obj1 || {}), ...Object.keys(obj2 || {})]);

  for (const key of allKeys) {
    const currentPath = path ? `${path}.${key}` : key;

    if (!(key in obj1)) {
      diff[key] = { type: 'added', value: obj2[key] };
    } else if (!(key in obj2)) {
      diff[key] = { type: 'removed', value: obj1[key] };
    } else if (typeof obj1[key] !== typeof obj2[key]) {
      diff[key] = { type: 'modified', old: obj1[key], new: obj2[key] };
    } else if (typeof obj1[key] === 'object' && obj1[key] !== null) {
      const nestedDiff = compareObjects(obj1[key], obj2[key], currentPath);
      if (Object.keys(nestedDiff).length > 0) {
        diff[key] = nestedDiff;
      }
    } else if (obj1[key] !== obj2[key]) {
      diff[key] = { type: 'modified', old: obj1[key], new: obj2[key] };
    }
  }

  return diff;
}

export { router as versionRoutes };
