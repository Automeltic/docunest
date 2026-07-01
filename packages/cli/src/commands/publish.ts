import chalk from 'chalk';
import ora, { type Ora } from 'ora';
import * as fs from 'fs';
import * as path from 'path';
import axios, { type AxiosProgressEvent } from 'axios';
import YAML from 'yaml';

export interface PublishOptions {
  project?: string;
  version: string;
  commitSha?: string;
  apiUrl: string;
  token?: string;
}

export async function publishCommand(
  specFile: string,
  options: PublishOptions
): Promise<void> {
  let spinner: Ora;

  try {
    spinner = ora({
      text: chalk.cyan('Reading OpenAPI spec file...'),
      spinner: 'dots'
    }).start();

    const absolutePath = path.resolve(specFile);
    if (!fs.existsSync(absolutePath)) {
      spinner.fail(chalk.red(`File does not exist: ${absolutePath}`));
      process.exit(1);
    }

    const content = fs.readFileSync(absolutePath, 'utf-8');
    let spec: any;

    try {
      if (path.extname(absolutePath).toLowerCase() === '.yaml' ||
          path.extname(absolutePath).toLowerCase() === '.yml') {
        spec = YAML.parse(content);
      } else {
        spec = JSON.parse(content);
      }
    } catch (parseError) {
      spinner.fail(chalk.red('Failed to parse spec file. Ensure it is valid JSON or YAML.'));
      console.error(chalk.red(`Parse error: ${parseError instanceof Error ? parseError.message : String(parseError)}`));
      process.exit(1);
    }

    spinner.succeed(chalk.green('OpenAPI spec file loaded'));

    spinner = ora({
      text: chalk.cyan('Validating spec...'),
      spinner: 'dots'
    }).start();

    if (!spec.openapi || !spec.openapi.startsWith('3.')) {
      spinner.fail(chalk.red('Invalid OpenAPI version. Must be 3.x.x'));
      process.exit(1);
    }

    if (!spec.info || !spec.info.title) {
      spinner.fail(chalk.red('Missing required field: info.title'));
      process.exit(1);
    }

    const endpointCount = spec.paths ? Object.keys(spec.paths).length : 0;
    spinner.succeed(chalk.green(`Spec validated: ${spec.info.title} v${spec.info.version}`));

    if (!options.project) {
      spinner = ora({
        text: chalk.cyan('No project specified, creating new project...'),
        spinner: 'dots'
      }).start();

      const slug = generateSlug(spec.info.title);
      options.project = slug;
    }

    spinner = ora({
      text: chalk.cyan(`Publishing to project: ${options.project}...`),
      spinner: 'dots'
    }).start();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }

    const apiUrl = options.apiUrl.replace(/\/$/, '');
    const publishUrl = `${apiUrl}/v1/projects/${options.project}/versions`;

    const payload = {
      version: options.version || spec.info.version || '1.0.0',
      commitSha: options.commitSha || process.env.GIT_COMMIT_SHA || generateCommitSha(),
      spec
    };

    const response = await axios.post(publishUrl, payload, {
      headers,
      timeout: 60000,
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      onUploadProgress: (progressEvent: AxiosProgressEvent) => {
        if (progressEvent.total && progressEvent.loaded) {
          const percent = Math.round((progressEvent.loaded / progressEvent.total) * 100);
          spinner.text = chalk.cyan(`Uploading... ${percent}%`);
        }
      }
    });

    spinner.succeed(chalk.green('Spec published successfully!'));

    console.log(chalk.bold('\nPublish Summary:'));
    console.log(chalk.gray(`  Project:          ${options.project}`));
    console.log(chalk.gray(`  Version:          ${payload.version}`));
    console.log(chalk.gray(`  Commit SHA:       ${payload.commitSha}`));
    console.log(chalk.gray(`  Endpoints:        ${endpointCount}`));
    console.log(chalk.gray(`  API URL:          ${apiUrl}`));

    if (response.data?.portalUrl) {
      console.log(chalk.bold('\nPortal URL:'));
      console.log(chalk.cyan(response.data.portalUrl));
    }

    if (response.data?.specId) {
      console.log(chalk.gray(`  Spec ID:          ${response.data.specId}`));
    }

  } catch (error: any) {
    if (spinner) {
      spinner.fail(chalk.red('Publish failed'));
    }

    if (axios.isAxiosError(error)) {
      if (error.response) {
        console.error(chalk.red(`API Error (${error.response.status}): ${error.response.statusText}`));
        if (error.response.data?.message) {
          console.error(chalk.red(`  ${error.response.data.message}`));
        }
      } else if (error.request) {
        console.error(chalk.red('No response received from API. Check your network connection.'));
      } else {
        console.error(chalk.red(`Request error: ${error.message}`));
      }
    } else {
      console.error(chalk.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
    }

    process.exit(1);
  }
}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 50);
}

function generateCommitSha(): string {
  return Math.random().toString(36).substring(2, 15) +
         Math.random().toString(36).substring(2, 15);
}
