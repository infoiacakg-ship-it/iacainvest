const langs = ["ru", "ky", "en", "zh", "tr", "ar"];
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const logo = `<a class="logo" href="/LANG" aria-label="IACA — Investment Alliance of Central Asia"><img class="logo-emblem" src="/logo-emblem.png" width="56" height="56" alt=""><img class="logo-text" src="/logo-text-navy.png" width="212" height="60" alt="IACA — Investment Alliance of Central Asia"></a>`;
const legal = {
  ky: "«Борбордук Азиянын инвестициялык альянсы» ЖЧК · ИНН 01211202610053 · Кыргыз Республикасы, Бишкек ш., Анарбек Бакаев көчөсү, 130/2",
  ru: "ОсОО «Инвестиционный альянс Центральной Азии» · ИНН 01211202610053 · Кыргызская Республика, г. Бишкек, ул. Анарбека Бакаева, 130/2",
  en: "Registered legal name: ОсОО «Инвестиционный альянс Центральной Азии» · Tax ID 01211202610053 · Kyrgyz Republic, Bishkek, 130/2 Anarbek Bakaev Street",
  zh: "法定名称：ОсОО «Инвестиционный альянс Центральной Азии» · 税号 01211202610053 · 吉尔吉斯共和国，比什凯克，阿纳尔别克·巴卡耶夫街（Anarbek Bakaev），130/2号",
  tr: "Tescilli unvan: ОсОО «Инвестиционный альянс Центральной Азии» · Vergi no. 01211202610053 · Kırgız Cumhuriyeti, Bişkek, Anarbek Bakayev Caddesi, 130/2",
  ar: "الاسم القانوني: ОсОО «Инвестиционный альянс Центральной Азии» · الرقم الضريبي 01211202610053 · جمهورية قيرغيزستان، بيشكيك، شارع أناربيك باكاييف، 130/2",
};
function button(url, label, cls = "primary") {
  return `<a class="btn ${cls}" href="${url}">${esc(label)}</a>`;
}
function contactButton(url, label, variant = "") {
  return `<a class="btn contact-button ${variant}" href="${url}">${esc(label)}</a>`;
}
const pad2 = (n) => String(n).padStart(2, "0");
// Renders CMS plain text (blank-line paragraphs, "•" lists, short title lines and
// optional "Label: value" rows) as structured, escaped HTML.
// Home hero: cinematic loop (snow leopard over the Tian Shan), files in R2 static/hero/<version>/.
const HERO_MEDIA = "/_static/hero/v2";
// Web fonts: one stylesheet per language (only the scripts that page needs). Manrope (headings/UI) + Inter (text).
function fontLinks(lang) {
  const fam = ["family=Manrope:wght@500;600;700;800", "family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600"];
  if (lang === "zh") fam.push("family=Noto+Sans+SC:wght@400;500;700");
  if (lang === "ar") fam.push("family=Noto+Sans+Arabic:wght@400;500;600;700");
  return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.join("&")}&display=swap">`;
}
function richText(text, { pairs = false, cards = false } = {}) {
  if (cards) return richText(text, { pairs }).split(/(?=<h3>)/).filter((part) => part.trim()).map((part) => `<div class="rich-card">${part}</div>`).join("");
  const blocks = String(text ?? "")
    .replace(/\r/g, "")
    .replace(/([.!?])(\d+\.\s)/g, "$1\n\n$2")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  let html = "",
    items = [],
    rows = [];
  const flush = () => {
    if (items.length) html += `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (rows.length)
      html += `<dl class="text-pairs">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
    items = [];
    rows = [];
  };
  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    lines.forEach((line, i) => {
      const bullet = line.match(/^[•·▪–—-]\s*(.+)$/);
      if (bullet) {
        if (rows.length) flush();
        items.push(bullet[1]);
        return;
      }
      const pair = pairs && line.match(/^([^:：]{2,40})[:：]\s+(.{1,140})$/);
      if (pair && !/[.!?]\s/.test(pair[1])) {
        if (items.length) flush();
        rows.push([pair[1], pair[2].replace(/[.;]$/, "")]);
        return;
      }
      flush();
      const heading =
        line.length <= 90 && !/[.,;:!?…。：；，]$/u.test(line) && ((lines.length > 1 && i === 0) || /^\d+\.\s/.test(line));
      html += heading ? `<h3>${esc(line)}</h3>` : `<p>${esc(line)}</p>`;
    });
  }
  flush();
  return html;
}
// First descriptive paragraph of a CMS text, for cards and previews.
function excerpt(text, max = 220) {
  const paragraphs = String(text ?? "")
    .replace(/\r/g, "")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lead =
    paragraphs.find((p) => p.length > 80 && !/^[^:：]{2,40}[:：]/.test(p) && !/^\d+\.\s/.test(p)) ||
    paragraphs.join(" ");
  if (lead.length <= max) return lead;
  const cut = lead.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.7)).replace(/[,;:—–-]\s*$/, "") + "…";
}
function form(t, lang, type, service = "", project = null) {
  if (t.intakeEnabled === false)
    return `<section class="form-panel launch-contact-panel"><h2 class="panel-title">${esc(t.launchContactTitle)}</h2><p>${esc(t.launchContactText)}</p>${project ? `<div class="launch-selected-topic"><span>${esc(t.selectedProject)}</span><strong>${esc(project.title)}</strong></div>` : ""}${service ? `<div class="launch-selected-topic"><span>${esc(t.selectedService)}</span><strong>${esc(service)}</strong></div>` : ""}${cmsContactPanel({ contacts: t.publicContacts }, t, "cards")}</section>`;
  return `<form class="form-panel" id="enquiry"><div class="fields">${project ? `<div class="field full"><label for="selected-project">${esc(t.selectedProject)}</label><input id="selected-project" name="projectTitle" value="${esc(project.title)}" readonly><input type="hidden" name="projectId" value="${esc(project.id)}"></div>` : ""}${service ? `<div class="field full"><label for="selected-service">${esc(t.selectedService)}</label><input id="selected-service" name="service" value="${esc(service)}" readonly maxlength="200"></div>` : ""}${t.formLabels.map((x, i) => `<div class="field ${i === 4 ? "full" : ""}"><label for="f${i}">${esc(x)}</label>${i === 4 ? '<textarea id="f4" name="message" maxlength="5000" rows="5" required></textarea>' : `<input id="f${i}" name="${["name", "email", "company", "country"][i]}" type="${i === 1 ? "email" : "text"}" maxlength="${i === 1 ? 254 : 160}" ${i === 0 ? "required" : ""} autocomplete="${["name", "email", "organization", "country-name"][i]}">`}</div>`).join("")}<div class="field full"><p class="notice" id="contact-hint">${esc(t.contactHint)}</p></div>${t.contactLabels.map((label, i) => `<div class="field"><label for="contact-${i}">${esc(label)}</label><input id="contact-${i}" name="${["phone", "whatsapp", "telegram", "wechat"][i]}" type="${i < 2 ? "tel" : "text"}" maxlength="${i < 2 ? 40 : 100}" ${i < 2 ? 'dir="ltr" inputmode="tel"' : ""} placeholder="${["+996 …", "+996 …", "@username", "WeChat ID"][i]}" aria-describedby="contact-hint"></div>`).join("")}<div class="field full"><label for="preferred-contact">${esc(t.preferredLabel)}</label><select id="preferred-contact" name="preferredContact"><option value="">${esc(t.noPreference)}</option>${["email", "phone", "whatsapp", "telegram", "wechat"].map((value, i) => `<option value="${value}">${esc(i === 0 ? t.formLabels[1] : t.contactLabels[i - 1])}</option>`).join("")}</select></div></div><div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><label class="consent"><input type="checkbox" name="consent" required><span>${esc(t.consent)} <a href="/${lang}/privacy" target="_blank">${esc(t.privacy)}</a></span></label><button class="btn primary" type="submit">${esc(t.send)}</button><div class="form-status" id="status" role="status" aria-live="polite"></div></form>`;
}
const intro = (label, title, text) =>
  `<section class="page-head"><div class="wrap"><div class="eyebrow">${esc(label)}</div><h1>${esc(title)}</h1>${text ? `<p class="lead">${esc(text)}</p>` : ""}</div></section>`;
