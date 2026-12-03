import { describe, expect, it } from "vitest";
import { findPhoto, pickPhoto } from "../src/photo";
import { buildCardHtml } from "../src/card";

const page = (title: string, over: Record<string, unknown> = {}, license = "CC BY 4.0", index = 1) => ({
  title,
  index,
  imageinfo: [
    {
      mime: "image/jpeg",
      width: 2000,
      height: 1300,
      url: `https://upload.wikimedia.org/full/${encodeURIComponent(title)}`,
      thumburl: `https://upload.wikimedia.org/thumb/${encodeURIComponent(title)}`,
      extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<a href="x">Kremlin.ru</a>' } },
      ...over,
    },
  ],
});

describe("photo", () => {
  it("picks the first freely licensed landscape photo and builds a credit", () => {
    const p = pickPhoto([page("File:A.jpg", {}, "All rights reserved", 1), page("File:MVD building.jpg", {}, "CC BY 4.0", 2)], false);
    expect(p?.url).toContain("MVD%20building");
    expect(p?.credit).toBe("Сүрөт: Kremlin.ru, CC BY 4.0 / Wikimedia Commons");
  });
  it("skips logos, small, portrait-only and non-flag SVG images", () => {
    const pages = [
      page("File:MVD logo.jpg"),
      page("File:Small.jpg", { width: 1200, height: 800 }),
      page("File:Tall.jpg", { width: 1700, height: 2600 }),
      page("File:Drawing.svg", { mime: "image/svg+xml" }),
    ];
    expect(pickPhoto(pages, false)).toBeNull();
  });
  it("accepts flag SVGs when looking for flags", () => {
    const p = pickPhoto([page("File:Flag of Kyrgyzstan.svg", { mime: "image/svg+xml", width: 500, height: 300 }, "Public domain")], true);
    expect(p?.credit).toContain("Public domain");
  });
  it("falls through to the next query", async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      const q = new URL(url).searchParams.get("gsrsearch")!;
      calls.push(q);
      const pages = q === "Moscow" ? [page("File:Moscow.jpg")] : [];
      return new Response(JSON.stringify({ query: { pages } }));
    }) as unknown as typeof fetch;
    const p = await findPhoto(["Very specific thing", "Moscow"], fake);
    expect(calls).toEqual(["Very specific thing", "Moscow"]);
    expect(p?.url).toContain("Moscow");
  });
  it("puts the photo and credit on the card only for Wikimedia URLs", () => {
    const base = { hashtag: "#Миграция", label: "Миграция", headline: "H", date: "03.12.2026", handle: "@c", source: "" };
    expect(buildCardHtml({ ...base, photo: { url: "https://upload.wikimedia.org/x.jpg", credit: "Сүрөт: A" } })).toContain('class="photo"');
    expect(buildCardHtml({ ...base, photo: { url: "https://evil.example/x.jpg", credit: "c" } })).not.toContain('class="photo"');
  });
});
