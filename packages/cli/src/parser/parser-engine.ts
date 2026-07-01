import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import type { Annotation, ParsedFile, EndpointInfo, OpenAPISpec } from './types.js';
import { parseJsdocAnnotations } from './jsdoc-parser.js';
import { parseDecoratorAnnotations } from './decorator-parser.js';

export interface ParserOptions {
  includePatterns?: string[];
  excludePatterns?: string[];
  fileTypes?: string[];
}

export async function parseFiles(
  basePath: string,
  options: ParserOptions = {}
): Promise<ParsedFile[]> {
  const {
    includePatterns = [],
    excludePatterns = [],
    fileTypes = ['ts', 'js', 'tsx', 'jsx']
  } = options;

  const allPatterns = [
    ...fileTypes.map(ext => `**/*.${ext}`),
    ...includePatterns
  ];

  const excludeAll = [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.git/**',
    '**/coverage/**',
    '**/*.d.ts',
    ...excludePatterns
  ];

  const files = await glob(allPatterns, {
    cwd: basePath,
    ignore: excludeAll,
    absolute: true
  });

  const parsedFiles: ParsedFile[] = [];

  for (const file of files) {
    const content = await fs.promises.readFile(file, 'utf-8');
    const annotations = parseContent(content, file);
    const relativePath = path.relative(basePath, file);

    parsedFiles.push({
      path: relativePath,
      absolutePath: file,
      content,
      annotations
    });
  }

  return parsedFiles;
}

export function parseContent(content: string, filePath: string): Annotation[] {
  const jsdocAnnotations = parseJsdocAnnotations(content, filePath);
  const decoratorAnnotations = parseDecoratorAnnotations(content, filePath);

  return [...jsdocAnnotations, ...decoratorAnnotations];
}

export function extractEndpoints(parsedFiles: ParsedFile[]): EndpointInfo[] {
  const endpoints: EndpointInfo[] = [];
  const operationIdMap = new Map<string, number>();

  for (const file of parsedFiles) {
    for (const annotation of file.annotations) {
      if (annotation.type === 'endpoint') {
        let operationId = annotation.operationId || '';
        if (operationId) {
          const count = operationIdMap.get(operationId) || 0;
          if (count > 0) {
            operationId = `${operationId}_${count + 1}`;
          }
          operationIdMap.set(operationId, count + 1);
        }

        endpoints.push({
          method: annotation.method,
          path: annotation.path,
          summary: annotation.summary,
          description: annotation.description,
          operationId,
          tags: annotation.tags || [],
          parameters: annotation.parameters || [],
          requestBody: annotation.requestBody,
          responses: annotation.responses,
          deprecated: annotation.deprecated || false
        });
      }
    }
  }

  return endpoints;
}

export function buildOpenAPISpec(
  endpoints: EndpointInfo[],
  options: {
    title?: string;
    version?: string;
    description?: string;
    baseUrl?: string;
  } = {}
): OpenAPISpec {
  const {
    title = 'My API',
    version = '1.0.0',
    description = 'API Documentation',
    baseUrl = ''
  } = options;

  const spec: OpenAPISpec = {
    openapi: '3.0.3',
    info: {
      title,
      version,
      description
    },
    paths: {},
    servers: baseUrl ? [{ url: baseUrl }] : [],
    components: {
      schemas: {}
    }
  };

  for (const endpoint of endpoints) {
    if (!spec.paths[endpoint.path]) {
      spec.paths[endpoint.path] = {};
    }

    const pathItem = spec.paths[endpoint.path];
    const method = endpoint.method.toLowerCase() as keyof typeof pathItem;

    if (typeof pathItem[method] === 'object') {
      continue;
    }

    pathItem[method] = {
      summary: endpoint.summary,
      description: endpoint.description,
      operationId: endpoint.operationId,
      tags: endpoint.tags,
      parameters: endpoint.parameters,
      requestBody: endpoint.requestBody,
      responses: endpoint.responses,
      deprecated: endpoint.deprecated
    };
  }

  return spec;
}
