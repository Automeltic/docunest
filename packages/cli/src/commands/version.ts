import chalk from 'chalk';

export async function versionCommand(): Promise<void> {
  console.log(chalk.bold('\n📚 Docunest CLI'));
  console.log(chalk.gray('─'.repeat(40)));
  console.log(chalk.cyan('  Version:     1.0.0'));
  console.log(chalk.cyan('  Node.js:     ' + process.version));
  console.log(chalk.cyan('  Platform:    ' + process.platform));
  console.log(chalk.gray('─'.repeat(40)));
  console.log(chalk.gray('\n  Zero-effort API documentation'));
  console.log(chalk.gray('  Zero-effort sync with code'));
  console.log();
}
