import type { Annotation, EndpointAnnotation, ParameterAnnotation } from './types.js';

const JSDOC_PATTERN = /\/\*\*([\s\S]*?)\*\//g;
const PARAM_PATTERN = /@param(?:\s+\{([^}]+)\})?\s+(?:\[)?(\w+)(?:=\s*([^\]]+))?(?:\])?/g;
const RETURNS_PATTERN = /@returns?(?:\s+\{([^}]+)\})?\s+(.*)/g;
const EXAMPLE_PATTERN = /@example\s+(.*)/g;
const ENDPOINT_METHOD_PATTERN = /@(get|post|put|patch|delete|options|head)\s+(['"`])?(\/[^'"`\s]+)\2/g;
const PATH_PARAM_PATTERN = /\{([^}]+)\}/g;
const DECORATOR_PATTERN = /@(Get|Post|Put|Patch|Delete|Options|Head|All)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const ROUTE_PATTERN = /@(Route|HttpCode)\s*\(\s*['"]([^'"]+)['"]\s*(?:,\s*['"]([^'"]+)['"])?\s*\)/g;

export function parseJsdocAnnotations(content: string, filePath: string): Annotation[] {
  const annotations: Annotation[] = [];
  const lines = content.split('\n');
  const jsdocBlocks = content.matchAll(JSDOC_PATTERN);

  for (const block of jsdocBlocks) {
    const fullBlock = block[0];
    const blockContent = block[1];
    const blockStartIndex = block.index || 0;

    let blockLine = 1;
    let charCount = 0;
    for (let i = 0; i < lines.length; i++) {
      charCount += lines[i].length + 1;
      if (charCount >= blockStartIndex) {
        blockLine = i + 1;
        break;
      }
    }

    const description = extractDescription(blockContent);
    if (description) {
      annotations.push({
        type: 'endpoint',
        description,
        raw: fullBlock,
        line: blockLine,
        filePath
      });
    }

    let paramMatch;
    const paramRegex = new RegExp(PARAM_PATTERN.source, 'g');
    while ((paramMatch = paramRegex.exec(blockContent)) !== null) {
      const paramType = paramMatch[1] || 'string';
      const paramName = paramMatch[2];
      const paramDefault = paramMatch[3];

      annotations.push({
        type: 'parameter',
        name: paramName,
        description: extractParamDescription(blockContent, paramName),
        raw: fullBlock,
        line: blockLine,
        filePath
      });
    }

    let endpointMatch;
    const endpointRegex = new RegExp(ENDPOINT_METHOD_PATTERN.source, 'g');
    while ((endpointMatch = endpointRegex.exec(blockContent)) !== null) {
      const method = endpointMatch[1].toLowerCase();
      const rawPath = endpointMatch[3];
      const path = sanitizePath(rawPath);

      const endpointAnnotation: EndpointAnnotation = {
        type: 'endpoint',
        method,
        path,
        summary: extractSummary(blockContent),
        description: extractMethodDescription(blockContent),
        operationId: extractOperationId(blockContent, method, path),
        tags: extractTags(blockContent),
        parameters: extractParameters(blockContent),
        requestBody: extractRequestBody(blockContent),
        responses: extractResponses(blockContent),
        deprecated: checkDeprecated(blockContent),
        raw: fullBlock,
        line: blockLine,
        filePath
      };

      annotations.push(endpointAnnotation);
    }
  }

  return annotations;
}

function extractDescription(block: string): string | null {
  const lines = block.split('\n').map(l => l.replace(/^\s*\*\s?/, '').trim());
  const descriptionLines: string[] = [];
  let foundTag = false;

  for (const line of lines) {
    if (line.startsWith('@')) {
      foundTag = true;
      break;
    }
    if (line && !foundTag) {
      descriptionLines.push(line);
    }
  }

  return descriptionLines.length > 0 ? descriptionLines.join(' ').trim() : null;
}

function extractMethodDescription(block: string): string | undefined {
  const lines = block.split('\n').map(l => l.replace(/^\s*\*\s?/, '').trim());
  const descriptionLines: string[] = [];
  let foundTag = false;

  for (const line of lines) {
    if (line.startsWith('@')) {
      foundTag = true;
    } else if (!foundTag && line) {
      descriptionLines.push(line);
    }
  }

  return descriptionLines.length > 0 ? descriptionLines.join(' ').trim() : undefined;
}

function extractSummary(block: string): string | undefined {
  const summaryMatch = block.match(/@summary\s+(.+)/i);
  return summaryMatch ? summaryMatch[1].trim() : undefined;
}

function extractOperationId(block: string, method: string, path: string): string | undefined {
  const opIdMatch = block.match(/@operationId\s+(.+)/i);
  if (opIdMatch) {
    return opIdMatch[1].trim();
  }

  const cleanPath = path.replace(/[\/{}]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return `${method}_${cleanPath}`;
}

function extractTags(block: string): string[] | undefined {
  const tags: string[] = [];
  const tagRegex = /@tag\s+(.+)/gi;
  let match;

  while ((match = tagRegex.exec(block)) !== null) {
    tags.push(match[1].trim());
  }

  return tags.length > 0 ? tags : undefined;
}

function extractParamDescription(block: string, paramName: string): string | undefined {
  const lines = block.split('\n');
  let captureNext = false;
  let currentParam = '';

  for (const line of lines) {
    const trimmed = line.replace(/^\s*\*\s?/, '').trim();

    if (trimmed.startsWith('@param')) {
      const match = trimmed.match(/@param(?:\s+\{[^}]+\})?\s+(?:\[)?(\w+)/);
      if (match && match[1] === paramName) {
        currentParam = paramName;
        captureNext = true;
      } else {
        captureNext = false;
      }
    } else if (captureNext && currentParam === paramName && trimmed && !trimmed.startsWith('@')) {
      return trimmed;
    } else if (trimmed.startsWith('@')) {
      captureNext = false;
    }
  }

  return undefined;
}

function extractParameters(block: string): ParameterAnnotation[] | undefined {
  const parameters: ParameterAnnotation[] = [];
  const paramRegex = /@param(?:\s+\{([^}]+)\})?\s+(?:\[)?(\w+)(?:=\s*([^\],\s]+))?/g;
  let match;

  while ((match = paramRegex.exec(block)) !== null) {
    const paramType = match[1] || 'string';
    const paramName = match[2];
    const defaultValue = match[3];

    const paramIn = paramName.startsWith('query_') ? 'query' :
                   paramName.startsWith('header_') ? 'header' :
                   paramName.startsWith('path_') ? 'path' : 'query';

    parameters.push({
      type: 'parameter',
      name: paramName.replace(/^(query_|header_|path_)/, ''),
      description: extractParamDescription(block, paramName),
      raw: block,
      line: 0,
      filePath: '',
      in: paramIn,
      required: !defaultValue,
      schema: { type: mapJsdocTypeToOpenAPI(paramType) }
    });
  }

  return parameters.length > 0 ? parameters : undefined;
}

function extractRequestBody(block: string): { description?: string; content?: Record<string, { schema?: { type: string; properties?: Record<string, unknown> } }> } | undefined {
  const bodyMatch = block.match(/@body(?:\s+\{([^}]+)\})?\s+(.+)/i);
  if (!bodyMatch) {
    const requestBodyMatch = block.match(/@requestBody(?:\s+\{([^}]+)\})?\s+(.+)/i);
    if (requestBodyMatch) {
      const schemaType = requestBodyMatch[1] || 'object';
      return {
        description: requestBodyMatch[2].trim(),
        content: {
          'application/json': {
            schema: {
              type: schemaType,
              properties: extractSchemaProperties(block)
            }
          }
        }
      };
    }
    return undefined;
  }

  const schemaType = bodyMatch[1] || 'object';
  return {
    description: bodyMatch[2].trim(),
    content: {
      'application/json': {
        schema: {
          type: schemaType,
          properties: extractSchemaProperties(block)
        }
      }
    }
  };
}

