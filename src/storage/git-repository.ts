import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import { ROOT_DIR } from "../config.js";
import { ArautoError } from "../errors.js";
import { sleep } from "../utils/time.js";

/**
 * Commits generated images and state to the repository. Instagram downloads images from
 * their public raw.githubusercontent.com URL at the pushed commit.
 */
export class GitRepository {
  constructor(
    private readonly repository: string | null,
    private readonly cwd: string = ROOT_DIR,
  ) {}

  private git(...args: string[]): string {
    return execFileSync("git", args, { cwd: this.cwd, encoding: "utf-8" }).trim();
  }

  /** Commits the given files and pushes; returns the resulting commit SHA. */
  async commitAndPush(files: string[], message: string): Promise<string> {
    this.git("add", ...files.map((f) => relative(this.cwd, f) || f));
    if (!this.git("diff", "--cached", "--name-only")) {
      return this.git("rev-parse", "HEAD"); // nothing new (e.g. identical image already committed)
    }
    this.git("commit", "-m", message);
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        this.git("push", "origin", "HEAD");
        return this.git("rev-parse", "HEAD");
      } catch {
        await sleep(5_000 * attempt);
        this.git("pull", "--rebase", "origin", this.git("rev-parse", "--abbrev-ref", "HEAD"));
      }
    }
    throw new ArautoError("Could not push the commit to GitHub.");
  }

  /** Public URL of a committed file. */
  rawUrl(sha: string, file: string): string {
    if (!this.repository) throw new ArautoError("GITHUB_REPOSITORY is not set.");
    return `https://raw.githubusercontent.com/${this.repository}/${sha}/${relative(this.cwd, file)}`;
  }
}

/** Waits until a freshly pushed file is served publicly. */
export async function waitForUrl(url: string, attempts = 24, delayMs = 5_000): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20_000) });
      if (res.status === 200) return;
    } catch {
      // not available yet
    }
    await sleep(delayMs);
  }
  throw new ArautoError("The image did not become available at its public URL in time.");
}
