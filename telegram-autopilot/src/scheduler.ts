import type { Focus, Settings, Slot } from "./config";
import { formatHHMM, inQuietHours, parseHHMM, type LocalTime } from "./time";

export interface SlotJob {
  key: string; // "<date>@<HH:MM>"
  slot: Slot;
}

/** Slots whose time has passed today and that have not been completed yet, earliest first. */
export function dueSlots(settings: Settings, now: LocalTime, isDone: (key: string) => boolean): SlotJob[] {
  return [...settings.slots]
    .map((slot) => ({ slot, at: parseHHMM(slot.time) }))
    .filter((s): s is { slot: Slot; at: number } => s.at !== null && s.at <= now.minutes)
    .sort((a, b) => a.at - b.at)
    .map(({ slot }) => ({ key: `${now.date}@${slot.time}`, slot }))
    .filter((j) => !isDone(j.key));
}

/**
 * Build a slot list with exactly `count` entries. Existing slots are kept (earliest first);
 * missing ones are spread evenly between 09:00 and 21:00 in the largest free gaps.
 */
export function resizeSlots(slots: Slot[], count: number): Slot[] {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  let list = [...slots]
    .filter((s) => parseHHMM(s.time) !== null)
    .sort((a, b) => parseHHMM(a.time)! - parseHHMM(b.time)!);
  if (list.length > n) list = list.slice(0, n);
  const dayStart = 9 * 60;
  const dayEnd = 21 * 60;
  while (list.length < n) {
    const points = [dayStart - 60, ...list.map((s) => parseHHMM(s.time)!), dayEnd + 60];
    let best = 0;
    let bestGap = -1;
    for (let i = 0; i < points.length - 1; i++) {
      const gap = points[i + 1] - points[i];
      if (gap > bestGap) {
        bestGap = gap;
        best = i;
      }
    }
    let at = Math.round((points[best] + points[best + 1]) / 2 / 30) * 30;
    at = Math.min(Math.max(at, dayStart), dayEnd);
    while (list.some((s) => parseHHMM(s.time) === at)) at += 30;
    const focus: Focus = list.length % 2 === 0 ? "practical" : "analysis";
    list.push({ time: formatHHMM(at), focus });
    list.sort((a, b) => parseHHMM(a.time)! - parseHHMM(b.time)!);
  }
  return list;
}

export function shouldScanUrgent(
  settings: Settings,
  now: LocalTime,
  nowMs: number,
  lastScanMs: number | null,
  urgentPublishedToday: number,
): boolean {
  if (settings.paused || !settings.urgent.enabled) return false;
  if (urgentPublishedToday >= settings.urgent.maxPerDay) return false;
  if (inQuietHours(now.hour, settings.urgent.quietFrom, settings.urgent.quietTo)) return false;
  if (lastScanMs === null) return true;
  return nowMs - lastScanMs >= settings.urgent.intervalMin * 60_000;
}
