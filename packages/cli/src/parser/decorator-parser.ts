import type { Annotation, EndpointAnnotation } from './types.js';

const DECORATOR_PATTERNS = {
  http: /(?:@(?:Get|Post|Put|Patch|Delete|Options|Head|All|HttpCode)\s*\(\s*['"]([^'"]+)['"]\s*(?:,\s*['"]([^'"]+)['"])?\s*\))|(?:@(?:Get|Post|Put|Patch|Delete|Options|Head|All)\s*\(\s*(?:@|['"]([^'"]+)['"])\s*\))/gi,
  route: /@(?:Route|HttpCode|Headers)\s*\(\s*['"]([^'"]+)['"]\s*(?:,\s*['"]([^'"]+)['"])?\s*\)/g,
  controller: /@Controller\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  body: /@(?:Body|Param|Query|Headers)\s*\(\s*(?:['"])?([^)'\"]+)?(?:['"])?\s*\)/g,
  schema: /@Schema\s*\(\s*\{([^}]+)\}\s*\)/g,
  summary: /@Summary\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  description: /@Description\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  tags: /@Tags\s*\(\s*\[([^\]]+)\]\s*\)/g,
  operationId: /@OperationId\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  deprecated: /@Deprecated\s*\(\s*\)/g,
  response: /@Response\s*\(\s*(\d{3})\s*,?\s*['"]?([^'")\s]+)?['"]?\s*(?:,\s*\{[^}]+\})?\s*\)/g
};

export function parseDecoratorAnnotations(content: string, filePath: string): Annotation[] {
  const annotations: Annotation[] = [];
  const lines = content.split('\n');

  const controllers = extractControllers(content, filePath);
  const endpoints = extractEndpoints(content, filePath, controllers);

  annotations.push(...controllers);
  annotations.push(...endpoints);

  return annotations;
}

function extractControllers(content: string, filePath: string): Annotation[] {
  const controllers: Annotation[] = [];
  const pattern = /(?:^|\n)\s*@(?:Controller|UseInterceptors)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match;

  while ((match = pattern.exec(content)) !== null) {
    const lineNumber = content.substring(0, match.index).split('\n').length;
    controllers.push({
      type: 'endpoint',
      description: `Controller prefix: ${match[1]}`,
      raw: match[0],
      line: lineNumber,
      filePath
    });
  }

  return controllers;
}

function extractEndpoints(content: string, filePath: string, controllers: Annotation[]): EndpointAnnotation[] {
  const endpoints: EndpointAnnotation[] = [];
  const lines = content.split('\n');

  let currentControllerPrefix = '';
  let currentTags: string[] = [];
  let currentSummary = '';
  let currentDescription = '';
  let currentOperationId = '';
  let currentDeprecated = false;
  let currentParameters: any[] = [];
  let currentRequestBody: any = undefined;
  let currentResponses: Record<string, any> = {};

  const httpMethodMap: Record<string, string> = {
    Get: 'GET',
    Post: 'POST',
    Put: 'PUT',
    Patch: 'PATCH',
    Delete: 'DELETE',
    Options: 'OPTIONS',
    Head: 'HEAD',
    All: 'GET'
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const controllerMatch = line.match(/@Controller\s*\(\s*['"]([^'"]+)['"]\s*\)/);
    if (controllerMatch) {
      currentControllerPrefix = controllerMatch[1];
      continue;
    }

    const tagsMatch = line.match(/@Tags\s*\(\s*\[([^\]]+)\]\s*\)/);
    if (tagsMatch) {
      currentTags = tagsMatch[1].split(',').map(t => t.trim().replace(/['"]/g, ''));
      continue;
    }

    const summaryMatch = line.match(/@Summary\s*\(\s*['"]([^'"]+)['"]\s*\)/);
    if (summaryMatch) {
      currentSummary = summaryMatch[1];
      continue;
    }

    const descMatch = line.match(/@Description\s*\(\s*['"]([^'"]+)['"]\s*\)/);
    if (descMatch) {
      currentDescription = descMatch[1];
      continue;
    }

    const opIdMatch = line.match(/@OperationId\s*\(\s*['"]([^'"]+)['"]\s*\)/);
    if (opIdMatch) {
      currentOperationId = opIdMatch[1];
      continue;
    }

    if (/\@Deprecated\s*\(\s*\)/.test(line)) {
      currentDeprecated = true;
      continue;
    }

    const paramMatch = line.match(/@(?:Param|Query|Headers)\s*\(\s*(?:['"])?([^)'\"]+)?(?:['"])?\s*\)/);
    if (paramMatch) {
      const [, paramName] = paramMatch;
      const paramType = line.includes('@Param') ? 'path' : line.includes('@Headers') ? 'header' : 'query';
      currentParameters.push({
        name: paramName,
        in: paramType,
        required: true,
        schema: { type: 'string' }
      });
      continue;
    }

    const bodyMatch = line.match(/@Body\s*\(\s*\)/);
    if (bodyMatch) {
      currentRequestBody = {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' }
          }
        }
      };
      continue;
    }

    const responseMatch = line.match(/@Response\s*\(\s*(\d{3})\s*,?\s*['"]?([^'")\s]+)?['"]?\s*(?:,\s*)?/);
    if (responseMatch) {
      const [, statusCode, description] = responseMatch;
      currentResponses[statusCode] = {
        description: description || 'Response',
        content: {
          'application/json': {
            schema: { type: 'object' }
          }
        }
      };
      continue;
    }

    const httpMethodMatch = line.match(/@(Get|Post|Put|Patch|Delete|Options|Head|All)\s*\(\s*['"]([^'"]+)['"]\s*(?:,\s*['"]([^'"]+)['"])?\s*\)/);
    if (httpMethodMatch) {
      const methodDecorator = httpMethodMatch[1];
      const routePath = httpMethodMatch[2];
      const method = httpMethodMap[methodDecorator] || 'GET';

      let fullPath = routePath;
      if (currentControllerPrefix && !routePath.startsWith('/')) {
        fullPath = `${currentControllerPrefix.replace(/\/$/, '')}/${routePath}`;
      }
      if (!fullPath.startsWith('/')) {
        fullPath = '/' + fullPath;
      }

      const annotation: EndpointAnnotation = {
        type: 'endpoint',
        method,
        path: fullPath,
        summary: currentSummary || undefined,
        description: currentDescription || undefined,
        operationId: currentOperationId || undefined,
        tags: currentTags.length > 0 ? currentTags : undefined,
        parameters: currentParameters.length > 0 ? currentParameters : undefined,
        requestBody: currentRequestBody,
        responses: Object.keys(currentResponses).length > 0 ? currentResponses : undefined,
        deprecated: currentDeprecated,
        raw: line,
        line: i + 1,
        filePath
      };

      endpoints.push(annotation);

      currentSummary = '';
      currentDescription = '';
      currentOperationId = '';
      currentDeprecated = false;
      currentParameters = [];
      currentRequestBody = undefined;
      currentResponses = {};
      currentTags = [];

      continue;
    }

    if (line.trim().startsWith('async') || line.trim().startsWith('async ') || line.match(/^\s*(public|private|protected)?\s*\w+\s*\(/)) {
      if (currentSummary || currentDescription || currentResponses) {
      }
    }
  }

  return endpoints;
}

export function isDecoratorLine(line: string): boolean {
  return /^\s*@/.test(line) || /@\w+\s*\([^)]*\)/.test(line);
}
