import { formatZoned } from "./utils/time.js";

/** Plain timestamped logger. Warnings use the GitHub Actions annotation syntax. */
export class Logger {
  constructor(private readonly timeZone: string) {}

  info(message: string): void {
    console.log(`${formatZoned(new Date(), this.timeZone, "YYYY-MM-DD HH:mm:ss")} ${message}`);
  }

  warn(message: string): void {
    this.info(`::warning::${message}`);
  }

  error(message: string): void {
    this.info(`::error::${message}`);
  }
}