function empty(t, lang) {
  return `<div class="empty"><div><h3>${esc(t.empty)}</h3><p>${esc(t.emptyText)}</p></div><a class="text-link" href="/${lang}/entrepreneurs">${esc(t.submit)}</a></div>`;
}
const recordCache = new Map();
async function list(env, kind) {
  if (!env.BUCKET) return [];
  let cursor,
    objects = [];
  do {
    const result = await env.BUCKET.list({ prefix: kind + "/", limit: 1000, cursor });
    objects.push(...result.objects);
    cursor = result.truncated ? result.cursor : undefined;
  } while (cursor);
  // Shared edge cache keyed by a fingerprint of every key+etag: a cold isolate gets all records in one read.
  const shared = typeof caches !== "undefined" && objects.length && objects.every((o) => o.etag) ? caches.default : null;
  let cacheKey;
  if (shared) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(objects.map((o) => o.key + ":" + o.etag).join("|")));
    cacheKey = new Request(`https://records-cache.iacainvest.invalid/${kind}/${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`);
    const cached = await shared.match(cacheKey).catch(() => null);
    if (cached) {
      const records = await cached.json();
      objects.forEach((o, i) => records[i] && recordCache.set(o.key, { etag: o.etag, record: records[i] }));
      return records.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  }
  // Isolate-level cache: R2 list() returns each object's etag, so only new or changed records are read again.
  const known = new Map();
  for (const o of objects) {
    const hit = o.etag && recordCache.get(o.key);
    if (hit && hit.etag === o.etag) known.set(o.key, hit.record);
  }
  // A cold isolate first reads one snapshot of all records (one storage read instead of one per record:
  // Cloudflare limits a request to about 1000 storage operations).
  const snapshotKey = "cache/snapshot-" + kind + ".json";
  if (known.size < objects.length && objects.every((o) => o.etag)) {
    const snap = await env.BUCKET.get(snapshotKey).catch(() => null);
    const items = snap ? (await snap.json().catch(() => ({}))).items || {} : {};
    for (const o of objects) {
      const it = items[o.key];
      if (!known.has(o.key) && it && it.etag === o.etag) {
        known.set(o.key, it.record);
        recordCache.set(o.key, { etag: o.etag, record: it.record });
      }
    }
  }
  const missing = objects.filter((o) => !known.has(o.key));
  const batch = missing.slice(0, 300); // the rest is picked up by the next requests
  await Promise.all(
    batch.map(async (o) => {
      const object = await env.BUCKET.get(o.key);
      const record = object ? rebrandContent(await object.json()) : null;
      if (record) {
        known.set(o.key, record);
        if (o.etag) recordCache.set(o.key, { etag: o.etag, record });
      }
    }),
  );
  if (batch.length && objects.every((o) => o.etag) && env.BUCKET.put)
    await env.BUCKET.put(
      snapshotKey,
      JSON.stringify({ v: 1, items: Object.fromEntries(objects.filter((o) => known.has(o.key)).map((o) => [o.key, { etag: o.etag, record: known.get(o.key) }])) }),
    ).catch(() => {});
  const loaded = objects.map((o) => known.get(o.key) || null);
  if (shared && missing.length <= batch.length) await shared.put(cacheKey, new Response(JSON.stringify(loaded), { headers: { "content-type": "application/json", "cache-control": "max-age=86400" } })).catch(() => {});
  return loaded.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function localized(x, lang) {
  return x.lang === lang;
}
const budgetKeys = ["up-to-100k", "100k-to-1m", "1m-to-100m", "over-100m"];
function budgetOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n <= 100000 ? budgetKeys[0] : n <= 1000000 ? budgetKeys[1] : n <= 100000000 ? budgetKeys[2] : budgetKeys[3];
}
function projectSector(record, settings) {
  const sector =
    settings.sectors.find((s) => s.id === record.sectorId) ||
    settings.sectors.find((s) =>
      Object.values(s.labels).some(
        (label) =>
          label.trim().toLocaleLowerCase() ===
          String(record.sector || "")
            .trim()
            .toLocaleLowerCase(),
      ),
    );
  return sector
    ? { id: sector.id, label: sector.labels[record.lang] || sector.labels.en }
    : {
        id: record.sector ? "legacy:" + record.sector : "other",
        label: record.sector || settings.sectors.find((s) => s.id === "other")?.labels[record.lang] || "",
      };
}
function sectorOptions(rows, settings, lang) {
  const options = settings.sectors
    .filter((s) => s.enabled || rows.some((r) => projectSector(r, settings).id === s.id))
    .map((s) => ({ id: s.id, label: s.labels[lang] || s.labels.en }));
  for (const r of rows) {
    const sector = projectSector(r, settings);
    if (!options.some((x) => x.id === sector.id)) options.push(sector);
  }
  return options;
}
const money = (lang, value) =>
  new Intl.NumberFormat(lang, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
// Region: the CMS "regionId" field, or (for older records) a known region name
// found in the free-text region field or a "Регион: …" line of the description.
function projectRegionId(record) {
  if (projectRegions.some(([id]) => id === record.regionId)) return record.regionId;
  const candidates = [record.region || ""];
  for (const line of String(record.body || "").split("\n")) {
    const m = line.trim().match(/^(Регион|Region|Аймак|地区|Bölge|المنطقة)\s*[:：]\s*(.+)$/i);
    if (m) candidates.push(m[2]);
  }
  for (const text of candidates.map((c) => c.trim().toLocaleLowerCase()).filter(Boolean))
    for (const [id, labels] of projectRegions)
      if (Object.values(labels).some((l) => text.replace(/[.;]$/, "") === l.toLocaleLowerCase())) return id;
  return "";
}
// Owner 2026-12-02: publicly show only the city and the region (no district, village or street).
const publicPlace = (record, lang) => {
  const id = projectRegionId(record), region = id ? classLabel(projectRegions, id, lang) : "";
  if (!id) return String(record.location || record.region || "").trim(); // manual admin entries without a region id
  if (id === "bishkek" || id === "osh-city") return lang === "ru" ? `г. ${region}` : region;
  const m = lang === "ru" && String(record.locality || "").match(/^\s*(?:г\.|город)\s*([А-ЯЁA-Zа-яё][^,(;]*)/i);
  const city = m ? m[1].trim().replace(/^./, (c) => c.toUpperCase()) : "";
  return [city && `г. ${city}`, region].filter(Boolean).join(", ");
};
const projectInitiatorType = (record) =>
  projectInitiatorTypes.some(([id]) => id === record.initiatorType) ? record.initiatorType : "";
function projects(rows, t, lang, settings) {
  if (!rows.length) return empty(t, lang);
  return `<div class="project-list">${rows
    .map((x) => {
      const url = "/" + lang + "/projects/" + encodeURIComponent(x.id),
        sector = projectSector(x, settings).label;
      return `<article class="project-card" data-search="${esc(x.title + " " + (x.summary || "") + " " + sector + " " + projectNumber(x))}">${mediaCover(x, "projects")}<div class="project-card-body"><div class="project-card-meta">${projectNumber(x) ? `<span class="project-number">${esc(projectNumber(x))}</span>` : ""}<span class="project-sector">${esc(sector || "IACA")}</span>${budgetOf(x.amountUSD) ? `<span class="investment-amount">${money(lang, x.amountUSD)}</span>` : `<span class="investment-amount investment-amount-tbd">${esc(AMOUNT_TBD[lang] || AMOUNT_TBD.en)}</span>`}</div><h3><a href="${url}">${esc(x.title)}</a></h3><p class="project-summary">${esc(x.summary || excerpt(x.body))}</p><a class="text-link" href="${url}">${esc(t.projectDetails)}</a></div></article>`;
    })
    .join("")}</div>`;
}
/** Public project number from the Google Drive base (e.g. "IACA-001"); empty for projects without one. */
const projectNumber = (record) => (/^IACA-\d{3,6}$/.test(String(record?.iacaId || "")) ? "№ " + record.iacaId : "");
const AMOUNT_TBD = { ru: "Сумма уточняется", en: "Amount to be confirmed", zh: "金额待定", tr: "Tutar netleştiriliyor", ar: "المبلغ قيد التحديد", ky: "Сумма такталууда" };
const OPEN_FOR_INVESTMENT = { ru: "Открыт для инвестиций", en: "Open for investment", zh: "开放投资", tr: "Yatırıma açık", ar: "متاح للاستثمار", ky: "Инвестиция үчүн ачык" };
const PASSPORT_ILLUSTRATION = { ru: "Иллюстрация из паспорта проекта", en: "Illustration from the project passport", zh: "项目护照中的插图", tr: "Proje pasaportundan görsel", ar: "صورة من جواز المشروع", ky: "Долбоордун паспортунан сүрөт" };
// Icons for the project page section cards (by the section headings used in project passports).
const PROJECT_SECTION_ICONS = { "Project goal": "target", "Долбоордун максаты": "target", "项目目标": "target", "Projenin amacı": "target", "هدف المشروع": "target", "Цель проекта": "target", "Анализ рынка": "chart", "Юнит-экономика": "calc", "Структура финансирования": "coins", "План реализации": "steps", "Ожидаемый социальный эффект": "people" };
const PROJECT_HIDDEN_SECTIONS = new Set(["Юнит-экономика", "План реализации", "Анализ рынка", "Структура финансирования", "Ожидаемый социальный эффект"]);
const projectCards = (html) => html.replace(/<div class="rich-card"><h3>([^<]*)<\/h3>[\s\S]*?(?=<div class="rich-card">|$)/g, (m, title) => (PROJECT_HIDDEN_SECTIONS.has(title.trim()) ? "" : m)).replace(/<div class="rich-card"><h3>([^<]*)<\/h3>/g, (m, title) => (PROJECT_SECTION_ICONS[title] ? `<div class="rich-card" data-icon="${PROJECT_SECTION_ICONS[title]}"><h3>${title}</h3>` : m));
const PROJECT_ID_LABEL = { ru: "Идентификационный номер проекта", en: "Project ID number", zh: "项目识别编号", tr: "Proje kimlik numarası", ar: "رقم تعريف المشروع", ky: "Долбоордун идентификациялык номери" };
function projectPage(record, t, lang, settings, requestType = "", related = []) {
  const amount = money(lang, record.amountUSD),
    firstImage = record.media?.find((m) => m.type.startsWith("image/")),
    imageCount = (record.media || []).filter((m) => m.type.startsWith("image/")).length,
    media = (record.media || []).some((m) => m !== firstImage) ? mediaGallery(record, "projects", t, true) : "",
    sector = projectSector(record, settings).label,
    pairs = (rows) => rows.map((row) => `<div><dt>${esc(row.label)}</dt><dd>${esc(row.value)}</dd></div>`).join("");
  return (
    `<section class="page-head project-head"><div class="wrap"><a class="back-link" href="/${lang}/projects">${esc(t.backToProjects)}</a><div class="eyebrow"><a class="eyebrow-link" href="/${lang}/projects?sector=${encodeURIComponent(projectSector(record, settings).id)}">${esc(sector)}</a></div>${projectNumber(record) ? `<div class="project-number"><span class="project-number-label">${esc(PROJECT_ID_LABEL[lang] || PROJECT_ID_LABEL.en)}</span><span class="project-number-id">${esc(record.iacaId)}</span></div>` : ""}<h1>${esc(record.title)}</h1>${record.summary ? `<p class="lead">${esc(record.summary)}</p>` : ""}</div></section>` +
    `<section class="section project-detail-section"><div class="wrap project-detail-layout"><div class="project-main-column">${firstImage ? `<figure class="project-hero-media">${mediaCover(record, "projects").replace('loading="lazy"', 'fetchpriority="high"')}<span class="project-hero-badge">${esc(OPEN_FOR_INVESTMENT[lang] || OPEN_FOR_INVESTMENT.en)}</span>${imageCount > 1 ? `<span class="project-hero-count">1 / ${imageCount}</span>` : ""}<figcaption>${esc(PASSPORT_ILLUSTRATION[lang] || PASSPORT_ILLUSTRATION.en)}</figcaption></figure>` : ""}<article class="project-block project-block-cards prose"><h2 data-icon="doc">${esc(t.projectDescription)}</h2>${projectCards(richText(record.body, { pairs: true, cards: true }))}</article>${record.financials?.length ? `<section class="project-block" data-icon="coins"><h2>${esc(t.projectFinancials)}</h2><div class="project-figures">${record.financials.map((row) => `<div class="project-figure"><span>${esc(row.label)}</span><strong>${esc(row.value)}</strong></div>`).join("")}</div></section>` : ""}${record.participation ? `<section class="project-block prose" data-icon="people"><h2>${esc(t.projectParticipation)}</h2>${richText(record.participation)}</section>` : ""}${record.parameters?.length ? `<section class="project-block" data-icon="list"><h2>${esc(t.projectParameters)}</h2><dl class="text-pairs">${pairs(record.parameters)}</dl></section>` : ""}${publicPlace(record, lang) ? `<section class="project-block project-location prose" data-icon="pin"><h2>${esc(t.projectLocation)}</h2><p>${esc(publicPlace(record, lang))}</p></section>` : ""}${media ? `<section class="project-block" data-icon="image"><h2>${esc(t.projectMaterials)}</h2>${media}</section>` : ""}</div><aside class="project-sidebar"><div class="project-side-card"><dl class="project-facts"><div><dt>${esc(t.investmentLabel)}</dt>${Number(record.amountUSD) > 0 ? `<dd class="project-facts-amount">${amount}</dd>` : `<dd>${esc(AMOUNT_TBD[lang] || AMOUNT_TBD.en)}</dd>`}</div>${publicPlace(record, lang) ? `<div><dt>${esc(t.projectRegion)}</dt><dd>${projectRegionId(record) ? `<a class="facts-link" href="/${lang}/projects?region=${encodeURIComponent(projectRegionId(record))}">${esc(publicPlace(record, lang))}</a>` : esc(publicPlace(record, lang))}</dd></div>` : ""}<div><dt>${esc(t.sectorLabel)}</dt><dd>${esc(sector)}</dd></div>${record.stage ? `<div><dt>${esc(t.projectStage)}</dt><dd>${esc(t.projectStages[record.stage] || record.stage)}</dd></div>` : ""}</dl><div class="project-side-actions">${button("#project-enquiry", t.projectDiscuss)}${button("?request=presentation#project-enquiry", t.presentationRequest, "secondary")}</div></div><div class="project-partner"><strong>${esc(t.projectCoordination)}</strong><p>${esc(t.projectEnquiryText)}</p><a class="project-partner-link" href="#project-enquiry">${esc(t.projectDiscuss)}<span aria-hidden="true">→</span></a></div></aside></div></section>${related.length ? `<section class="section project-related"><div class="wrap"><h2>${esc(((SEO_TEXT[lang] || SEO_TEXT.en).related).replace("{sector}", projectSector(record, settings).label))}</h2>${projects(related, t, lang, settings)}</div></section>` : ""}<section class="section section-alt project-enquiry" id="project-enquiry"><div class="wrap form-layout"><div class="form-intro"><h2>${esc(t.projectEnquiryTitle)}</h2><p>${esc(t.projectEnquiryText)}</p><p class="small-note">${esc(t.formDesc)}</p></div>${form(t, lang, "investor", requestType === "presentation" ? t.presentationRequest : "", record)}</div></section>`
  );
}
function services(t, lang) {
  return `<div class="service-list">${t.services
    .map(
      (title, i) =>
        `<details class="service-detail" id="service-${i + 1}"><summary><span class="service-heading"><h2>${esc(title)}</h2><span class="service-short">${esc(t.serviceText?.[i] || "")}</span></span><span class="detail-toggle" aria-hidden="true"></span></summary><div class="service-content">${i === 8 ? `<p>${esc(t.designIntro)}</p>` : ""}<ul>${t.serviceDetails[i].map((item) => `<li>${esc(item)}</li>`).join("")}</ul>${i === 8 ? `<p class="small-note">${esc(t.designLicenseNote)}</p>` : ""}<div class="actions">${button("/" + lang + "/contacts?service=" + encodeURIComponent(title), i === 8 ? t.designRequest : t.request, "secondary")}</div></div></details>`,
    )
    .join(
      "",
    )}</div><div class="service-notes"><p>${esc(t.servicePrice)}</p><p>${esc(t.specialistNote)}</p></div>`;
}
function directorPortrait(settings, t, small = false) {
  return mediaUUID(settings.directorPhoto)
    ? `<span class="director-portrait ${small ? "director-portrait-small" : ""}"><img src="/_media/director/${settings.directorPhoto}" alt="${esc(t.director)}" width="${small ? 72 : 480}" height="${small ? 72 : 600}" loading="lazy" decoding="async"></span>`
    : "";
}
const sourceLinks = (links) =>
  links.map(([href, label]) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join("");
function investorOverview(t, lang, settings) {
  const v = t.investorLetter,
    x = t.investorExperience,
    source = lang === "ru" || lang === "ky" ? "ru" : "en",
    sectorIds = ["energy", "industry", "mining", "construction", "agriculture", "logistics", "tourism"];
  return `<section class="page-head page-head-split"><div class="wrap"><div class="page-head-main"><div class="eyebrow">${esc(t.nav[2])}</div><h1>${esc(v.headline)}</h1><p class="lead">${esc(v.openingStrong)}</p><p>${esc(v.invitation)}</p><div class="actions">${button("#investor-enquiry", t.investorPage.cta)}${button("/" + lang + "/projects", t.all, "secondary")}</div></div><aside class="head-aside"><div class="aside-label">${esc(x.summaryLabel)}</div><h2>${esc(x.summaryTitle)}</h2><p>${esc(v.purpose)}</p><ul class="plain-list">${x.summaryBenefits.map((text) => `<li>${esc(text)}</li>`).join("")}</ul></aside></div><div class="wrap"><nav class="section-nav" aria-label="${esc(x.sectionNavLabel)}"><a href="#why-kyrgyzstan">${esc(v.whyTitle)}</a><a href="#investment-protection">${esc(v.protectionTitle)}</a><a href="#investment-focus">${esc(v.sectorsTitle)}</a><a href="#iaca-partnership">${esc(v.supportTitle)}</a></nav></div></section>
<section class="section" id="why-kyrgyzstan"><div class="wrap split"><div class="split-head"><div class="section-label">${esc(x.countryName)}</div><h2 class="country-title"><img class="country-title-flag" src="${FLAGS.kg}" alt="" width="36" height="24" loading="lazy">${esc(v.whyTitle)}</h2><p class="lead">${esc(v.whyLead)}</p><a class="text-link" href="https://invest.gov.kg/${source}/why-kyrgyzstan" target="_blank" rel="noopener noreferrer">${esc(v.sourcesLabel)}</a></div><ol class="numbered-rows">${[v.geography, v.membership, v.resources].map((text, i) => `<li><div><h3>${esc(x.countryTitles[i])}</h3><p>${esc(text)}</p></div></li>`).join("")}</ol></div></section>
<section class="section section-alt" id="investment-protection"><div class="wrap split"><div class="split-head"><div class="section-label">${esc(x.legalLabel)}</div><h2>${esc(v.protectionTitle)}</h2><p class="lead">${esc(v.protectionLead)}</p><p>${esc(v.protectionIntro)}</p><a class="text-link" href="https://invest.gov.kg/${source}/invest-compass/start/investment-climate" target="_blank" rel="noopener noreferrer">${esc(x.legalSourceLabel)}</a></div><ol class="numbered-rows">${v.protectionItems.map((item, i) => `<li><div><h3>${esc(item)}</h3><p>${esc(x.legalDetails[i] || "")}</p></div></li>`).join("")}</ol></div><div class="wrap"><p class="small-note rule-note">${esc(v.protectionEnd)}</p></div></section>
<section class="section" id="investment-focus"><div class="wrap"><div class="heading-row"><div><div class="section-label">${esc(t.nav[3])}</div><h2>${esc(v.sectorsTitle)}</h2><p class="section-intro">${esc(v.sectorsIntro)}</p></div><a class="text-link" href="/${lang}/projects">${esc(t.all)}</a></div><div class="sector-index">${v.sectors.map((item, i) => `<a class="sector-row" href="/${lang}/projects?sector=${sectorIds[i]}"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p><span class="sector-row-action">${esc(t.folderView)}</span></a>`).join("")}</div></div></section>
<section class="section section-alt"><div class="wrap"><div class="section-label">IACA</div><h2>${esc(x.whyUsTitle)}</h2><div class="columns-3">${x.reasons.map((item, i) => `<article class="column-item"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></article>`).join("")}</div></div></section>
<section class="section" id="iaca-partnership"><div class="wrap split"><div class="split-head"><div class="section-label">${esc(x.summaryLabel)}</div><h2>${esc(v.supportTitle)}</h2><p>${esc(v.supportIntro)}</p></div><div><ul class="check-list">${v.supportItems.map((item) => `<li>${esc(item)}</li>`).join("")}</ul><p class="statement">${esc(v.supportStrong)}</p><div class="actions">${button("#investor-enquiry", t.investorPage.cta)}${button("/" + lang + "/services", t.nav[4], "secondary")}</div></div></div></section>
<section class="section section-dark letter"><div class="wrap split"><div class="split-head"><div class="section-label">${esc(t.companyLocalName)}</div><h2>${esc(v.closingTitle)}</h2><p>${esc(v.conviction)}</p></div><div class="letter-body"><p class="lead">${esc(v.closingInvite)}</p><p>${esc(v.closingReady)}</p><div class="signature"><p>${esc(v.salutation)}</p><div class="director-identity">${directorPortrait(settings, t, true)}<div><strong>${esc(t.director)}</strong><span>${esc(t.role)}</span></div></div></div><details class="sources"><summary>${esc(v.sourcesLabel)}</summary><div>${sourceLinks([
    [`https://invest.gov.kg/${source}/why-kyrgyzstan`, "National Investment Agency · Kyrgyz Republic"],
    [`https://invest.gov.kg/${source}/invest-compass/start/investment-climate`, "National Investment Agency · Investment Climate"],
    ["https://www.wto.org/english/thewto_e/countries_e/kyrgyz_republic_e.htm", "WTO · Kyrgyz Republic"],
    ["https://docs.eaeunion.org/en/documents/236/1400/", "EAEU · Accession Treaty"],
  ])}</div></details></div></div></section>`;
}
function entrepreneurOverview(t, lang) {
  const v = t.entrepreneurPage;
  return `<section class="page-head"><div class="wrap"><div class="eyebrow">${esc(t.nav[1])}</div><h1>${esc(v.headline)}</h1><p class="lead">${esc(v.lead)}</p><div class="actions">${button("#entrepreneur-enquiry", v.cta)}${button("/" + lang + "/services", t.nav[4], "secondary")}</div></div></section><section class="section"><div class="wrap split"><div class="split-head"><h2>${esc(v.appealTitle)}</h2></div><p class="lead">${esc(v.appealText)}</p></div><div class="wrap columns-3 columns-spaced">${v.values.map((title, i) => `<article class="column-item"><h3>${esc(title)}</h3><p>${esc(v.valueTexts[i])}</p></article>`).join("")}</div></section><section class="section section-alt"><div class="wrap split"><div class="split-head"><h2>${esc(v.partnerTitle)}</h2></div><div><p>${esc(v.partnerText)}</p><p>${esc(v.invitation)}</p><h3 class="list-title">${esc(t.services[0])}</h3><ul class="check-list">${t.serviceDetails[0].map((item) => `<li>${esc(item)}</li>`).join("")}</ul></div></div></section>`;
}
const languageInfo = [
  ["ru", "RU", "Русский", "ru"],
  ["ky", "КЫР", "Кыргызча", "kg"],
  ["en", "EN", "English", "gb"],
  ["zh", "中文", "中文", "cn"],
  ["tr", "TR", "Türkçe", "tr"],
  ["ar", "AR", "العربية", "sa"],
];
function languageSwitcher(t, lang, suffix) {
  const current = languageInfo.find((x) => x[0] === lang);
  return `<details class="language-picker" id="language-picker"><summary aria-label="${esc(t.languageLabel)}: ${current[2]}"><img class="language-flag" src="${FLAGS[current[3]]}" width="24" height="24" alt=""><span>${current[1]}</span></summary><div class="language-options"><p class="language-options-title">${esc(t.languageLabel)}</p><div class="language-grid">${languageInfo.map(([l, short, name, flag]) => `<a class="language-option" lang="${l}" hreflang="${l}" href="/${l}${esc(suffix)}" ${l === lang ? 'aria-current="true"' : ""}><img class="language-flag" src="${FLAGS[flag]}" width="25" height="25" alt=""><span>${name}</span></a>`).join("")}</div></div></details>`;
}
function budgetNavigation(rows, t, lang, selected = "", sector = "", q = "", extra = {}) {
  return `<nav class="budget-ranges" aria-label="${esc(t.budgetTitle)}">${budgetKeys
    .map((key, i) => {
      const count = rows.filter((x) => budgetOf(x.amountUSD) === key).length;
      const href = `/${lang}/projects?${esc(new URLSearchParams({ budget: key, ...(sector ? { sector } : {}), ...(extra.region ? { region: extra.region } : {}), ...(extra.initiator ? { initiator: extra.initiator } : {}), ...(q ? { q } : {}) }).toString())}`;
      return `<a class="budget-range ${selected === key ? "selected" : ""} ${count ? "" : "is-empty"}" href="${href}" ${selected === key ? 'aria-current="page"' : ""}><span class="budget-range-copy"><span class="budget-range-amount">${esc(t.budgetAmounts[i])} <small>USD</small></span><span class="budget-range-label">${esc(t.budgetFolders[i])}</span></span><span class="budget-range-count" aria-label="${esc(t.folderCountLabel)}: ${count}">${count}</span></a>`;
    })
    .join("")}</nav>`;
}
function newsPreview(news, t, lang) {
  return `<div class="news-list">${news
    .map(
      (x) =>
        `<article class="news-item"><div class="news-meta">${esc(x.sector === "analytics" ? t.analytics : t.news)}</div><h3><a href="/${lang}/media/${encodeURIComponent(x.id)}">${esc(x.title)}</a></h3><p>${esc(excerpt(x.body, 180))}</p></article>`,
    )
    .join("")}</div>`;
}
function homepage(t, lang, pr, news, settings) {
  const base = "/" + lang,
    portrait = directorPortrait(settings, t);
  return `<section class="hero hero-panorama hero-cinematic"><div class="hero-backdrop" aria-hidden="true"><picture><source media="(max-width: 720px)" srcset="${HERO_MEDIA}/poster-portrait.jpg"><img src="${HERO_MEDIA}/poster-1920.jpg" srcset="${HERO_MEDIA}/poster-960.jpg 960w, ${HERO_MEDIA}/poster-1920.jpg 1920w" sizes="100vw" width="1920" height="1080" alt="" fetchpriority="high" decoding="async"></picture><video class="hero-video" autoplay muted loop playsinline disablepictureinpicture disableremoteplayback preload="none" data-src-phone="${HERO_MEDIA}/loop-portrait.mp4" data-src-wide="${HERO_MEDIA}/loop-1080.mp4"></video></div><div class="wrap hero-layout"><div class="hero-main"><div class="hero-headline"><div class="eyebrow hero-company-local">${esc(t.companyLocalName)}</div><h1>${cmsRich(t.title.replace(/<span>\s*[.。]\s*<\/span>\s*$/u, ""))}</h1></div><p class="lead">${esc(t.intro)}</p><div class="actions">${button(base + "/investors", t.invest)}${button(base + "/entrepreneurs", t.submit, "secondary")}</div><a class="text-link" href="${base}/contacts?service=${encodeURIComponent(t.ideaService)}">${esc(t.ideaCTA)}</a></div></div></section>
<section class="hero-paths-strip"><div class="wrap"><nav class="hero-paths" aria-label="${esc(t.focus)}">${[1, 0, 2]
    .map(
      (i) =>
        `<a class="hero-path" href="${base}/${["entrepreneurs", "investors", "services"][i]}"><span class="hero-path-title">${esc(t.paths[i])}</span><span class="hero-path-text">${esc(t.pathText[i])}</span></a>`,
    )
    .join("")}</nav></div></section>
<section class="section section-alt" id="about"><div class="wrap about-layout"><div class="about-copy"><div class="section-label">${esc(t.nav[0])}</div><h2>${cmsRich(t.aboutTitle)}</h2><p class="lead">${esc(t.aboutText)}</p><h3 class="list-title">${esc(t.investorLetter.sectorsTitle)}</h3><ul class="inline-list">${t.investorLetter.sectors.map((x) => `<li><a href="${base}/investors#investment-focus">${esc(x.title)}</a></li>`).join("")}</ul></div><div class="leadership"><figure class="director-figure ${portrait ? "" : "no-portrait"}">${portrait}<figcaption class="director-identity-caption"><span class="aside-label">${esc(t.directorLabel)}</span><strong>${esc(t.director)}</strong><span>${esc(t.role)}</span></figcaption></figure>${teamCards(settings.team, lang)}</div></div></section>
<section class="section"><div class="wrap"><div class="heading-row"><div><div class="section-label">${esc(t.budgetTitle)}</div><h2>${esc(t.projectsTitle)}</h2><p class="section-intro">${esc(t.projectsText)}</p></div><a class="text-link" href="${base}/projects">${esc(t.all)}</a></div>${budgetNavigation(pr, t, lang)}${pr.length ? projects(pr.slice(0, 3), t, lang, settings) : `<p class="small-note">${esc(t.emptyText)}</p>`}</div></section>
<section class="section section-alt"><div class="wrap"><div class="heading-row"><div><div class="section-label">${esc(t.process)}</div><h2>${esc(t.processTitle)}</h2><p class="section-intro">${esc(t.processIntro)}</p></div></div><ol class="steps">${t.steps.map((x, i) => `<li><span class="step-number" aria-hidden="true">${pad2(i + 1)}</span><h3>${esc(x)}</h3><p>${esc(t.stepText[i])}</p></li>`).join("")}</ol></div></section>
<section class="section"><div class="wrap"><div class="heading-row"><div><div class="section-label">${esc(t.news)} · ${esc(t.analytics)}</div><h2>${esc(t.mediaTitle)}</h2></div><a class="text-link" href="${base}/media">${esc(t.more)}</a></div>${news.length ? newsPreview(news.slice(0, 3), t, lang) : `<p class="small-note">${esc(t.noNews)}</p>`}</div></section>`;
}

async function page(request, env) {
  const u = new URL(request.url),
    parts = u.pathname.split("/").filter(Boolean),
    lang = langs.includes(parts[0]) ? parts[0] : "ru",
    route = parts[1] || "",
    base = "/" + lang;
  // Independent storage reads run in parallel (faster first byte).
  const [t, settings, allProjects, allPages, allNews, teamDoc] = await Promise.all([
    cmsLocale(env, lang),
    cmsSettings(env),
    list(env, "projects"),
    list(env, "pages"),
    list(env, "news"),
    cmsRead(env, "team", { members: [] }),
  ]);
  settings.team = Array.isArray(teamDoc.data?.members) ? teamDoc.data.members : [];
  let status = parts.length && !langs.includes(parts[0]) ? 404 : 200;
  const seo = { crumbs: [], project: null, image: "", items: [], meta: null };
  t.intakeEnabled = !!(env.BUCKET && env.INTAKE_ENABLED === "true" && (env.ADMIN_USER_IDS || (await cmsOwner(env))));
  t.publicContacts = settings.contacts;
  const whatsappQuickLink = route === "admin" ? "" : whatsappQuickAccess(settings, t, lang);
  let body = "",
    title = t.footerText,
    type = route === "entrepreneurs" ? "entrepreneur" : route === "investors" ? "investor" : "contact";
  const pr = allProjects.filter((x) => localized(x, lang) && x.published !== false);
  const customPages = allPages.filter((x) => localized(x, lang) && x.published !== false);
  const news = allNews.filter((x) => localized(x, lang) && x.published !== false);
  const S = SEO_TEXT[lang] || SEO_TEXT.en;
  const home = { name: S.home_crumb, url: u.origin + base };
  const notFound = () => {
    status = 404;
    title = S.notFound[0];
    body =
      intro("404", S.notFound[0], S.notFound[1]) +
      `<section class="section"><div class="wrap"><p><a class="btn primary" href="${base}">${esc(S.notFound[2])}</a> <a class="btn secondary" href="${base}/projects">${esc(S.notFound[3])}</a></p></div></section>`;
  };
  if (status === 404) notFound();
  else if (!route) {
    title = "IACA — " + t.footerText;
    body = homepage(t, lang, pr, news, settings);
  } else if (["investors", "entrepreneurs", "contacts"].includes(route)) {
    const isInvestor = route === "investors",
      isEntrepreneur = route === "entrepreneurs",
      audience = isInvestor ? t.investorPage : isEntrepreneur ? t.entrepreneurPage : null;
    title = isInvestor ? t.investorLetter.headline : audience ? audience.headline : t.contactsTitle;
    const isContacts = route === "contacts",
      hasContacts = Object.values(settings.contacts).some(Boolean);
    body =
      (isInvestor
        ? investorOverview(t, lang, settings)
        : isEntrepreneur
          ? entrepreneurOverview(t, lang)
          : intro(t.contact, title, hasContacts ? t.contactAvailableNote : t.contactsText)) +
      `<section class="section ${isContacts ? "contacts-section" : "section-alt"}" ${isInvestor ? 'id="investor-enquiry"' : isEntrepreneur ? 'id="entrepreneur-enquiry"' : ""}><div class="wrap form-layout"><div class="form-intro">${isContacts ? `<h2>${esc(t.contactPage.lead)}</h2><p>${esc(t.contactPage.text)}</p><div class="contact-office"><h3>${esc(t.contactPage.office)}</h3><p>${esc(t.legalText)}</p></div>` : `<div class="section-label">${esc(isInvestor ? t.investorPage.formTitle : t.formTitle)}</div><h2>${esc(isInvestor ? t.investorPage.nextTitle : t.entrepreneurPage.formTitle)}</h2><p>${esc(isInvestor ? t.investorPage.nextText : t.entrepreneurPage.formText)}</p>`}<p class="small-note">${esc(t.formDesc)}</p><p class="small-note">${esc(t.servicesIntro)} <a class="text-link" href="${base}/services">${esc(t.nav[4])}</a></p></div>${form(t, lang, type, (u.searchParams.get("service") || "").slice(0, 200))}</div></section>`;
  } else if (route === "services") {
    title = t.nav[4];
    body =
      intro(t.nav[4], t.servicesTitle, t.servicesIntro) +
      `<section class="section"><div class="wrap">${services(t, lang)}</div></section>`;
  } else if (route === "projects" && parts[2]) {
    // The same project in another language shares the IACA number: /en/projects/<ru id> opens the English card.
    const linked = allProjects.find((p) => p.id === parts[2]);
    const record = pr.find((p) => p.id === parts[2]) || (linked?.iacaId ? pr.find((p) => p.iacaId === linked.iacaId) : undefined);
    if (!record || parts.length !== 3) notFound();
    else {
      title = record.title;
      type = "investor";
      const related = pr.filter((p) => p.id !== record.id && projectSector(p, settings).id === projectSector(record, settings).id).slice(0, 3);
      body = projectPage(record, t, lang, settings, u.searchParams.get("request"), related);
      const sector = projectSector(record, settings).label,
        place = publicPlace(record, lang),
        amount = Number(record.amountUSD) > 0 ? money(lang, record.amountUSD) : "";
      seo.meta = seoProjectMeta(record, lang, { sector, place, amount });
      const cover = record.media?.find((m) => m.type.startsWith("image/"));
      seo.image = cover ? `${u.origin}/_media/projects/${record.id}/${cover.id}` : "";
      seo.crumbs = [home, { name: S.projects_crumb, url: u.origin + base + "/projects" }, { name: record.title, url: u.origin + base + "/projects/" + record.id }];
      seo.path = base + "/projects/" + record.id;
      seo.alternates = allProjects
        .filter((p) => p.published !== false && (p.id === record.id || (record.iacaId && p.iacaId === record.iacaId)) && langs.includes(p.lang))
        .map((p) => [p.lang, u.origin + "/" + p.lang + "/projects/" + p.id]);
      seo.project = {
        "@type": "Thing",
        name: record.title,
        description: seo.meta.description,
        ...(record.iacaId ? { identifier: record.iacaId } : {}),
        ...(seo.image ? { image: seo.image } : {}),
        ...(place ? { location: place } : {}),
      };
    }
  } else if (route === "projects") {
    title = t.projectsTitle;
    const selected = budgetKeys.includes(u.searchParams.get("budget")) ? u.searchParams.get("budget") : "";
    const options = sectorOptions(pr, settings, lang),
      sector = options.some((s) => s.id === u.searchParams.get("sector")) ? u.searchParams.get("sector") : "";
    const q = (u.searchParams.get("q") || "").trim().slice(0, 160);
    const region = projectRegions.some(([id]) => id === u.searchParams.get("region")) ? u.searchParams.get("region") : "",
      initiator = ""; // owner 2026-12-02: initiator type is not shown or filterable publicly
    const sectorRows = pr.filter(
      (x) =>
        (!sector || projectSector(x, settings).id === sector) &&
        (!region || projectRegionId(x) === region) &&
        (!initiator || projectInitiatorType(x) === initiator),
    );
    const filtered = sectorRows.filter(
      (x) =>
        (!selected || budgetOf(x.amountUSD) === selected) &&
        (!q ||
          (x.title + " " + x.body + " " + projectSector(x, settings).label)
            .toLocaleLowerCase()
            .includes(q.toLocaleLowerCase())),
    );
    seo.items = filtered.map((p) => ({ url: u.origin + base + "/projects/" + p.id, name: p.title }));
    // One sector or one region (and nothing else) is a landing page of its own: indexable, own title and heading.
    const onlyKeys = [...u.searchParams.keys()];
    if (filtered.length && onlyKeys.length === 1 && ((onlyKeys[0] === "sector" && sector) || (onlyKeys[0] === "region" && region))) {
      const label = sector ? options.find((o) => o.id === sector)?.label || "" : classLabel(projectRegions, region, lang);
      const landing = seoLanding(sector ? "sector" : "region", lang, label, filtered.length);
      seo.meta = { title: landing.title, description: landing.description };
      seo.path = base + "/projects?" + onlyKeys[0] + "=" + encodeURIComponent(sector || region);
      seo.alternates = langs.map((l) => [l, u.origin + "/" + l + "/projects?" + onlyKeys[0] + "=" + encodeURIComponent(sector || region)]);
      seo.crumbs = [home, { name: S.projects_crumb, url: u.origin + base + "/projects" }, { name: landing.heading, url: u.origin + seo.path }];
      title = landing.heading;
    }
    body =
      intro(t.budgetTitle, title, t.projectsText) +
      `<section class="section catalog"><div class="wrap"><div class="catalog-controls"><div class="catalog-ranges"><h2 class="control-title">${esc(t.budgetTitle)}</h2>${budgetNavigation(sectorRows, t, lang, selected, sector, q, { region, initiator })}<p class="small-note">${esc(t.currencyNote)}</p></div><form class="project-filters" id="project-filters" method="get" action="${base}/projects"><h2 class="control-title">${esc(t.search)}</h2>${selected ? `<input type="hidden" name="budget" value="${selected}">` : ""}<div class="field"><label for="sector-filter">${esc(t.sectorLabel)}</label><select id="sector-filter" name="sector"><option value="">${esc(t.allSectors)}</option>${options.map((o) => `<option value="${esc(o.id)}" ${o.id === sector ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></div><div class="field"><label for="region-filter">${esc(t.projectRegion)}</label><select id="region-filter" name="region"><option value="">${esc(t.allRegions)}</option>${projectRegions.map(([id, labels]) => `<option value="${id}" ${id === region ? "selected" : ""}>${esc(labels[lang] || labels.en)}</option>`).join("")}</select></div><div class="field"><label for="search">${esc(t.search)}</label><input id="search" name="q" type="search" maxlength="160" value="${esc(q)}"></div><div class="filter-actions"><button class="btn primary" type="submit">${esc(t.applyFilters)}</button>${selected || sector || q || region || initiator ? `<a class="text-link" href="${base}/projects">${esc(t.resetFilters)}</a>` : ""}</div></form></div><div class="catalog-results"><h2 class="results-title">${esc(selected ? t.budgetFolders[budgetKeys.indexOf(selected)] : t.allProjects)} <span>${filtered.length}</span></h2>${filtered.length ? projects(filtered, t, lang, settings) : selected || sector || q || region || initiator ? `<div class="empty"><p>${esc(t.emptyFilters)}</p></div>` : empty(t, lang)}<p id="noresults" class="empty" hidden>${esc(t.noResults)}</p></div></div></section>`;
  } else if (route === "media" && parts[2]) {
    const N = SEO_NEWS[lang] || SEO_NEWS.en;
    const item = news.find((x) => x.id === parts[2]);
    if (!item || parts.length !== 3) notFound();
    else {
      title = item.title;
      const image = item.media?.find((m) => m.type.startsWith("image/")),
        rest = { ...item, media: (item.media || []).filter((m) => m !== image) },
        date = seoDate(item.createdAt, lang);
      body =
        `<section class="page-head"><div class="wrap"><a class="back-link" href="${base}/media">${esc(N.back)}</a><div class="eyebrow">${esc(item.sector === "analytics" ? t.analytics : t.news)}${date ? ` · <time datetime="${esc(String(item.createdAt).slice(0, 10))}">${esc(date)}</time>` : ""}</div><h1>${esc(item.title)}</h1></div></section>` +
        `<section class="section"><div class="wrap"><article class="news-article news-single"><div class="news-article-body prose">${richText(item.body)}${mediaGallery(rest, "news", t)}</div>${image ? `<figure class="news-article-figure"><img src="/_media/news/${esc(item.id)}/${esc(image.id)}" alt="${esc(image.alt || item.title)}" fetchpriority="high" decoding="async">${image.caption || image.illustrative ? `<figcaption>${esc([image.caption, image.illustrative ? N.illustration : ""].filter(Boolean).join(" · "))}</figcaption>` : ""}</figure>` : ""}${newsFooter(item, lang)}</article></div></section>` +
        (() => {
          const rel = (item.relatedProjects || []).map((id) => pr.find((p) => p.iacaId === id)).filter(Boolean);
          return rel.length ? `<section class="section project-related"><div class="wrap"><h2>${esc(N.related)}</h2>${projects(rel, t, lang, settings)}</div></section>` : "";
        })();
      seo.image = image ? `${u.origin}/_media/news/${item.id}/${image.id}` : "";
      seo.meta = { title: seoClip(item.title, 70) + " | " + N.suffix, description: seoClip(item.summary || excerpt(item.body, 400), 158) };
      seo.path = base + "/media/" + item.id;
      seo.alternates = item.newsKey
        ? allNews.filter((n) => n.newsKey === item.newsKey && n.published !== false && langs.includes(n.lang)).map((n) => [n.lang, u.origin + "/" + n.lang + "/media/" + n.id])
        : [[lang, u.origin + seo.path]];
      seo.crumbs = [home, { name: N.crumb, url: u.origin + base + "/media" }, { name: item.title, url: u.origin + seo.path }];
      seo.project = {
        "@type": item.sector === "analytics" ? "Article" : "NewsArticle",
        headline: seoClip(item.title, 110),
        description: seo.meta.description,
        datePublished: item.createdAt,
        dateModified: item.updatedAt || item.createdAt,
        inLanguage: lang,
        ...(seo.image ? { image: [seo.image] } : {}),
        author: { "@id": u.origin + "/#organization" },
        publisher: { "@id": u.origin + "/#organization" },
      };
    }
  } else if (route === "media") {
    const N = SEO_NEWS[lang] || SEO_NEWS.en;
    title = t.mediaTitle;
    body =
      intro(t.news + " · " + t.analytics, title, t.mediaText) +
      `<section class="section"><div class="wrap">${
        news.length
          ? `<div class="article-list">${news
              .map((x) => {
                const image = x.media?.find((m) => m.type.startsWith("image/")),
                  url = `${base}/media/${encodeURIComponent(x.id)}`,
                  date = seoDate(x.createdAt, lang);
                return `<article class="news-article" id="news-${esc(x.id)}"><header class="news-article-head"><div class="news-meta">${esc(x.sector === "analytics" ? t.analytics : t.news)}${date ? ` · <time datetime="${esc(String(x.createdAt).slice(0, 10))}">${esc(date)}</time>` : ""}</div><h2><a href="${url}">${esc(x.title)}</a></h2></header><div class="news-article-body prose"><p>${esc(excerpt(x.summary || x.body, 320))}</p><p><a class="text-link" href="${url}">${esc(N.readMore)}</a></p></div>${image ? `<figure class="news-article-figure"><a href="${url}"><img src="/_media/news/${esc(x.id)}/${esc(image.id)}" alt="${esc(image.alt || x.title)}" loading="lazy" decoding="async"></a></figure>` : ""}</article>`;
              })
              .join("")}</div>`
          : `<div class="empty"><p>${esc(t.noNews)}</p></div>`
      }</div></section>`;
  } else if (route === "privacy") {
    title = t.privacyTitle;
    body =
      intro(t.privacy, title, "") +
      `<section class="section"><div class="wrap narrow prose">${richText(t.intakeEnabled ? t.privacyText : t.privacyContactModeText)}<h2>${esc((ANALYTICS_PRIVACY[lang] || ANALYTICS_PRIVACY.en)[0])}</h2><p>${esc((ANALYTICS_PRIVACY[lang] || ANALYTICS_PRIVACY.en)[1])}</p><h2>${esc(t.privacyOperatorTitle)}</h2><p>${esc(t.legalText)}</p>${cmsContactPanel(settings, t, "cards")}</div></section>`;
  } else if (route === "admin") {
    title = "IACA Administration";
    body = (await isAdmin(request, env))
      ? cmsAdminPage(t, lang)
      : await cmsLoginPage(request, await cmsCanEnroll(request, env), lang, env);
  } else if (customPages.some((x) => x.slug === route)) {
    const record = customPages.find((x) => x.slug === route);
    title = record.title;
    body =
      intro("IACA", record.title, "") +
      `<section class="section"><article class="wrap narrow prose">${richText(record.body)}${mediaGallery(record, "pages", t)}</article></section>`;
  } else notFound();
  const query = new URLSearchParams();
  for (const key of ["budget", "service", "project", "sector", "region", "initiator", "q"]) {
    const value = u.searchParams.get(key);
    if (value && value.length <= 200 && (key !== "budget" || budgetKeys.includes(value))) query.set(key, value);
  }
  const suffix = (route ? "/" + route : "") + (query.size ? "?" + query.toString() : "");
  const nav =
    settings.navigation
      .filter((n) => n.visible)
      .map(
        (n) =>
          `<a ${route === n.route && route ? 'class="active" aria-current="page"' : ""} href="${base}${n.route ? "/" + n.route : "/#about"}">${esc(t.nav[n.index])}</a>`,
      )
      .join("") +
    customPages
      .filter((p) => p.inMenu)
      .map(
        (p) =>
          `<a href="${base}/${esc(p.slug)}" ${route === p.slug ? 'class="active" aria-current="page"' : ""}>${esc(p.navLabel || p.title)}</a>`,
      )
      .join("");
  const header = `<header class="site-header"><div class="wrap header">${logo.replace("LANG", lang)}<nav class="nav" id="main-navigation" aria-label="${esc(t.navigationLabel)}">${nav}${contactButton(base + "/contacts", t.contact, "nav-contact")}</nav>${languageSwitcher(t, lang, suffix)}${contactButton(base + "/contacts", t.contact, "header-contact")}<button class="menu" id="menu" type="button" aria-label="${esc(t.navigationLabel)}" aria-controls="main-navigation" aria-expanded="false"><span></span><span></span><span></span></button></div></header>`;
  const endsWithEnquiry = ["admin", "privacy", "contacts", "investors", "entrepreneurs"].includes(route) || (route === "projects" && parts[2]);
  const cta = endsWithEnquiry
    ? ""
    : `<section class="cta"><div class="wrap cta-layout"><div><h2>${esc(t.ctaTitle)}</h2><p>${esc(t.ctaText)}</p></div>${contactButton(base + "/contacts", t.contact, "cta-contact")}</div></section>`;
  const footerNav = settings.navigation
    .filter((n) => n.visible && n.route)
    .map((n) => `<li><a href="${base}/${n.route}">${esc(t.nav[n.index])}</a></li>`)
    .join("");
  const footer = `<footer class="site-footer${whatsappQuickLink ? " footer-has-whatsapp" : ""}"><div class="wrap"><div class="footer-grid"><div class="footer-brand">${logo.replace("LANG", lang).replace("logo-text-navy.png", "logo-text-white.png")}<p>${esc(t.footerText)}</p><p class="footer-legal">${esc(t.legalText)}</p></div><nav class="footer-col" aria-label="${esc(t.navigationLabel)}"><ul>${footerNav}<li><a href="${base}/contacts">${esc(t.contactsTitle)}</a></li></ul></nav><div class="footer-col"><h2 class="footer-title">${esc(t.contactsTitle)}</h2>${cmsContactPanel(settings, t)}</div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} IACA</span><p>${esc(t.disclaimer)}</p><div class="footer-links"><a href="${base}/privacy">${esc(t.privacy)}</a><a href="${base}/admin">${esc(t.admin)}</a></div></div></div></footer>`;
  const nonce = authRandom(16);
  const projectDetail = route === "projects" && parts[2];
  if (!seo.meta && status !== 404) {
    const known = ["", "projects", "investors", "entrepreneurs", "services", "media", "contacts", "privacy"];
    if (known.includes(route) && !projectDetail) seo.meta = seoPageMeta(route || "home", lang, { n: pr.length });
    if (route && !projectDetail) seo.crumbs = [home, { name: title, url: u.origin + base + "/" + route }];
  }
  const pageTitle = seo.meta?.title || title,
    pageDescription = seo.meta?.description || t.intro;
  const canonical = u.origin + (seo.path || base + (route ? "/" + route : "") + (projectDetail ? "/" + encodeURIComponent(parts[2]) : ""));
  const alternates = seo.alternates || langs.map((l) => [l, u.origin + "/" + l + (route ? "/" + route : "")]);
  const xDefault = (alternates.find(([l]) => l === "en") || alternates.find(([l]) => l === "ru") || [])[1];
  const ogImage = seo.image || u.origin + "/favicon.png";
  const noindex = route === "admin" || status === 404;
  const seoHead =
    `<link rel="canonical" href="${esc(canonical)}">` +
    (noindex ? "" : alternates.map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${esc(href)}">`).join("") + (xDefault ? `<link rel="alternate" hreflang="x-default" href="${esc(xDefault)}">` : "")) +
    `<link rel="apple-touch-icon" href="/favicon.png"><meta property="og:site_name" content="IACA — Investment Alliance of Central Asia"><meta property="og:title" content="${esc(pageTitle)}"><meta property="og:description" content="${esc(pageDescription)}"><meta property="og:type" content="${projectDetail ? "article" : "website"}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(ogImage)}"><meta property="og:locale" content="${{ ru: "ru_RU", ky: "ky_KG", en: "en_US", zh: "zh_CN", tr: "tr_TR", ar: "ar_AR" }[lang]}"><meta name="twitter:card" content="${seo.image ? "summary_large_image" : "summary"}">` +
    (noindex ? '<meta name="robots" content="noindex,nofollow">' : "") +
    (route === "admin" ? "" : analyticsHead(nonce)) +
    (status === 404 || route === "admin"
      ? ""
      : seoStructuredData({ origin: u.origin, lang, route, canonical, title: pageTitle, description: pageDescription, crumbs: seo.crumbs, project: seo.project, image: seo.image, items: seo.items, settings }).replace("__NONCE_PLACEHOLDER__", nonce));
  const initial = JSON.stringify({
    // Public pages need only the few form messages; the admin panel gets the full dictionary.
    t: route === "admin" ? t : Object.fromEntries(["contactHint", "preferredHint", "tooManyRequests", "sent", "failed"].map((k) => [k, t[k]])),
    lang,
    type,
    suffix,
    adminSetup: route === "admin" && u.searchParams.get("setup") === "1",
  }).replace(/</g, "\\u003c");
  const tokens = {
    NONCE: nonce,
    FONTS: fontLinks(lang),
    LANG: lang,
    DIR: lang === "ar" ? "rtl" : "ltr",
    TITLE: esc(pageTitle),
    DESC: esc(pageDescription),
    SEO:
      seoHead +
      `<style>:root{--navy:${settings.theme.navy};--gold:${settings.theme.gold};--paper:${settings.theme.paper}}</style>`,
    BODY: header + "<main>" + body + "</main>" + cta + footer + whatsappQuickLink,
    INITIAL: initial,
    SCRIPT: route === "admin" ? CLIENT : CLIENT_PUBLIC,
  };
  return new Response(
    TEMPLATE.replace(/__(FONTS|LANG|DIR|TITLE|DESC|SEO|BODY|INITIAL|SCRIPT|NONCE)__/g, (_match, key) => tokens[key]),
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": siteCSP(nonce),
      },
    },
  );
}
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function api(request, env, u) {
  if (u.pathname === "/api/integrations/drive/projects") return driveSyncAPI(request, env);
  if (u.pathname === "/api/integrations/news" || u.pathname === "/api/integrations/news/claim") return newsSyncAPI(request, env, u);
  if (u.pathname === "/api/integrations/media") return integrationsMediaAPI(request, env);
  if (u.pathname === "/api/integrations/static") return integrationsStaticAPI(request, env, u);
  if (request.method !== "GET") {
    if (request.headers.get("origin") !== u.origin) return json({ error: "Forbidden origin" }, 403);
    if (
      !request.headers.get("content-type")?.startsWith("application/json") &&
      !(
        u.pathname === "/api/admin/media" &&
        request.method === "POST" &&
        request.headers.get("content-type")?.startsWith("multipart/form-data;")
      ) &&
      request.method !== "DELETE"
    )
      return json({ error: "Unsupported content type" }, 415);
  }
  if (u.pathname.startsWith("/api/admin/auth/")) return adminAuthAPI(request, env, u);
  if (u.pathname === "/api/enquiries" && request.method === "POST") {
    if (!env.BUCKET || (!env.ADMIN_USER_IDS && !(await cmsOwner(env))) || env.INTAKE_ENABLED !== "true")
      return json({ error: "Intake is not configured" }, 503);
    const raw = new TextDecoder().decode(await mediaLimitedBody(request, 15000));
    let x;
    try {
      x = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!x || typeof x !== "object" || Array.isArray(x)) return json({ error: "Invalid fields" }, 400);
    if (x.website) return json({ ok: true });
    if (
      ["name", "message", "company", "country", "service"].some(
        (k) => x[k] !== undefined && typeof x[k] !== "string",
      ) ||
      x.consent !== true
    )
      return json({ error: "Invalid fields" }, 400);
    const channels = ["email", "phone", "whatsapp", "telegram", "wechat"];
    if (channels.some((k) => x[k] !== undefined && typeof x[k] !== "string"))
      return json({ error: "Invalid contact" }, 400);
    const contacts = Object.fromEntries(channels.map((k) => [k, (x[k] || "").trim()]));
    if (
      !channels.some((k) => contacts[k]) ||
      channels.some((k) => contacts[k].length > (k === "email" ? 254 : ["phone", "whatsapp"].includes(k) ? 40 : 100)) ||
      (contacts.email && !/^\S+@\S+\.\S+$/.test(contacts.email)) ||
      ["phone", "whatsapp"].some(
        (k) =>
          contacts[k] &&
          (!/^[+\d\s().-]+$/.test(contacts[k]) ||
            contacts[k].replace(/\D/g, "").length < 7 ||
            contacts[k].replace(/\D/g, "").length > 20),
      ) ||
      (x.preferredContact && (!channels.includes(x.preferredContact) || !contacts[x.preferredContact]))
    )
      return json({ error: "Invalid contact" }, 400);
    if (
      !x.consent ||
      !String(x.name || "").trim() ||
      String(x.name).length > 160 ||
      !String(x.message || "").trim() ||
      String(x.message).length > 5000
    )
      return json({ error: "Invalid fields" }, 400);
    if (!(await intakeRateAllowed(request, env))) return json({ error: "Please try again later" }, 429);
    let referencedProject = null;
    if (x.projectId) {
      if (typeof x.projectId !== "string" || !/^[\da-f-]{36}$/i.test(x.projectId))
        return json({ error: "Invalid project" }, 400);
      const obj = await env.BUCKET.get("projects/" + x.projectId);
      referencedProject = obj ? await obj.json() : null;
      if (!referencedProject || referencedProject.published === false || referencedProject.lang !== x.lang)
        return json({ error: "Project unavailable" }, 400);
    }
    const id = crypto.randomUUID(),
      record = {
        id,
        type: ["entrepreneur", "investor", "contact"].includes(x.type) ? x.type : "contact",
        lang: langs.includes(x.lang) ? x.lang : "en",
        name: String(x.name).trim(),
        ...contacts,
        preferredContact: x.preferredContact || "",
        service: String(x.service || "")
          .trim()
          .slice(0, 200),
        ...(referencedProject ? { projectId: referencedProject.id, projectTitle: referencedProject.title } : {}),
        company: String(x.company || "").slice(0, 160),
        country: String(x.country || "").slice(0, 160),
        message: String(x.message),
        consentAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + intakeRetentionMs).toISOString(),
        status: "new",
      };
    await env.BUCKET.put("enquiries/" + id, JSON.stringify(record));
    await notificationQueue(env, id);
    return json({ ok: true, id }, 201);
  }
  if (u.pathname.startsWith("/api/admin/")) return cmsAdminAPI(request, env, u);
  return json({ error: "Not found" }, 404);
}
function siteCSP(nonce) {
  return (
    "default-src 'self'; script-src " +
    (nonce ? "'self' 'nonce-" + nonce + "' https://www.googletagmanager.com" : "'none'") +
    "; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://images.unsplash.com https://*.google-analytics.com https://*.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; media-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'"
  );
}
function secureResponse(response, request) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (!headers.has("Content-Security-Policy")) headers.set("Content-Security-Policy", siteCSP());
  if (new URL(request.url).protocol === "https:") headers.set("Strict-Transport-Security", "max-age=31536000");
  if (
    new URL(request.url).pathname.startsWith("/api/") ||
    /^\/(?:ru|ky|en|zh|tr|ar)\/admin(?:\/|$)/.test(new URL(request.url).pathname)
  )
    headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, headers });
}
export default {
  async fetch(request, env, context) {
    let response;
    try {
      const u = new URL(request.url);
      if (u.hostname === "www.iacainvest.com")
        return secureResponse(Response.redirect("https://iacainvest.com" + u.pathname + u.search, 308), request);
      await sweepIntakeData(env);
      if (Object.hasOwn(FAVICONS, u.pathname)) response = faviconResponse(request, u.pathname);
      else if (u.pathname.startsWith("/_media/")) response = await mediaPublic(request, env, u);
      else if (u.pathname.startsWith("/_static/")) response = await staticAsset(request, env, u);
      else if (u.pathname === "/maksat" || u.pathname === "/maksat/admin" || u.pathname.startsWith("/maksat/admin/instagram") || u.pathname === "/api/maksat") response = await maksatRoute(request, env, u, authRandom(16));
      else if (u.pathname.startsWith("/api/")) response = await api(request, env, u);
      else if (u.pathname === "/robots.txt")
        response = new Response(
          "User-agent: *\nDisallow: /*/admin\nDisallow: /api/\nSitemap: " + u.origin + "/sitemap.xml",
          { headers: { "Content-Type": "text/plain" } },
        );
      else if (u.pathname === "/sitemap.xml") response = await cmsSitemap(env, u);
      else if (u.pathname === "/admin") response = Response.redirect(u.origin + "/ru/admin", 302);
      else if (u.pathname === "/") response = Response.redirect(u.origin + "/ru", 302);
      else response = await page(request, env);
      if (context?.waitUntil) context.waitUntil(operationsMaintenance(env));
      else await operationsMaintenance(env);
    } catch (error) {
      response = json(
        {
          error:
            error.message === "body_too_large"
              ? "Payload too large"
              : error.message === "invalid_json"
                ? "Invalid JSON"
                : "Service unavailable",
        },
        error.message === "body_too_large" ? 413 : error.message === "invalid_json" ? 400 : 503,
      );
    }
    return secureResponse(response, request);
  },
};

// Other leaders of the alliance, shown next to the CEO (smaller cards). Data: R2 cms/team.json { members: [{ id, photo, name:{lang}, role:{lang} }] }.
function teamCards(members, lang) {
  const list = (members || []).filter((m) => m && (m.name?.[lang] || m.name?.ru));
  if (!list.length) return "";
  return `<ul class="team-list">${list
    .map((m) => {
      const name = m.name[lang] || m.name.en || m.name.ru,
        role = m.role?.[lang] || m.role?.en || m.role?.ru || "";
      // Without a photo: initials on a navy tile (replaced as soon as a photo is added).
      const initials = (m.name.ru || name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
      const photo = mediaUUID(m.photo)
        ? `<img src="/_media/team/${m.photo}" alt="${esc(name + (role ? " — " + role : ""))}" width="320" height="400" loading="lazy" decoding="async">`
        : `<span class="team-initials" aria-hidden="true">${esc(initials)}</span>`;
      return `<li class="team-member"><span class="team-photo">${photo}</span><span class="team-text"><span class="team-name">${esc(name)}</span><span class="team-role">${esc(role)}</span></span></li>`;
    })
    .join("")}</ul>`;
}
