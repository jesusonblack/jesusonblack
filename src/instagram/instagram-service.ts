import { GraphApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import { parseGraphTimestamp, sleep } from "../utils/time.js";
import type { GraphClient } from "./graph-client.js";

export interface Account {
  id: string;
  username: string;
  mediaCount: number;
}

export interface MediaSummary {
  id: string;
  caption: string;
  publishedAt: Date;
}

export interface StorySummary {
  id: string;
  publishedAt: Date;
}

export interface InstagramServiceOptions {
  /** Delay between container status checks. Tests pass 0. */
  pollIntervalMs?: number;
}

const CONTAINER_POLLS = 36;

/** Instagram publishing operations on top of the Graph API. */
export class InstagramService {
  private readonly pollIntervalMs: number;

  constructor(
    private readonly graph: GraphClient,
    private readonly logger: Logger,
    private readonly userId: string | null,
    options: InstagramServiceOptions = {},
  ) {
    this.pollIntervalMs = options.pollIntervalMs ?? 5_000;
  }

  /** The Instagram account, resolved from the Page token when IG_USER_ID is not set. */
  async account(): Promise<Account> {
    let id = this.userId;
    if (!id) {
      const page = await this.graph.get<{ instagram_business_account?: { id: string } }>("me", {
        fields: "id,name,instagram_business_account",
      });
      id = page.instagram_business_account?.id ?? null;
      if (!id) {
        throw new GraphApiError(
          "The token does not belong to the Jesus on Black Page, or the Page has no linked Instagram account. Use a Page token.",
        );
      }
    }
    const info = await this.graph.get<{ username?: string; media_count?: number }>(id, {
      fields: "username,media_count",
    });
    return { id, username: info.username ?? "", mediaCount: Number(info.media_count ?? 0) };
  }

  async latestPost(accountId: string): Promise<MediaSummary | null> {
    const res = await this.graph.get<{
      data?: { id: string; caption?: string; timestamp: string }[];
    }>(`${accountId}/media`, { fields: "id,caption,timestamp", limit: 1 });
    const item = res.data?.[0];
    if (!item) return null;
    return {
      id: item.id,
      caption: item.caption ?? "",
      publishedAt: parseGraphTimestamp(item.timestamp),
    };
  }

  async activeStories(accountId: string): Promise<StorySummary[]> {
    const res = await this.graph.get<{ data?: { id: string; timestamp: string }[] }>(
      `${accountId}/stories`,
      { fields: "id,timestamp" },
    );
    return (res.data ?? []).map((s) => ({
      id: s.id,
      publishedAt: parseGraphTimestamp(s.timestamp),
    }));
  }

  /** Carousel: one container per slide, then the carousel container, then publish. */
  async publishCarousel(accountId: string, imageUrls: string[], caption: string): Promise<string> {
    const children: string[] = [];
    for (const url of imageUrls) {
      const { id } = await this.graph.post<{ id: string }>(`${accountId}/media`, {
        image_url: url,
        is_carousel_item: "true",
      });
      await this.waitForContainer(id);
      children.push(id);
    }
    const { id: container } = await this.graph.post<{ id: string }>(`${accountId}/media`, {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption,
    });
    await this.waitForContainer(container);
    return this.publishContainer(accountId, container);
  }

  /**
   * 9:16 story. The tag goes in `user_tags` (a mention without a sticker, which the API
   * allows). If Instagram refuses the tag, the story still goes out without it.
   */
  async publishStory(
    accountId: string,
    imageUrl: string,
    tagUsername: string | null,
  ): Promise<string> {
    const base = { image_url: imageUrl, media_type: "STORIES" };
    const create = (params: Record<string, string>) =>
      this.graph.post<{ id: string }>(`${accountId}/media`, params);
    let container: string;
    if (!tagUsername) {
      ({ id: container } = await create(base));
    } else {
      try {
        ({ id: container } = await create({
          ...base,
          user_tags: JSON.stringify([{ username: tagUsername }]),
        }));
      } catch (error) {
        this.logger.warn(
          `Instagram did not accept the @${tagUsername} tag (${(error as Error).message}); publishing the story without it.`,
        );
        ({ id: container } = await create(base));
      }
    }
    await this.waitForContainer(container);
    return this.publishContainer(accountId, container);
  }

  private async publishContainer(accountId: string, container: string): Promise<string> {
    // A single attempt: a retried publish could post twice.
    const { id } = await this.graph.post<{ id: string }>(
      `${accountId}/media_publish`,
      { creation_id: container },
      1,
    );
    return id;
  }

  private async waitForContainer(container: string): Promise<void> {
    for (let i = 0; i < CONTAINER_POLLS; i++) {
      const { status_code: status } = await this.graph.get<{ status_code?: string }>(container, {
        fields: "status_code",
      });
      if (status === "FINISHED") return;
      if (status === "ERROR" || status === "EXPIRED") {
        throw new GraphApiError(`Instagram rejected the image (status ${status}).`);
      }
      await sleep(this.pollIntervalMs);
    }
    throw new GraphApiError("Instagram took too long to process the images.");
  }
}
