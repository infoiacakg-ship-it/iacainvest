// Automatic news publishing (daily news pipeline).
// POST /api/integrations/news        — publish one news item in every site language at once (header x-news-key).
// GET  /api/integrations/news        — recent items (for duplicate checks).
// POST /api/integrations/news/claim  — set the news key: needs the Drive-sync Bearer secret; stores only a SHA-256 hash in R2.
const newsLangs = ["ru", "ky", "en", "zh", "tr", "ar"];
const newsKeyObject = "integrations/news-key.sha256";
const newsMaxImages = 4,
  newsMaxImageBytes = 1.5 * 1024 * 1024,
  newsMaxBody = 9 * 1024 * 1024;
async function newsSha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function newsAuthorized(request, env) {
  const given = request.headers.get("x-news-key") || "";
  if (given.length < 32) return false;
  const stored = await env.BUCKET.get(newsKeyObject);
  if (!stored) return false;
  const expected = (await stored.text()).trim();
  const actual = await newsSha256(given);
  let diff = expected.length === actual.length ? 0 : 1;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
const newsText = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function newsValidate(x) {
  const errors = [];
  const newsKey = typeof x.newsKey === "string" && /^[a-z0-9][a-z0-9-]{5,90}$/.test(x.newsKey) ? x.newsKey : (errors.push("newsKey"), "");
  // One or more sources: [{ name, url }] with a direct link to the original article.
  const rawSources = Array.isArray(x.sources) ? x.sources : x.sourceUrl ? [{ name: x.sourceName, url: x.sourceUrl }] : [];
  const sources = rawSources
    .slice(0, 5)
    .map((s) => ({ name: newsText(s?.name, 160), url: typeof s?.url === "string" && /^https:\/\/[^\s"<>]{4,500}$/.test(s.url) ? s.url : "" }))
    .filter((s) => s.name && s.url);
  if (!sources.length || sources.length !== rawSources.slice(0, 5).length) errors.push("sources");
  const sourceUrl = sources[0]?.url || "",
    sourceName = sources[0]?.name || "";
  const sector = x.sector === "analytics" ? "analytics" : "news";
  const related = Array.isArray(x.relatedProjects) ? x.relatedProjects.filter((id) => /^IACA-\d{3,6}$/.test(id)).slice(0, 6) : [];
  const items = {};
  for (const lang of newsLangs) {
    const it = x.items?.[lang] || {};
    const title = newsText(it.title, 200),
      body = newsText(it.body, 15000),
      summary = newsText(it.summary, 400),
      imageAlt = newsText(it.imageAlt, 200),
      imageCaption = newsText(it.imageCaption, 300);
    if (!title || body.length < 200) errors.push("items." + lang);
    items[lang] = { title, body, summary, imageAlt, imageCaption };
  }
  const images = [];
  if (x.images !== undefined) {
    if (!Array.isArray(x.images) || x.images.length > newsMaxImages) errors.push("images");
    else
      for (const img of x.images) {
        const ext = String(img?.ext || "").toLowerCase();
        let bytes = null;
        try {
          bytes = Uint8Array.from(atob(String(img?.data || "")), (c) => c.charCodeAt(0));
        } catch {}
        const credit = newsText(img?.credit, 300),
          license = newsText(img?.license, 120),
          pageUrl = typeof img?.pageUrl === "string" && /^https:\/\/[^\s"<>]{4,500}$/.test(img.pageUrl) ? img.pageUrl : "";
        if (!["jpg", "jpeg", "webp", "png"].includes(ext) || !bytes?.length || bytes.length > newsMaxImageBytes || !mediaMagic(bytes, ext) || !credit || !license || !pageUrl) {
          errors.push("images");
          break;
        }
        images.push({ ext, bytes, credit, license, pageUrl, illustrative: img.illustrative !== false });
      }
  }
  return { errors, data: { newsKey, sources, sourceUrl, sourceName, sector, related, items, images } };
}
async function newsSyncAPI(request, env, u) {
  if (!env.BUCKET) return json({ error: "Storage is not configured" }, 503);
  if (u.pathname === "/api/integrations/news/claim") {
    if (request.method !== "POST" || !driveSyncAuthorized(request, env)) return json({ error: "Unauthorized" }, 401);
    const key = request.headers.get("x-news-key") || "";
    if (key.length < 32) return json({ error: "x-news-key must be at least 32 characters" }, 400);
    await env.BUCKET.put(newsKeyObject, await newsSha256(key));
    return json({ ok: true });
  }
  if (!(await newsAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  const all = await list(env, "news");
  if (request.method === "GET")
    return json({
      news: all
        .filter((n) => n.lang === "ru")
        .slice(0, 150)
        .map((n) => ({ newsKey: n.newsKey || "", sources: (n.sources || (n.sourceUrl ? [{ name: n.sourceName, url: n.sourceUrl }] : [])).map((s) => s.url), title: n.title, createdAt: n.createdAt, photos: (n.media || []).map((m) => m.pageUrl).filter(Boolean) })),
    });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let x;
  try {
    x = JSON.parse(new TextDecoder().decode(await mediaLimitedBody(request, newsMaxBody)));
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const { errors, data } = newsValidate(x || {});
  if (errors.length) return json({ error: "Invalid fields", fields: [...new Set(errors)] }, 400);
  // Never publish the same story twice: same key or same source article.
  if (all.some((n) => n.newsKey === data.newsKey || (n.sources || [{ url: n.sourceUrl }]).some((src) => src.url && data.sources.some((d) => d.url === src.url)))) return json({ error: "Duplicate", newsKey: data.newsKey }, 409);
  const now = new Date().toISOString();
  const assets = [];
  for (const [i, img] of data.images.entries()) {
    const type = mediaTypes[img.ext];
    const asset = { id: crypto.randomUUID(), name: `${data.newsKey}-${i + 1}.${img.ext}`, type, size: img.bytes.length, createdAt: now };
    await env.BUCKET.put("uploads-data/" + asset.id, img.bytes, { httpMetadata: { contentType: type } });
    await env.BUCKET.put("uploads-meta/" + asset.id + ".json", JSON.stringify(asset));
    assets.push({ asset, img });
  }
  const ids = {};
  for (const lang of newsLangs) {
    const it = data.items[lang];
    const id = crypto.randomUUID();
    ids[lang] = id;
    const record = {
      id,
      lang,
      title: it.title,
      summary: it.summary,
      body: it.body,
      sector: data.sector,
      published: true,
      source: "news-pipeline",
      newsKey: data.newsKey,
      sourceUrl: data.sourceUrl,
      sourceName: data.sourceName,
      sources: data.sources,
      relatedProjects: data.related,
      media: assets.map(({ asset, img }, i) => ({
        id: asset.id,
        name: asset.name,
        type: asset.type,
        size: asset.size,
        alt: (i === 0 && it.imageAlt) || it.title,
        credit: img.credit,
        license: img.license,
        pageUrl: img.pageUrl,
        illustrative: img.illustrative,
        caption: i === 0 ? it.imageCaption : "",
      })),
      revision: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    await env.BUCKET.put("news/" + id, JSON.stringify(record));
  }
  return json({ ok: true, newsKey: data.newsKey, ids }, 201);
}
// POST /api/integrations/media — store one image (raw body, image/jpeg|png|webp, ≤3 MB) with the Drive-sync secret; returns the asset id.
async function integrationsMediaAPI(request, env) {
  if (!env.BUCKET) return json({ error: "Storage is not configured" }, 503);
  if (request.method !== "POST" || !driveSyncAuthorized(request, env)) return json({ error: "Unauthorized" }, 401);
  const type = (request.headers.get("content-type") || "").split(";")[0].trim();
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[type];
  if (!ext) return json({ error: "Unsupported type" }, 415);
  const bytes = await mediaLimitedBody(request, 3 * 1024 * 1024);
  if (!bytes.length || !mediaMagic(bytes, ext)) return json({ error: "Invalid image" }, 400);
  const name = (new URL(request.url).searchParams.get("name") || "image").replace(/[^\w.-]/g, "").slice(0, 80) + "." + ext;
  const asset = { id: crypto.randomUUID(), name, type, size: bytes.length, createdAt: new Date().toISOString() };
  await env.BUCKET.put("uploads-data/" + asset.id, bytes, { httpMetadata: { contentType: type } });
  await env.BUCKET.put("uploads-meta/" + asset.id + ".json", JSON.stringify(asset));
  return json({ ok: true, id: asset.id }, 201);
}
