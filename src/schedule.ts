import { MAX_EARLY_START_MINUTES } from "./config.js";
import type { ScheduleConfig } from "./types.js";
import { formatZoned, minutes, zonedDate, zonedTime } from "./utils/time.js";

/** All slot instants of yesterday, today and tomorrow (local calendar days), in order. */
export function slotsAround(now: Date, schedule: ScheduleConfig): Date[] {
  const today = zonedDate(now, schedule.timezone);
  const slots: Date[] = [];
  for (const offset of [-1, 0, 1]) {
    // Midday UTC of the shifted calendar day avoids any date-boundary surprise.
    const day = new Date(Date.UTC(today.year, today.month - 1, today.day + offset, 12));
    for (const time of schedule.times) {
      const [hour, minute] = time.split(":").map(Number) as [number, number];
      slots.push(
        zonedTime(
          day.getUTCFullYear(),
          day.getUTCMonth() + 1,
          day.getUTCDate(),
          hour,
          minute,
          schedule.timezone,
        ),
      );
    }
  }
  return slots.sort((a, b) => a.getTime() - b.getTime());
}

/**
 * The slot a scheduled run should cover, or null when the run is outside every window.
 * An upcoming slot up to MAX_EARLY_START_MINUTES away wins; otherwise the latest slot that
 * passed less than `maxDelayMinutes` ago.
 */
export function targetSlot(now: Date, schedule: ScheduleConfig): Date | null {
  const slots = slotsAround(now, schedule);
  const t = now.getTime();
  const upcoming = slots.find(
    (s) => s.getTime() > t && s.getTime() <= t + minutes(MAX_EARLY_START_MINUTES),
  );
  if (upcoming) return upcoming;
  const recent = slots.filter(
    (s) => s.getTime() <= t && t - s.getTime() <= minutes(schedule.maxDelayMinutes),
  );
  return recent.at(-1) ?? null;
}

/** Stable key of a slot, "YYYY-MM-DD HH:MM" in the schedule time zone. */
export const slotKey = (slot: Date, timeZone: string): string => formatZoned(slot, timeZone);

/** File-name prefix of a slot, "YYYY-MM-DD_HHMM". */
export const slotFilePrefix = (slot: Date, timeZone: string): string =>
  formatZoned(slot, timeZone, "YYYY-MM-DD_HHmm");
