import { TIMEZONE_OFFSET_MIN } from "./config";

export interface LocalTime {
  /** YYYY-MM-DD in Bishkek */
  date: string;
  /** Minutes since local midnight */
  minutes: number;
  hour: number;
  /** 0 = Sunday */
  weekday: number;
  /** Human-readable, e.g. "2026-12-02 18:05" */
  label: string;
}

export function localTime(now: Date): LocalTime {
  const shifted = new Date(now.getTime() + TIMEZONE_OFFSET_MIN * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = shifted.getUTCHours();
  const mm = shifted.getUTCMinutes();
  return {
    date: `${y}-${m}-${d}`,
    minutes: hh * 60 + mm,
    hour: hh,
    weekday: shifted.getUTCDay(),
    label: `${y}-${m}-${d} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
  };
}

/** Parses "10:00", "9:5", "18" into minutes since midnight. Returns null if invalid. */
export function parseHHMM(s: string): number | null {
  const m = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function formatHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function inQuietHours(hour: number, from: number, to: number): boolean {
  if (from === to) return false;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}
