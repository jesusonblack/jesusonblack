import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { GraphApiError } from "../src/errors.js";
import { GraphClient } from "../src/instagram/graph-client.js";
import { Logger } from "../src/logger.js";
import { GRAPH, server } from "./helpers/server.js";

const client = () =>
  new GraphClient({
    token: "test-token",
    version: "v24.0",
    logger: new Logger("UTC"),
    retryDelayMs: () => 0,
  });

describe("GraphClient", () => {
  it("sends the token as a bearer header", async () => {
    server.use(
      http.get(`${GRAPH}/me`, ({ request }) =>
        HttpResponse.json({ auth: request.headers.get("authorization") }),
      ),
    );
    await expect(client().get("me")).resolves.toEqual({ auth: "Bearer test-token" });
  });

  it("retries transient errors", async () => {
    let calls = 0;
    server.use(
      http.get(`${GRAPH}/me`, () => {
        calls++;
        return calls < 3
          ? HttpResponse.json({ error: { message: "busy", code: 2 } }, { status: 500 })
          : HttpResponse.json({ id: "1" });
      }),
    );
    await expect(client().get("me")).resolves.toEqual({ id: "1" });
    expect(calls).toBe(3);
  });

  it("explains an expired token", async () => {
    server.use(
      http.get(`${GRAPH}/me`, () =>
        HttpResponse.json({ error: { message: "expired", code: 190 } }, { status: 400 }),
      ),
    );
    await expect(client().get("me")).rejects.toThrow(/IG_TOKEN/);
  });

  it("does not retry permanent errors", async () => {
    let calls = 0;
    server.use(
      http.post(`${GRAPH}/ig1/media`, () => {
        calls++;
        return HttpResponse.json({ error: { message: "bad", code: 100 } }, { status: 400 });
      }),
    );
    await expect(client().post("ig1/media")).rejects.toBeInstanceOf(GraphApiError);
    expect(calls).toBe(1);
  });

  it("refuses to start without a token", () => {
    expect(
      () => new GraphClient({ token: "", version: "v24.0", logger: new Logger("UTC") }),
    ).toThrow(/IG_TOKEN/);
  });
});
