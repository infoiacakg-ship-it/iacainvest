// Google Drive project database → site integration.
// The Apps Script in integrations/google-drive posts one project card per processed document.
// Cards are stored as unpublished projects ("Ожидает публикации"); an administrator publishes them.
const driveSyncLimits = { title: 300, summary: 600, body: 20000, initiatorName: 300, locality: 300, documentUrl: 500 };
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
  if (!/^IACA-\d{4,6}$/.test(String(x.iacaId || ""))) errors.push("iacaId");
  const card = {
    iacaId: String(x.iacaId || ""),
    title: text("title", true),
    summary: text("summary"),
    body: text("body"),
    initiatorName: text("initiatorName"),
    locality: text("locality"),
    documentUrl: text("documentUrl"),
    industry: typeof x.industry === "string" ? x.industry : "",
    initiatorType: projectInitiatorTypes.some(([id]) => id === x.initiatorType) ? x.initiatorType : "",
    regionId: projectRegions.some(([id]) => id === x.regionId) ? x.regionId : "",
    amountUSD: Number(x.amountUSD) || 0,
  };
  if (!Object.hasOwn(projectIndustrySectors, card.industry)) errors.push("industry");
  if (!card.initiatorType) errors.push("initiatorType");
  if (!(card.amountUSD >= 0 && card.amountUSD <= 1e12)) errors.push("amountUSD");
  if (card.documentUrl && !/^https:\/\/(drive|docs)\.google\.com\//.test(card.documentUrl)) errors.push("documentUrl");
  return { card, errors };
}
async function driveSyncAPI(request, env) {
  if (!env.BUCKET) return json({ error: "Storage is not configured" }, 503);
  if (!driveSyncAuthorized(request, env)) return json({ error: "Unauthorized" }, 401);
  if (request.method === "GET") {
    const rows = (await list(env, "projects")).filter((p) => p.iacaId);
    return json({ projects: rows.map((p) => ({ iacaId: p.iacaId, id: p.id, published: p.published !== false, reviewStatus: p.reviewStatus || "" })) });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let x;
  try {
    x = JSON.parse(new TextDecoder().decode(await mediaLimitedBody(request, 60000)));
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const { card, errors } = driveSyncCard(x || {});
  if (errors.length) return json({ error: "Invalid fields", fields: [...new Set(errors)] }, 400);
  const existing = (await list(env, "projects")).find((p) => p.iacaId === card.iacaId);
  const now = new Date().toISOString();
  const record = {
    ...(existing || { id: crypto.randomUUID(), media: [], createdAt: now, published: false, lang: "ru", stage: "", financials: [], parameters: [], participation: "", location: "" }),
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
    region: card.locality,
    locality: card.locality,
    amountUSD: card.amountUSD,
    sourceDocumentUrl: card.documentUrl,
    revision: crypto.randomUUID(),
    updatedAt: now,
  };
  // Never publish automatically: new cards wait for an administrator; updates keep the current state.
  if (!existing) record.reviewStatus = "pending";
  await env.BUCKET.put("projects/" + record.id, JSON.stringify(record));
  return json({ ok: true, id: record.id, created: !existing, published: record.published !== false }, existing ? 200 : 201);
}
