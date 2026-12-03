// Finds a freely licensed photo for a post on Wikimedia Commons.
// Only free licenses are accepted (public domain, CC0, CC BY, CC BY-SA), and the author credit
// is returned so it can be printed on the card as the license requires.

export interface Photo {
  /** Direct image URL, scaled to about 1280 px wide */
  url: string;
  /** Credit line, e.g. "Сүрөт: Kremlin.ru, CC BY 4.0 / Wikimedia Commons" */
  credit: string;
}

const API = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT = "channel-autopilot/1.0 (Cloudflare Worker; photo search)";
const FREE_LICENSE = /^(public domain|pd\b|cc0|cc by(-sa)? \d|cc by(-sa)?$|cc-by(-sa)?-\d|attribution)/i;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);
// Logos, maps, diagrams and icons rarely make a good photo background.
const BAD_TITLE = /(logo|icon|map|locator|diagram|chart|graph|coat of arms|signature|\.pdf|\.djvu)/i;

interface ImageInfo {
  mime: string;
  width: number;
  height: number;
  thumburl?: string;
  thumbwidth?: number;
  url: string;
  extmetadata?: Record<string, { value: string } | undefined>;
}

interface Page {
  title: string;
  index?: number;
  imageinfo?: ImageInfo[];
}

function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function pickPhoto(pages: Page[], allowFlags: boolean): Photo | null {
  const sorted = [...pages].sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const p of sorted) {
    const ii = p.imageinfo?.[0];
    if (!ii || !ALLOWED_MIME.has(ii.mime)) continue;
    const isFlag = /flag/i.test(p.title);
    if (BAD_TITLE.test(p.title) && !(allowFlags && isFlag)) continue;
    // SVG is fine only for flags (rendered to PNG by Commons); other SVGs are drawings.
    if (ii.mime === "image/svg+xml" && !isFlag) continue;
    // Good quality only: the card is 1280×720, so the original must be clearly larger.
    if (ii.mime !== "image/svg+xml" && (ii.width < 1600 || ii.height < 900)) continue;
    // Prefer landscape pictures: the card is 16:9.
    if (ii.mime !== "image/svg+xml" && ii.height > ii.width * 1.25) continue;
    const meta = ii.extmetadata ?? {};
    const license = stripHtml(meta.LicenseShortName?.value ?? "");
    if (!FREE_LICENSE.test(license)) continue;
    const url = ii.thumburl ?? ii.url;
    if (!url.startsWith("https://upload.wikimedia.org/")) continue;
    const artist = stripHtml(meta.Artist?.value ?? "").slice(0, 60);
    const credit = ["Сүрөт:", artist ? `${artist},` : "", `${license} / Wikimedia Commons`].filter(Boolean).join(" ");
    return { url, credit };
  }
  return null;
}

async function search(query: string, fetchImpl: typeof fetch): Promise<Page[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrnamespace: "6",
    gsrlimit: "12",
    gsrsearch: query,
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "1280",
    iiextmetadatafilter: "LicenseShortName|Artist",
  });
  const res = await fetchImpl(`${API}?${params}`, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { query?: { pages?: Page[] } };
  return data.query?.pages ?? [];
}

/** Tries each query in order (most specific first) and returns the first suitable free photo. */
export async function findPhoto(queries: string[], fetchImpl: typeof fetch = (i, init) => fetch(i, init)): Promise<Photo | null> {
  for (const raw of queries.slice(0, 4)) {
    const q = raw.trim();
    if (!q) continue;
    try {
      const photo = pickPhoto(await search(q, fetchImpl), /flag/i.test(q));
      if (photo) return photo;
    } catch {
      // network error or bad response: try the next query
    }
  }
  return null;
}
