# Arauto

Arauto is the agent behind the **@jesusonblack** Instagram account. Every day at **06:00** and **18:00** (Brasília time) it publishes a Bible passage with a short reflection in the light of the Gospel, plus a story version of the same post.

## What it publishes

- **Feed post:** a two-slide carousel. Slide 1 holds the passage and its reference; slide 2 holds the reflection. Plain background, Instrument Sans, key words in bold, grey caps label at the bottom. 1080x1350 JPEG.
- **Checkerboard grid:** the theme comes from the post's position on the profile (1st dark, 2nd light, 3rd dark...). On a three-column grid this is always a perfect checkerboard. The count comes from Instagram itself, so a failure or a retry never breaks the order.
- **Story:** a 1080x1920 story with the passage, in the same look and theme, tagging the account set in `stories.tagUsername` through the API (a mention without a sticker, nothing drawn on the image).
- **Bible text:** Bíblia King James Fiel 1611 (BKJ1611), BV Books. The publisher allows quoting the text freely in Brazil ([FAQ](https://bkjfiel.com.br/faq-perguntas-frequentes/)); the caption credits it in the suggested format, e.g. `Mateus 11:28-30 (BKJ1611)`.

The posts themselves are in Portuguese. Code, folders and documentation are in English.

## How it runs

```
Arauto Scheduler ──(before and after each slot)──▶ Arauto Publish ──▶ Instagram Graph API
     ▲   │                                              │
     └───┘ hands over to a new run every ~6 h           └─▶ commits images + state to this repo
```

- **Arauto Scheduler** (`.github/workflows/scheduler.yml`) is a self-renewing job: it sleeps until the next slot, starts **Arauto Publish** 10 minutes before and 15 minutes after it, and hands over to a fresh scheduler run before the 6-hour job limit. It exists because GitHub's cron never fired for this repository. Every publish run also restarts the scheduler if it ever stops.
- **Arauto Publish** (`.github/workflows/publish.yml`) renders the slides, commits them to `posts/`, waits for the exact minute and publishes. Instagram downloads the images from their public `raw.githubusercontent.com` URL, which is why the repository is public.
- A scheduled run only acts inside a posting window (up to 20 minutes early, at most 3 hours late) and checks the account's latest post first, so extra runs never post twice.
- If a scheduled run fails, an issue labelled `publish-failed` is opened with a link to the run, and it closes itself once a run succeeds.

## Manual runs

**Actions → Arauto Publish → Run workflow**, then pick a mode:

| Mode        | What it does                                                             |
| ----------- | ------------------------------------------------------------------------ |
| `check`     | Verifies the token and the account. Publishes nothing.                   |
| `preview`   | Renders the next 6 posts (both slides) and attaches them to the run.     |
| `now`       | Publishes the next passage right away.                                   |
| `scheduled` | What the scheduler runs: publishes only inside a posting window.         |

## Configuration

`arauto.config.json`:

| Key                         | Meaning                                                         |
| --------------------------- | --------------------------------------------------------------- |
| `enabled`                   | Master switch for scheduled posts (manual `now` ignores it).    |
| `schedule.times`            | Local posting times, `HH:MM`.                                   |
| `schedule.timezone`         | IANA time zone of `schedule.times`.                             |
| `schedule.maxDelayMinutes`  | How late a missed slot may still be published.                  |
| `graphApiVersion`           | Instagram Graph API version.                                    |
| `stories.enabled`           | Publish a story with each post.                                 |
| `stories.tagUsername`       | Account tagged on every story.                                  |

Repository secrets: `IG_TOKEN` (required, a non-expiring Facebook Page token) and `IG_USER_ID` (optional, the Instagram business account id). No token is ever stored in the code.

## Content

Passages live in `data/passages.json`, published in order. Each entry has `reference`, `text` and `bold` (slide 1), `reflection` and `reflectionBold` (slide 2), and `source`. The test suite checks that every bold phrase exists in its text and that every text fits its slide. A warning shows when 14 passages are left; when the list runs out it starts over instead of skipping a post.

`state/state.json` records the next passage and every published post (slot, theme, feed position, media and story ids).

## Page token (one-time setup)

1. In the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/), paste the user token from the Graph API Explorer and click **Extend Access Token** (lasts 60 days).
2. In the [Graph API Explorer](https://developers.facebook.com/tools/explorer/), with the **Jesus on Black** app and that 60-day token, run `GET me/accounts?fields=name,access_token`.
3. Copy the `access_token` of the **Jesus on Black** Page. The debugger should show **Expires: Never**.
4. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**, name `IG_TOKEN`.

## Development

Requires Node.js 22.

```bash
npm install
npm run dev -- preview   # render the next posts into preview/ (no token needed)
npm test                 # vitest; Graph API calls are mocked with msw
npm run lint             # biome
npm run typecheck
npm run build            # tsup → dist/
```

### Project structure

```
src/
  index.ts                  CLI entry point (check | preview | now | scheduled)
  config.ts                 config loading, paths, constants, secrets
  context.ts                dependencies shared by the commands
  schedule.ts               posting windows and slot keys
  commands/                 publish, story, preview, check
  content/passages.ts       passages, caption, checkerboard theme
  render/                   text layout, palettes and slide renderer (@napi-rs/canvas)
  instagram/                Graph API client and publishing service
  storage/                  state file and git-backed image hosting
  utils/time.ts             time-zone helpers
tests/                      vitest suite
scripts/scheduler.sh        the scheduler loop run by Arauto Scheduler
data/passages.json          content (Portuguese)
state/state.json            publishing state
assets/fonts/               Instrument Sans static instances (SIL OFL)
posts/                      published images
```
