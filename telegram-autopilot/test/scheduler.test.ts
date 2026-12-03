import { describe, expect, it } from "vitest";
import { defaultSettings } from "../src/config";
import { dueSlots, resizeSlots, shouldScanUrgent } from "../src/scheduler";
import { inQuietHours, localTime, parseHHMM } from "../src/time";
import { bishkek } from "./helpers";

describe("time", () => {
  it("converts to Bishkek time (UTC+6)", () => {
    const lt = localTime(new Date("2026-12-02T04:00:00Z"));
    expect(lt.label).toBe("2026-12-02 10:00");
    expect(localTime(new Date("2026-12-02T19:30:00Z")).date).toBe("2026-12-03");
  });
  it("parses HH:MM", () => {
    expect(parseHHMM("10:00")).toBe(600);
    expect(parseHHMM("9")).toBe(540);
    expect(parseHHMM("24:00")).toBeNull();
    expect(parseHHMM("abc")).toBeNull();
  });
  it("handles quiet hours across midnight", () => {
    expect(inQuietHours(23, 23, 7)).toBe(true);
    expect(inQuietHours(3, 23, 7)).toBe(true);
    expect(inQuietHours(7, 23, 7)).toBe(false);
    expect(inQuietHours(12, 23, 7)).toBe(false);
  });
});

describe("slots", () => {
  const s = defaultSettings("@c", "m");
  it("default schedule is 10:00 practical and 18:00 analysis, minimum 2", () => {
    expect(s.minPerDay).toBe(2);
    expect(s.slots).toEqual([
      { time: "10:00", focus: "practical" },
      { time: "18:00", focus: "analysis" },
    ]);
  });
  it("nothing is due before 10:00", () => {
    expect(dueSlots(s, localTime(bishkek("2026-12-02", "09:59")), () => false)).toEqual([]);
  });
  it("10:00 slot is due at 10:00 and stays due until done", () => {
    const due = dueSlots(s, localTime(bishkek("2026-12-02", "10:00")), () => false);
    expect(due.map((d) => d.key)).toEqual(["2026-12-02@10:00"]);
    expect(dueSlots(s, localTime(bishkek("2026-12-02", "10:10")), (k) => k.endsWith("10:00"))).toEqual([]);
  });
  it("both slots due in the evening if the morning one was missed", () => {
    const due = dueSlots(s, localTime(bishkek("2026-12-02", "18:05")), () => false);
    expect(due.map((d) => d.slot.time)).toEqual(["10:00", "18:00"]);
  });
  it("resizes to the requested count with even spacing", () => {
    const three = resizeSlots(s.slots, 3);
    expect(three.map((x) => x.time)).toEqual(["10:00", "14:00", "18:00"]);
    expect(resizeSlots(s.slots, 1).map((x) => x.time)).toEqual(["10:00"]);
    expect(new Set(resizeSlots(s.slots, 6).map((x) => x.time)).size).toBe(6);
  });
});

describe("urgent scan", () => {
  const s = defaultSettings("@c", "m");
  const day = localTime(bishkek("2026-12-02", "12:00"));
  it("scans when interval passed", () => {
    expect(shouldScanUrgent(s, day, 10_000_000, null, 0)).toBe(true);
    expect(shouldScanUrgent(s, day, 10_000_000, 10_000_000 - 60 * 60_000, 0)).toBe(false);
    expect(shouldScanUrgent(s, day, 10_000_000, 10_000_000 - 121 * 60_000, 0)).toBe(true);
  });
  it("respects daily cap, quiet hours and pause", () => {
    expect(shouldScanUrgent(s, day, 1, null, 3)).toBe(false);
    expect(shouldScanUrgent(s, localTime(bishkek("2026-12-02", "23:30")), 1, null, 0)).toBe(false);
    expect(shouldScanUrgent({ ...s, paused: true }, day, 1, null, 0)).toBe(false);
  });
});
