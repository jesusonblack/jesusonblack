import { describe, expect, it } from "vitest";
import { slotFilePrefix, slotKey, targetSlot } from "../src/schedule.js";
import { CONFIG } from "./helpers/context.js";

const at = (iso: string) => targetSlot(new Date(iso), CONFIG.schedule)?.toISOString() ?? null;

describe("targetSlot", () => {
  it("picks an upcoming slot up to 20 minutes ahead", () => {
    expect(at("2026-12-02T08:45:00Z")).toBe("2026-12-02T09:00:00.000Z"); // 05:45 BRT
    expect(at("2026-12-02T20:50:00Z")).toBe("2026-12-02T21:00:00.000Z"); // 17:50 BRT
  });

  it("covers a missed slot within the maximum delay", () => {
    expect(at("2026-12-02T11:59:00Z")).toBe("2026-12-02T09:00:00.000Z"); // 08:59 BRT
  });

  it("returns null outside every window", () => {
    expect(at("2026-12-02T08:30:00Z")).toBeNull(); // 05:30 BRT, 30 min early
    expect(at("2026-12-02T12:01:00Z")).toBeNull(); // 09:01 BRT, over 180 min late
  });

  it("handles the evening slot across the UTC date line", () => {
    expect(at("2026-12-03T00:00:00Z")).toBe("2026-12-02T21:00:00.000Z"); // 21:00 BRT
  });
});

describe("slot formatting", () => {
  it("formats keys in the schedule time zone", () => {
    const slot = new Date("2026-12-02T21:00:00Z");
    expect(slotKey(slot, "America/Sao_Paulo")).toBe("2026-12-02 18:00");
    expect(slotFilePrefix(slot, "America/Sao_Paulo")).toBe("2026-12-02_1800");
  });
});
