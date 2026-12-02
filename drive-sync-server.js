// Google Drive project database → site integration.
// The Apps Script in integrations/google-drive posts one project card per processed document.
// Cards are stored as unpublished projects ("Ожидает публикации"); an administrator publishes them.
const driveSyncLimits = { title: 300, summary: 600, body: 20000, initiatorName: 300, locality: 300, location: 1000, documentUrl: 500 };
// Photos from the passport travel with the card (base64), at most 6 images of up to 3 MB each.
const driveSyncMaxImages = 6,
  driveSyncMaxImageBytes = 3 * 1024 * 1024,
  driveSyncMaxBody = 60000 + driveSyncMaxImages * Math.ceil((driveSyncMaxImageBytes * 4) / 3) + 4096;
function driveSyncImages(x) {
  if (x.images === undefined) return { images: null, error: false };
  if (!Array.isArray(x.images) || x.images.length > driveSyncMaxImages) return { images: null, error: true };
  const images = [];
  for (const item of x.images) {
    const name = typeof item?.name === "string" ? item.name.replace(/[^\p{L}\p{N}._ -]/gu, "").trim().slice(0, 120) : "";
    const ext = (name.split(".").pop() || "").toLowerCase();
    if (!name || !["jpg", "jpeg", "png", "webp"].includes(ext) || typeof item.data !== "string") return { images: null, error: true };
    let bytes;
    try {
      bytes = Uint8Array.from(atob(item.data), (c) => c.charCodeAt(0));
    } catch {
      return { images: null, error: true };
    }
    if (!bytes.length || bytes.length > driveSyncMaxImageBytes || !mediaMagic(bytes, ext)) return { images: null, error: true };
    const alt = typeof item.alt === "string" ? item.alt.trim().slice(0, 300) : "";
    images.push({ name, type: mediaTypes[ext], bytes, alt });
  }
  return { images, error: false };
}
function driveSyncAuthorized(request, env) {
  const secret = String(env.DRIVE_SYNC_SECRET || "");
  const header = request.headers.get("authorization") || "";
  if (secret.length < 32 || !header.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}
function driveSyncCard(x) {
  const errors = [];
  const text = (key, required = false) => {
    const value = typeof x[key] === "string" ? x[key].trim() : "";
    if (required && !value) errors.push(key);
    if (value.length > driveSyncLimits[key]) errors.push(key);
    return value;
  };
  if (!/^IACA-\d{3,6}$/.test(String(x.iacaId || ""))) errors.push("iacaId");
  const card = {
    iacaId: String(x.iacaId || ""),
    title: text("title", true),
    summary: text("summary"),
    body: text("body"),
    initiatorName: text("initiatorName"),
    locality: text("locality"),
    location: text("location"),
    financials: Array.isArray(x.financials) ? x.financials : [],
    documentUrl: text("documentUrl"),
    industry: typeof x.industry === "string" ? x.industry : "",
    initiatorType: projectInitiatorTypes.some(([id]) => id === x.initiatorType) ? x.initiatorType : "",
    regionId: projectRegions.some(([id]) => id === x.regionId) ? x.regionId : "",
    amountUSD: Number(x.amountUSD) || 0,
    lang: ["ru", "ky", "en", "zh", "tr", "ar"].includes(x.lang) ? x.lang : "ru",
  };
  if (!Object.hasOwn(projectIndustrySectors, card.industry)) errors.push("industry");
  // An initiator type that the passport does not state stays empty (not shown on the site).
  if (x.initiatorType && !card.initiatorType) errors.push("initiatorType");
  if (x.lang !== undefined && x.lang !== card.lang) errors.push("lang");
  if (card.financials.length > 12 || card.financials.some((r) => !r || typeof r.label !== "string" || typeof r.value !== "string" || !r.label.trim() || !r.value.trim() || r.label.length > 100 || r.value.length > 500)) errors.push("financials");
  card.financials = errors.includes("financials") ? [] : card.financials.map((r) => ({ label: r.label.trim(), value: r.value.trim() }));
  if (!(card.amountUSD >= 0 && card.amountUSD <= 1e12)) errors.push("amountUSD");
  if (card.documentUrl && !/^https:\/\/(drive|docs)\.google\.com\//.test(card.documentUrl)) errors.push("documentUrl");
  return { card, errors };
}
async function driveSyncAPI(request, env) {
  if (!env.BUCKET) return json({ error: "Storage is not configured" }, 503);
  if (!driveSyncAuthorized(request, env)) return json({ error: "Unauthorized" }, 401);
  if (request.method === "GET") {
    const rows = (await list(env, "projects")).filter((p) => p.iacaId);
    return json({ projects: rows.map((p) => ({ iacaId: p.iacaId, lang: p.lang || "ru", id: p.id, published: p.published !== false, reviewStatus: p.reviewStatus || "" })) });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let x;
  try {
    x = JSON.parse(new TextDecoder().decode(await mediaLimitedBody(request, driveSyncMaxBody)));
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const { card, errors } = driveSyncCard(x || {});
  const photos = driveSyncImages(x || {});
  if (photos.error) errors.push("images");
  if (errors.length) return json({ error: "Invalid fields", fields: [...new Set(errors)] }, 400);
  const all = await list(env, "projects");
  const existing = all.find((p) => p.iacaId === card.iacaId && (p.lang || "ru") === card.lang);
  // A translation reuses the photos of the Russian card with the same IACA number.
  const original = card.lang === "ru" ? null : all.find((p) => p.iacaId === card.iacaId && (p.lang || "ru") === "ru");
  const now = new Date().toISOString();
  const record = {
    // A translation follows the publication state of the approved Russian card (drafts stay drafts).
    ...(existing || { id: crypto.randomUUID(), media: original ? original.media || [] : [], createdAt: now, published: !!original && original.published !== false, lang: card.lang, stage: "", financials: [], parameters: [], participation: "", location: "" }),
    iacaId: card.iacaId,
    source: "google-drive",
    title: card.title,
    summary: card.summary,
    body: card.body || card.summary,
    sectorId: projectIndustrySectors[card.industry],
    sector: card.industry,
    industry: card.industry,
    initiatorType: card.initiatorType,
    initiatorName: card.initiatorName,
    regionId: card.regionId,
    region: card.location || card.locality,
    location: card.location,
    financials: card.financials,
    locality: card.locality,
    amountUSD: card.amountUSD,
    sourceDocumentUrl: card.documentUrl,
    revision: crypto.randomUUID(),
    updatedAt: now,
  };
  if (photos.images) {
    // The passport photos replace the card's media (same storage as photos uploaded in the admin panel).
    record.media = [];
    for (const img of photos.images) {
      const asset = { id: crypto.randomUUID(), name: img.name, type: img.type, size: img.bytes.length, createdAt: now };
      await env.BUCKET.put("uploads-data/" + asset.id, img.bytes, { httpMetadata: { contentType: img.type } });
      await env.BUCKET.put("uploads-meta/" + asset.id + ".json", JSON.stringify(asset));
      record.media.push({ id: asset.id, name: asset.name, type: asset.type, size: asset.size, alt: img.alt || record.title });
    }
  }
  // Never publish automatically: new cards wait for an administrator; updates keep the current state.
  if (!existing) record.reviewStatus = "pending";
  if (original) {
    record.published = original.published !== false;
    record.reviewStatus = record.published ? "approved" : "pending";
  }
  await env.BUCKET.put("projects/" + record.id, JSON.stringify(record));
  return json({ ok: true, id: record.id, created: !existing, published: record.published !== false }, existing ? 200 : 201);
}
