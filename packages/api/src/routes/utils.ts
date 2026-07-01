export interface SpecEndpoint {
  method: string;
  path: string;
  summary?: string;
  description?: string;
  operationId?: string;
  tags?: string[];
  parameters?: any[];
  requestBody?: any;
  responses?: Record<string, any>;
  deprecated?: boolean;
}

export function extractEndpoints(spec: any): SpecEndpoint[] {
  const endpoints: SpecEndpoint[] = [];
  const paths = spec?.paths || {};

  for (const [path, pathItem] of Object.entries(paths)) {
    if (typeof pathItem !== 'object') continue;

    const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];

    for (const method of methods) {
      if (!(method in (pathItem as object))) continue;

      const operation = (pathItem as Record<string, any>)[method];
      if (!operation) continue;

      endpoints.push({
        method: method.toUpperCase(),
        path,
        summary: operation.summary,
        description: operation.description,
        operationId: operation.operationId,
        tags: operation.tags,
        parameters: operation.parameters,
        requestBody: operation.requestBody,
        responses: operation.responses,
        deprecated: operation.deprecated || false
      });
    }
  }

  return endpoints;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 50);
}

export function validateOpenAPISpec(spec: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!spec?.openapi || !spec.openapi.startsWith('3.')) {
    errors.push('Invalid OpenAPI version. Must be 3.x.x');
  }

  if (!spec?.info?.title) {
    errors.push('Missing required field: info.title');
  }

  if (!spec?.info?.version) {
    errors.push('Missing required field: info.version');
  }

  if (!spec?.paths || typeof spec.paths !== 'object') {
    errors.push('Missing or invalid paths');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