function extractSchemaProperties(block: string): Record<string, unknown> | undefined {
  const props: Record<string, unknown> = {};
  const propRegex = /@property(?:\s+\{([^}]+)\})?\s+(\w+)(?:\s+(.+))?/g;
  let match;

  while ((match = propRegex.exec(block)) !== null) {
    const propType = match[1] || 'string';
    const propName = match[2];
    const propDesc = match[3] || '';

    props[propName] = {
      type: mapJsdocTypeToOpenAPI(propType),
      description: propDesc
    };
  }

  return Object.keys(props).length > 0 ? props : undefined;
}

function extractResponses(block: string): Record<string, { description: string; content?: Record<string, unknown> }> | undefined {
  const responses: Record<string, { description: string; content?: Record<string, unknown> }> = {};
  const responseRegex = /@(returns?|response)(?:\s+\{([^}]+)\})?(?:\s+(\d{3}))?\s*(.+)?/gi;
  let match;

  while ((match = responseRegex.exec(block)) !== null) {
    const statusCode = match[3] || '200';
    const schemaType = match[2] || 'object';
    const description = match[4] || 'Response';

    responses[statusCode] = {
      description: description.trim(),
      content: {
        'application/json': {
          schema: { type: mapJsdocTypeToOpenAPI(schemaType) }
        }
      }
    };
  }

  return Object.keys(responses).length > 0 ? responses : undefined;
}

function checkDeprecated(block: string): boolean {
  return /@deprecated/i.test(block);
}

function sanitizePath(path: string): string {
  let sanitized = path.trim();
  if (!sanitized.startsWith('/')) {
    sanitized = '/' + sanitized;
  }
  return sanitized.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
}

function mapJsdocTypeToOpenAPI(jsdocType: string): string {
  const typeMap: Record<string, string> = {
    string: 'string',
    number: 'number',
    integer: 'integer',
    boolean: 'boolean',
    array: 'array',
    object: 'object',
    void: 'void',
    null: 'null',
    any: 'any',
    unknown: 'unknown',
    Date: 'string',
    DateTime: 'string',
    uuid: 'string',
    email: 'string',
    uri: 'string',
    url: 'string',
    json: 'object'
  };

  const baseType = jsdocType.replace(/\[\]=$/, '').replace(/\|.*/, '').trim();
  return typeMap[baseType] || 'string';
}
