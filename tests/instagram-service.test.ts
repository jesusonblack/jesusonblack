import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { GraphClient } from "../src/instagram/graph-client.js";
import { InstagramService } from "../src/instagram/instagram-service.js";
import { Logger } from "../src/logger.js";
import { GRAPH, server } from "./helpers/server.js";

const logger = new Logger("UTC");
const service = () =>
  new InstagramService(
    new GraphClient({ token: "t", version: "v24.0", logger, retryDelayMs: () => 0 }),
    logger,
    "ig1",
    { pollIntervalMs: 0 },
  );

const finished = http.get(`${GRAPH}/:container`, () =>
  HttpResponse.json({ status_code: "FINISHED" }),
);

describe("InstagramService", () => {
  it("publishes a carousel with one container per slide", async () => {
    const created: Record<string, string>[] = [];
    server.use(
      http.post(`${GRAPH}/ig1/media`, async ({ request }) => {
        created.push(Object.fromEntries(new URLSearchParams(await request.text())));
        return HttpResponse.json({ id: `c${created.length}` });
      }),
      http.post(`${GRAPH}/ig1/media_publish`, () => HttpResponse.json({ id: "post1" })),
      finished,
    );
    await expect(service().publishCarousel("ig1", ["u1", "u2"], "Ref (BKJ1611)")).resolves.toBe(
      "post1",
    );
    expect(created.map((c) => c.media_type ?? "item")).toEqual(["item", "item", "CAROUSEL"]);
    expect(created[2]).toMatchObject({ children: "c1,c2", caption: "Ref (BKJ1611)" });
  });

  it("tags the story and falls back to no tag when Instagram refuses it", async () => {
    const bodies: Record<string, string>[] = [];
    server.use(
      http.post(`${GRAPH}/ig1/media`, async ({ request }) => {
        const body = Object.fromEntries(new URLSearchParams(await request.text()));
        bodies.push(body);
        return body.user_tags
          ? HttpResponse.json({ error: { message: "no tags", code: 100 } }, { status: 400 })
          : HttpResponse.json({ id: "s1" });
      }),
      http.post(`${GRAPH}/ig1/media_publish`, () => HttpResponse.json({ id: "story1" })),
      finished,
    );
    await expect(service().publishStory("ig1", "u", "nferdica")).resolves.toBe("story1");
    expect(bodies[0]?.user_tags).toBe('[{"username":"nferdica"}]');
    expect(bodies[1]?.user_tags).toBeUndefined();
    expect(bodies[1]?.media_type).toBe("STORIES");
  });

  it("parses Graph timestamps", async () => {
    server.use(
      http.get(`${GRAPH}/ig1/media`, () =>
        HttpResponse.json({
          data: [{ id: "m1", caption: "x", timestamp: "2026-12-02T10:37:49+0000" }],
        }),
      ),
    );
    const post = await service().latestPost("ig1");
    expect(post?.publishedAt.toISOString()).toBe("2026-12-02T10:37:49.000Z");
  });
});
