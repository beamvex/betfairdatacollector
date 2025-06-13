import chalk from "chalk";

export function banner(message: string): void {
  // eslint-disable-next-line no-console
  console.log(chalk.blue.bold(`\n=== ${message} ===\n`));
}
