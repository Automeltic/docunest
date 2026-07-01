#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { scanCommand } from './commands/scan.js';
import { publishCommand } from './commands/publish.js';
import { watchCommand } from './commands/watch.js';
import { versionCommand } from './commands/version.js';

const program = new Command();

program
  .name('docunest')
  .description('Automatically extract API definitions from code comments and annotations, compile them into OpenAPI specs, and publish them to a live documentation portal.')
  .version('1.0.0');

program
  .command('scan')
  .description('Scan source files for API annotations and generate OpenAPI spec')
  .argument('[path]', 'Path to scan', '.')
  .option('-o, --output <file>', 'Output file path', 'openapi.json')
  .option('-f, --format <format>', 'Output format (json|yaml)', 'json')
  .option('-t, --type <types>', 'File types to scan (comma separated)', 'ts,js')
  .option('--include <patterns>', 'Additional glob patterns to include')
  .option('--exclude <patterns>', 'Patterns to exclude from scanning')
  .action(scanCommand);

program
  .command('publish')
  .description('Upload OpenAPI spec to Docunest portal')
  .argument('<spec-file>', 'Path to OpenAPI spec file (JSON or YAML)')
  .option('-p, --project <slug>', 'Project slug identifier')
  .option('-v, --version <version>', 'Version string (semver)', '1.0.0')
  .option('--commit-sha <sha>', 'Git commit SHA')
  .option('--api-url <url>', 'Docunest API URL', 'http://localhost:3001/api')
  .option('--token <token>', 'API authentication token')
  .action(publishCommand);

program
  .command('watch')
  .description('Watch source files for changes and auto-regenerate spec')
  .argument('[path]', 'Path to watch', '.')
  .option('-o, --output <file>', 'Output file path', 'openapi.json')
  .option('-f, --format <format>', 'Output format (json|yaml)', 'json')
  .option('--api-url <url>', 'Docunest API URL', 'http://localhost:3001/api')
  .option('--token <token>', 'API authentication token')
  .option('--project <slug>', 'Project slug for auto-publish')
  .action(watchCommand);

program
  .command('version')
  .description('Display version information')
  .action(versionCommand);

program.parse();
