import { describe, expect, it } from "vitest";
import { duplicateReason, renderPostHtml, similarity, validateDraft, visibleLength } from "../src/format";
import { draft } from "./helpers";

describe("rendering", () => {
  it("escapes model text and does not show source links", () => {
    const html = renderPostHtml(draft({ headline: "A <b>x</b> & y заголовок" }), "ky", "@chan");
    expect(html).toContain("<b>⚡️ A &lt;b&gt;x&lt;/b&gt; &amp; y заголовок</b>");
    expect(html).not.toContain("24.kg");
    expect(html.startsWith("#Миграция")).toBe(true);
    expect(html.endsWith('<a href="https://t.me/chan">Сираж Адилов | Мигрант • Саясат • Экономика</a>')).toBe(true);
  });
  it("drops non-http links", () => {
    const html = renderPostHtml(draft({ sources: [{ title: "x", url: "javascript:alert(1)", publisher: "x", date: "" }] }), "ky", "");
    expect(html).not.toContain("javascript");
  });
  it("counts visible length without tags", () => {
    expect(visibleLength("<b>abc</b> &amp;")).toBe(5);
  });
});

describe("validation", () => {
  it("accepts a normal draft", () => {
    expect(validateDraft(draft())).toEqual([]);
  });
  it("rejects clickbait, missing sources and emoji spam", () => {
    expect(validateDraft(draft({ headline: "СРОЧНО! Мигранттар үчүн жаңы эреже" }))).toContain("кликбейт в заголовке");
    expect(validateDraft(draft({ sources: [] }))).toContain("нет источников");
    expect(validateDraft(draft({ body: draft().body + " 🔥🔥🔥🔥" }))).toContain("слишком много эмодзи");
    expect(validateDraft(draft({ hashtag: "#Новости" }))[0]).toMatch(/недопустимый хештег/);
  });
});

describe("duplicates", () => {
  const prev = [{ headline: draft().headline, summary: draft().summary, sources: draft().sources }];
  it("detects the same headline", () => {
    expect(duplicateReason(draft(), prev)).not.toBeNull();
  });
  it("detects same source with similar summary", () => {
    const d = draft({
      headline: "Каттоо тартиби боюнча жаңылык: эмне өзгөрөт",
      summary: "МВД России изменило порядок регистрации иностранцев с января",
      sources: [{ ...draft().sources[0], url: "https://www.24.kg/article/test-1/?utm_source=tg" }],
    });
    expect(duplicateReason(d, prev)).toMatch(/тот же источник/);
  });
  it("allows a different topic", () => {
    const d = draft({
      headline: "Жогорку Кеңеш жер казынасы боюнча мыйзамды кабыл алды",
      summary: "Парламент принял поправки в закон о недрах во втором чтении",
      sources: [{ title: "x", url: "https://kenesh.kg/news/1", publisher: "ЖК", date: "" }],
    });
    expect(duplicateReason(d, prev)).toBeNull();
    expect(similarity("abc", "xyz")).toBe(0);
  });
});
