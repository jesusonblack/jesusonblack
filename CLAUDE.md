# Arauto — Claude Code Instructions

## Project Overview
Agent that publishes a Bible passage (BKJ 1611) with a reflection to the @jesusonblack Instagram account at 06:00 and 18:00 America/Sao_Paulo: a two-slide carousel on the feed (checkerboard of dark and light posts) plus a story tagging @nferdica. Runs on GitHub Actions; see README.md for the full picture.

## Key Commands
- `npm install` — install dependencies
- `npm run dev -- <mode>` — run from source with tsx (`preview` needs no token)
- `npm run build` — build with tsup into `dist/`
- `npm start -- <mode>` — run the build
- `npm test` — run tests (vitest)
- `npm run lint` / `npm run format` — biome
- `npm run typecheck` — tsc --noEmit

## Tech Stack
- **Language**: TypeScript >=5.5 (strict mode), Node.js 22, ESM
- **Rendering**: @napi-rs/canvas with static Instrument Sans instances
- **HTTP**: native fetch
- **Build**: tsup
- **Test**: vitest + msw
- **Lint/Format**: biome
- **CI/CD**: GitHub Actions (`quality.yml`, `publish.yml`, `scheduler.yml`)

## Conventions
- Code, folders, docs, comments and commits: English. Post content (captions, passages, slide labels): Portuguese.
- Commits: conventional commits (feat:, fix:, docs:, test:, chore:, ci:)
- Code style: biome, double quotes, semicolons, 2-space indent
- Naming: camelCase functions/vars, PascalCase types/classes, kebab-case files
- Commands receive an `AgentContext` (src/context.ts); keep side effects behind it so tests can fake them.
- Tests never hit the network: Graph API through msw, publishing flow through the fakes in `tests/helpers/context.ts`.

## Safety
- Never publish to Instagram while developing: use `preview` or the tests. `now` and `scheduled` post publicly.
- Publishing must stay idempotent per slot (latest-post check, caption match, state history).
- Keep `publish.yml` with `workflow_dispatch` input `mode=scheduled`: the scheduler depends on it.
- Secrets live only in repository secrets (`IG_TOKEN`, `IG_USER_ID`); never log or commit them.
