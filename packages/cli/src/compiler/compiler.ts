import * as fs from 'fs';
import * as path from 'path';
import YAML from 'yaml';
import type { OpenAPISpec, EndpointInfo } from '../parser/types.js';
import { buildOpenAPISpec } from '../parser/parser-engine.js';

export interface CompilerOptions {
  title?: string;
  version?: string;
  description?: string;
  baseUrl?: string;
  output?: string;
  format?: 'json' | 'yaml';
  includeServer?: boolean;
}

export function compileEndpoints(endpoints: EndpointInfo[], options: CompilerOptions = {}): OpenAPISpec {
  const spec = buildOpenAPISpec(endpoints, {
    title: options.title,
    version: options.version,
    description: options.description,
    baseUrl: options.baseUrl
  });

  return spec;
}

export function compileToFile(
  spec: OpenAPISpec,
  outputPath: string,
  format: 'json' | 'yaml' = 'json'
): void {
  const outputDir = path.dirname(outputPath);
  if (outputDir && !fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  let output: string;
  if (format === 'yaml') {
    output = YAML.stringify(spec, { indent: 2, lineWidth: 0 });
  } else {
    output = JSON.stringify(spec, null, 2);
  }

  fs.writeFileSync(outputPath, output, 'utf-8');
}

export function validateSpec(spec: OpenAPISpec): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!spec.openapi || !spec.openapi.startsWith('3.')) {
    errors.push('Invalid OpenAPI version. Must be 3.x.x');
  }

  if (!spec.info || !spec.info.title) {
    errors.push('Missing required field: info.title');
  }

  if (!spec.info || !spec.info.version) {
    errors.push('Missing required field: info.version');
  }

  if (!spec.paths || typeof spec.paths !== 'object') {
    errors.push('Missing required field: paths');
  }

  if (spec.paths) {
    for (const [pathKey, pathItem] of Object.entries(spec.paths)) {
      if (!pathKey.startsWith('/')) {
        errors.push(`Path must start with '/': ${pathKey}`);
      }

      const validMethods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];
      for (const method of Object.keys(pathItem as Record<string, unknown>)) {
        if (!validMethods.includes(method.toLowerCase())) {
          errors.push(`Invalid HTTP method: ${method}`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function mergeSpecs(baseSpec: OpenAPISpec, newSpec: OpenAPISpec): OpenAPISpec {
  const merged: OpenAPISpec = {
    ...baseSpec,
    info: {
      ...baseSpec.info,
      ...newSpec.info
    },
    servers: [
      ...(baseSpec.servers || []),
      ...(newSpec.servers || [])
    ],
    paths: {
      ...baseSpec.paths,
      ...newSpec.paths
    },
    components: {
      schemas: {
        ...(baseSpec.components?.schemas || {}),
        ...(newSpec.components?.schemas || {})
      }
    }
  };

  return merged;
}

export function extractComponents(spec: OpenAPISpec): Record<string, unknown> {
  const components: Record<string, unknown> = {};

  if (spec.components?.schemas) {
    components.schemas = spec.components.schemas;
  }

  return components;
}
