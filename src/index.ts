import { check } from "./commands/check.js";
import { preview } from "./commands/preview.js";
import { publish } from "./commands/publish.js";
import { PATHS, loadConfig, readSecrets } from "./config.js";
import { loadPassages } from "./content/passages.js";
import type { AgentContext } from "./context.js";
import { ArautoError } from "./errors.js";
import { GraphClient } from "./instagram/graph-client.js";
import { InstagramService } from "./instagram/instagram-service.js";
import { Logger } from "./logger.js";
import { GitRepository, waitForUrl } from "./storage/git-repository.js";
import { StateStore } from "./storage/state-store.js";
import { MODES, type Mode } from "./types.js";
import { sleep } from "./utils/time.js";

const USAGE = `Usage: arauto <mode>

  scheduled  publish only inside a posting window (used by the scheduler)
  now        publish right away, outside the schedule
  preview    render the next 6 posts into preview/ without publishing
  check      verify the token and the account without publishing`;

function buildContext(): AgentContext {
  const config = loadConfig();
  const secrets = readSecrets();
  const logger = new Logger(config.schedule.timezone);
  let instagram: InstagramService | undefined;
  return {
    config,
    passages: loadPassages(),
    logger,
    state: new StateStore(),
    instagram: () => {
      instagram ??= new InstagramService(
        new GraphClient({ token: secrets.igToken, version: config.graphApiVersion, logger }),
        logger,
        secrets.igUserId,
      );
      return instagram;
    },
    images: new GitRepository(secrets.repository),
    waitForUrl,
    now: () => new Date(),
    sleep,
    paths: { posts: PATHS.posts, preview: PATHS.preview },
  };
}

async function main(argv: string[]): Promise<number> {
  const mode = (argv[0] ?? "scheduled") as Mode;
  if (!MODES.includes(mode)) {
    console.error(USAGE);
    return 2;
  }
  const ctx = buildContext();
  try {
    switch (mode) {
      case "scheduled":
        await publish(ctx, { force: false });
        break;
      case "now":
        await publish(ctx, { force: true });
        break;
      case "preview":
        await preview(ctx);
        break;
      case "check":
        await check(ctx);
        break;
    }
    return 0;
  } catch (error) {
    if (error instanceof ArautoError) {
      ctx.logger.error(error.message);
      return 1;
    }
    throw error;
  }
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});
