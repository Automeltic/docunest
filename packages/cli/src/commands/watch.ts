import chalk from 'chalk';
import ora, { type Ora } from 'ora';
import * as fs from 'fs';
import * as path from 'path';
import { parseFiles, extractEndpoints } from '../parser/parser-engine.js';
import { compileEndpoints, compileToFile } from '../compiler/compiler.js';
import { publishCommand } from './publish.js';

export interface WatchOptions {
  output: string;
  format: 'json' | 'yaml';
  apiUrl: string;
  token?: string;
  project?: string;
}

const watchers = new Map<string, fs.FSWatcher>();

export async function watchCommand(
  watchPath: string,
  options: WatchOptions
): Promise<void> {
  let spinner: Ora;
  let isProcessing = false;
  let isExiting = false;

  try {
    spinner = ora({
      text: chalk.cyan('Starting file watcher...'),
      spinner: 'dots'
    }).start();

    const absolutePath = path.resolve(watchPath);
    if (!fs.existsSync(absolutePath)) {
      spinner.fail(chalk.red(`Path does not exist: ${absolutePath}`));
      process.exit(1);
    }

    const debounceTimeout = 500;
    let debounceTimer: NodeJS.Timeout | null = null;

    async function processFiles(): Promise<void> {
      if (isProcessing) return;
      isProcessing = true;

      try {
        spinner?.succeed(chalk.green('Change detected, reprocessing...'));

        spinner = ora({
          text: chalk.cyan('Scanning source files...'),
          spinner: 'dots'
        }).start();

        const parsedFiles = await parseFiles(absolutePath, {
          fileTypes: ['ts', 'js', 'tsx', 'jsx']
        });

        spinner.succeed(chalk.green(`Scanned ${parsedFiles.length} files`));

        spinner = ora({
          text: chalk.cyan('Extracting endpoints...'),
          spinner: 'dots'
        }).start();

        const endpoints = extractEndpoints(parsedFiles);

        spinner = ora({
          text: chalk.cyan('Compiling OpenAPI spec...'),
          spinner: 'dots'
        }).start();

        const pkg = getPackageInfo(absolutePath);
        const spec = compileEndpoints(endpoints, {
          title: pkg?.name || 'My API',
          version: pkg?.version || '1.0.0',
          description: pkg?.description || 'API Documentation'
        });

        const outputFormat = options.format;
        compileToFile(spec, options.output, outputFormat);

        spinner.succeed(chalk.green(`Spec written to ${options.output}`));

        if (options.project && options.token) {
          spinner = ora({
            text: chalk.cyan('Publishing to Docunest...'),
            spinner: 'dots'
          }).start();

          try {
            await publishCommand(options.output, {
              project: options.project,
              version: pkg?.version || '1.0.0',
              apiUrl: options.apiUrl,
              token: options.token
            });
          } catch (pubError) {
            spinner.warn(chalk.yellow(`Auto-publish skipped: ${pubError instanceof Error ? pubError.message : String(pubError)}`));
          }
        }

        spinner = ora({
          text: chalk.cyan('Watching for changes...'),
          spinner: 'dots'
        }).start();

      } catch (error) {
        console.error(chalk.red(`Processing error: ${error instanceof Error ? error.message : String(error)}`));
      } finally {
        isProcessing = false;
      }
    }

    function debounceProcess(): void {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(processFiles, debounceTimeout);
    }

    function watchDirectory(dirPath: string): void {
      const watcher = fs.watch(dirPath, { recursive: true }, (eventType, filename) => {
        if (!filename) return;

        const ext = path.extname(filename);
        if (!['.ts', '.js', '.tsx', '.jsx', '.json'].includes(ext)) return;

        if (isExiting) return;

        console.log(chalk.gray(`\n[${new Date().toLocaleTimeString()}] ${eventType}: ${filename}`));
        debounceProcess();
      });

      watchers.set(dirPath, watcher);
    }

    watchDirectory(absolutePath);

    spinner.succeed(chalk.green(`Watching ${absolutePath} for changes...`));

    console.log(chalk.bold('\nDocunest Watch Mode'));
    console.log(chalk.gray('─'.repeat(50)));
    console.log(chalk.gray('  Press ' + chalk.white('Ctrl+C') + ' to stop'));
    console.log(chalk.gray('─'.repeat(50)));

    if (options.project) {
      console.log(chalk.cyan('\nAuto-publish enabled:'));
      console.log(chalk.gray(`  Project:  ${options.project}`));
      console.log(chalk.gray(`  API URL:  ${options.apiUrl}`));
    }

    process.on('SIGINT', () => {
      isExiting = true;
      console.log(chalk.yellow('\n\nStopping watcher...'));
      for (const [dir, watcher] of watchers) {
        watcher.close();
      }
      watchers.clear();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      isExiting = true;
      for (const [dir, watcher] of watchers) {
        watcher.close();
      }
      watchers.clear();
      process.exit(0);
    });

    await processFiles();

  } catch (error) {
    if (spinner) {
      spinner.fail(chalk.red('Watch failed'));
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
