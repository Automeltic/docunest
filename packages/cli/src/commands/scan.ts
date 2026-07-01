import chalk from 'chalk';
import ora, { type Ora } from 'ora';
import * as fs from 'fs';
import * as path from 'path';
import { parseFiles, extractEndpoints } from '../parser/parser-engine.js';
import { compileEndpoints, compileToFile, validateSpec } from '../compiler/compiler.js';

export interface ScanOptions {
  output: string;
  format: 'json' | 'yaml';
  type: string;
  include?: string;
  exclude?: string;
}

export async function scanCommand(
  scanPath: string,
  options: ScanOptions
): Promise<void> {
  let spinner: Ora;

  try {
    spinner = ora({
      text: chalk.cyan('Scanning source files...'),
      spinner: 'dots'
    }).start();

    const absolutePath = path.resolve(scanPath);
    if (!fs.existsSync(absolutePath)) {
      spinner.fail(chalk.red(`Path does not exist: ${absolutePath}`));
      process.exit(1);
    }

    const stats = fs.statSync(absolutePath);
    const basePath = stats.isDirectory() ? absolutePath : path.dirname(absolutePath);
    const fileTypes = options.type.split(',').map(t => t.trim());

    const parsedFiles = await parseFiles(basePath, {
      fileTypes,
      includePatterns: options.include?.split(',').map(p => p.trim()),
      excludePatterns: options.exclude?.split(',').map(p => p.trim())
    });

    if (parsedFiles.length === 0) {
      spinner.warn(chalk.yellow('No files found matching the criteria.'));
      return;
    }

    const totalAnnotations = parsedFiles.reduce(
      (sum, file) => sum + file.annotations.length,
      0
    );

    spinner.succeed(chalk.green(`Scanned ${parsedFiles.length} files with ${totalAnnotations} annotations`));

    spinner = ora({
      text: chalk.cyan('Extracting API endpoints...'),
      spinner: 'dots'
    }).start();

    const endpoints = extractEndpoints(parsedFiles);

    if (endpoints.length === 0) {
      spinner.warn(chalk.yellow('No API endpoints found.'));
      return;
    }

    spinner.succeed(chalk.green(`Found ${endpoints.length} API endpoints`));

    spinner = ora({
      text: chalk.cyan('Compiling OpenAPI spec...'),
      spinner: 'dots'
    }).start();

    const pkg = getPackageInfo(basePath);
    const spec = compileEndpoints(endpoints, {
      title: pkg?.name || 'My API',
      version: pkg?.version || '1.0.0',
      description: pkg?.description || 'API Documentation'
    });

    const validation = validateSpec(spec);
    if (!validation.valid) {
      spinner.fail(chalk.red('Generated spec is invalid:'));
      validation.errors.forEach(err => console.log(chalk.red(`  - ${err}`)));
      process.exit(1);
    }

    spinner.succeed(chalk.green('OpenAPI spec compiled successfully'));

    spinner = ora({
      text: chalk.cyan('Writing output file...'),
      spinner: 'dots'
    }).start();

    const outputFormat = options.format || path.extname(options.output).replace('.', '') as 'json' | 'yaml';
    compileToFile(spec, options.output, outputFormat);

    const outputSize = fs.statSync(options.output).size;
    spinner.succeed(chalk.green(`Output written to ${options.output} (${formatBytes(outputSize)})`));

    console.log(chalk.bold('\nSummary:'));
    console.log(chalk.gray(`  Files scanned:    ${parsedFiles.length}`));
    console.log(chalk.gray(`  Annotations:      ${totalAnnotations}`));
    console.log(chalk.gray(`  Endpoints:        ${endpoints.length}`));
    console.log(chalk.gray(`  Output format:   ${outputFormat.toUpperCase()}`));

    const methodCounts = new Map<string, number>();
    for (const endpoint of endpoints) {
      const count = methodCounts.get(endpoint.method) || 0;
      methodCounts.set(endpoint.method, count + 1);
    }

    console.log(chalk.bold('\nEndpoints by method:'));
    for (const [method, count] of methodCounts) {
      console.log(chalk.gray(`  ${method.toUpperCase().padEnd(10)} ${count}`));
    }

  } catch (error) {
    if (spinner) {
      spinner.fail(chalk.red('Scan failed'));
    }
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }
}

function getPackageInfo(basePath: string): { name?: string; version?: string; description?: string } | null {
  const pkgPath = path.join(basePath, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      return JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    } catch {
      return null;
    }
  }
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
