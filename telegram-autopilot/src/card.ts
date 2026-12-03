import puppeteer from "@cloudflare/puppeteer";
import { escapeHtml } from "./format";

const RUBRIC_COLOR: Record<string, string> = {
  "#Миграция": "#2A9D8F",
  "#Түшүндүрмө": "#2A9D8F",
  "#Саясат": "#C8102E",
  "#Экономика": "#D4A537",
  "#Коом": "#5B8C51",
  "#Талдоо": "#D4A537",
  "#Пикир": "#FFFFFF",
  "#Жума_жыйынтыгы": "#D4A537",
};

/** Branded 1280×720 card: navy background, rubric plate, headline, signature. */
export function buildCardHtml(opts: {
  hashtag: string;
  label: string;
  headline: string;
  date: string;
  handle: string;
  source: string;
  photo?: { url: string; credit: string } | null;
}): string {
  const photo = opts.photo && /^https:\/\/upload\.wikimedia\.org\//.test(opts.photo.url) ? opts.photo : null;
  const color = RUBRIC_COLOR[opts.hashtag] ?? "#D4A537";
  const dark = color === "#D4A537" || color === "#FFFFFF";
  const len = opts.headline.length;
  const size = len > 95 ? 50 : len > 70 ? 56 : 64;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&family=Inter:wght@500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
body{width:1280px;height:720px;background:#0F2A4A;color:#fff;font-family:Inter,sans-serif;position:relative;overflow:hidden}
.glow{position:absolute;right:-220px;top:-220px;width:720px;height:720px;border-radius:50%;background:radial-gradient(circle,rgba(212,165,55,.28),rgba(212,165,55,0) 65%)}
.bar{position:absolute;left:0;top:0;bottom:0;width:14px;background:${color}}
.tag{position:absolute;left:64px;top:56px;background:${color};color:${dark ? "#0F2A4A" : "#fff"};font:800 24px Montserrat,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:10px 20px}
.date{position:absolute;right:64px;top:64px;font:600 22px Inter,sans-serif;opacity:.7}
h1{position:absolute;left:64px;right:96px;bottom:150px;font:800 ${size}px/1.13 Montserrat,sans-serif}
.line{position:absolute;left:64px;right:64px;bottom:56px;border-top:3px solid #D4A537;padding-top:20px;display:flex;justify-content:space-between;font:600 24px Inter,sans-serif}
.src{opacity:.7;font-weight:500}
.photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,42,74,.25) 0%,rgba(15,42,74,.55) 40%,rgba(15,42,74,.96) 78%)}
.credit{position:absolute;right:64px;bottom:20px;font:500 14px Inter,sans-serif;opacity:.6;max-width:900px;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
h1{text-shadow:0 2px 12px rgba(0,0,0,.35)}
</style></head><body>
${photo ? `<img class="photo" src="${escapeHtml(photo.url)}"><div class="shade"></div>` : `<div class="glow"></div>`}<div class="bar"></div>
<div class="tag">${escapeHtml(opts.label)}</div>
<div class="date">${escapeHtml(opts.date)}</div>
<h1>${escapeHtml(opts.headline)}</h1>
<div class="line"><span>Сираж Адилов · ${escapeHtml(opts.handle)}</span><span class="src">${escapeHtml(opts.source)}</span></div>
${photo ? `<div class="credit">${escapeHtml(photo.credit)}</div>` : ""}
</body></html>`;
}

export async function renderCard(browserBinding: Fetcher, html: string): Promise<Uint8Array> {
  const browser = await puppeteer.launch(browserBinding);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load", timeout: 20_000 });
    // Wait for web fonts (runs inside the browser page).
    await page.evaluate("document.fonts.ready.then(() => true)");
    // The photo must actually load; otherwise the post is sent without a picture.
    const photoOk = await page.evaluate(
      "(() => { const i = document.querySelector('img.photo'); return !i || (i.complete && i.naturalWidth >= 800); })()",
    );
    if (!photoOk) throw new Error("photo did not load");
    const shot = await page.screenshot({ type: "png" });
    return new Uint8Array(shot);
  } finally {
    await browser.close();
  }
}
