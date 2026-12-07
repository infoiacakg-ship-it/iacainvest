// «МАКСАТ» — virtual series page at /maksat (Kyrgyz only). Isolated from the main site:
// own route, own inline styles/script, own data in R2 cms/maksat.json. Switch off with data.enabled=false (admin).
// Followers come from the official Instagram Graph API when env.IG_ACCESS_TOKEN and env.IG_USER_ID are set
// (refreshed at most every 5 minutes); otherwise the admin enters them by hand. No invented numbers: empty = "—".
const MAKSAT_MEDIA = "/_static/maksat/v1";
const MAKSAT_IG = "https://www.instagram.com/iaca_media/";
const MAKSAT_GOALS = [100000, 500000, 1000000, 10000000, 100000000, 1000000000];
const MAKSAT_ECON = [
  ["invested", "Инвестицияланган каражат", "$"],
  ["companies", "Максаттын ишканалары", ""],
  ["income", "Кирешелер", "$"],
  ["expenses", "Чыгашалар", "$"],
  ["jobs", "Түзүлгөн жумуш орундары", ""],
  ["taxes", "Төлөнгөн виртуалдык салыктар", "$"],
  ["projects", "Ишке ашкан долбоорлор", ""],
];
const MAKSAT_DEFAULT = {
  enabled: true,
  followers: null,
  followersAt: null,
  followersSource: "",
  views: null,
  economy: {},
  episodes: [{ season: 1, number: 1, title: "Мекенге кайтып келдим", url: MAKSAT_IG, cover: MAKSAT_MEDIA + "/ep1.jpg" }],
};

async function maksatData(env) {
  const r = await cmsRead(env, "maksat", MAKSAT_DEFAULT);
  return { ...MAKSAT_DEFAULT, ...(r.data || {}), economy: { ...((r.data || {}).economy || {}) } };
}
async function maksatSave(env, data) {
  await env.BUCKET.put("cms/maksat.json", JSON.stringify({ revision: crypto.randomUUID(), updatedAt: new Date().toISOString(), data }));
}
// Official Instagram Graph API (Business/Creator account). Keeps the last good value on any error.
// Instagram token: env.IG_ACCESS_TOKEN (manual) or one obtained via the "Подключить Instagram" button in /maksat/admin
// (Instagram Login OAuth; needs secrets IG_APP_ID + IG_APP_SECRET). The obtained token lives in private R2 key, never public.
const MAKSAT_IG_KEY = "private/maksat-instagram.json";
async function maksatIgToken(env) {
  if (env.IG_ACCESS_TOKEN) return env.IG_ACCESS_TOKEN;
  const obj = await env.BUCKET.get(MAKSAT_IG_KEY).catch(() => null);
  if (!obj) return "";
  let t = await obj.json().catch(() => null);
  if (!t?.token) return "";
  // long-lived tokens live 60 days; refresh once they are older than 20 days
  if (Date.now() - Date.parse(t.savedAt || 0) > 20 * 864e5) {
    try {
      const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(t.token)}`);
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.access_token) { t = { ...t, token: j.access_token, savedAt: new Date().toISOString() }; await env.BUCKET.put(MAKSAT_IG_KEY, JSON.stringify(t)); }
    } catch {}
  }
  return t.token;
}
function maksatIgRedirect(u) { return u.origin + "/maksat/admin/instagram/callback"; }
async function maksatIgCallback(request, env, u, d) {
  const back = (m) => Response.redirect(u.origin + "/maksat/admin?ig=" + encodeURIComponent(m), 302);
  const cookieState = (request.headers.get("cookie") || "").match(/(?:^|;\s*)maksat_ig_state=([a-f0-9]+)/)?.[1];
  if (!u.searchParams.get("code") || !cookieState || cookieState !== u.searchParams.get("state")) return back("Instagram: вход отменён или ссылка устарела. Попробуйте ещё раз.");
  try {
    const body = new URLSearchParams({ client_id: env.IG_APP_ID, client_secret: env.IG_APP_SECRET, grant_type: "authorization_code", redirect_uri: maksatIgRedirect(u), code: u.searchParams.get("code") });
    const r1 = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body });
    const j1 = await r1.json().catch(() => ({}));
    if (!r1.ok || !j1.access_token) return back("Instagram: " + String(j1.error_message || j1.error?.message || r1.status).slice(0, 160));
    const r2 = await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(env.IG_APP_SECRET)}&access_token=${encodeURIComponent(j1.access_token)}`);
    const j2 = await r2.json().catch(() => ({}));
    const token = j2.access_token || j1.access_token;
    await env.BUCKET.put(MAKSAT_IG_KEY, JSON.stringify({ token, savedAt: new Date().toISOString() }));
    await maksatSave(env, { ...d, followersAt: null, igError: "" });
    return back("Instagram подключён.");
  } catch (e) {
    return back("Instagram: ошибка соединения, попробуйте ещё раз.");
  }
}

async function maksatRefresh(env, data) {
  if (!env.IG_ACCESS_TOKEN && !env.IG_APP_ID) return data;
  if (data.followersSource === "instagram" && data.followersAt && Date.now() - Date.parse(data.followersAt) < 5 * 60 * 1000) return data;
  try {
    // With IG_USER_ID: Instagram API via Facebook Login (graph.facebook.com). Without: Instagram API with Instagram Login (graph.instagram.com/me).
    const raw = await maksatIgToken(env);
    if (!raw) return data;
    const token = encodeURIComponent(raw);
    const u = env.IG_USER_ID
      ? `https://graph.facebook.com/v21.0/${encodeURIComponent(env.IG_USER_ID)}?fields=followers_count&access_token=${token}`
      : `https://graph.instagram.com/v21.0/me?fields=followers_count,username&access_token=${token}`;
    const res = await fetch(u);
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !Number.isFinite(j.followers_count)) {
      if (data.igError !== (j.error?.message || res.status)) await maksatSave(env, { ...data, igError: String(j.error?.message || res.status).slice(0, 200), igErrorAt: new Date().toISOString() });
      return data;
    }
    const next = { ...data, followers: j.followers_count, followersAt: new Date().toISOString(), followersSource: "instagram", igError: "", igUsername: j.username || data.igUsername || "" };
    await maksatSave(env, next);
    return next;
  } catch {
    return data;
  }
}
function maksatStats(d) {
  const n = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null);
  const followers = n(d.followers);
  const capital = followers === null ? null : followers * 100;
  const e = Object.fromEntries(MAKSAT_ECON.map(([k]) => [k, n(d.economy?.[k])]));
  const goal = capital === null ? MAKSAT_GOALS[0] : MAKSAT_GOALS.find((g) => g > capital) || MAKSAT_GOALS.at(-1);
  const prev = MAKSAT_GOALS[MAKSAT_GOALS.indexOf(goal) - 1] || 0;
  return {
    followers,
    capital,
    views: n(d.views),
    episodes: (d.episodes || []).length,
    goal,
    progress: capital === null ? 0 : Math.min(100, Math.round(((capital - prev) / (goal - prev)) * 1000) / 10),
    cash: capital !== null && e.invested !== null ? capital - e.invested : null,
    profit: e.income !== null && e.expenses !== null ? e.income - e.expenses : null,
    economy: e,
    updatedAt: d.followersAt || null,
    source: d.followersSource || "",
  };
}
const maksatNum = (v, cur) => (v === null || v === undefined ? "—" : (cur ? "$" : "") + Number(v).toLocaleString("ru-RU").replace(/,/g, " "));
const maksatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("ru-RU", { timeZone: "Asia/Bishkek", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
};

function maksatPage(d, s, nonce, origin) {
  const utm = (url, c) => url + (url.includes("?") ? "&" : "?") + "utm_source=maksat&utm_medium=referral&utm_campaign=" + c;
  const title = "МАКСАТ — Кыргызстандын өнүгүүсү тууралуу виртуалдык сериал | IACA",
    desc = "«МАКСАТ» — ишкердик, инвестиция жана Кыргызстандын келечеги тууралуу виртуалдык сериал. Ар бир катталуучу = +$100 виртуалдык капитал.";
  const econ = [
    ["Жалпы виртуалдык капитал", maksatNum(s.capital, true)],
    ["Бош акча каражаты", maksatNum(s.cash, true)],
    ...MAKSAT_ECON.map(([k, l, c]) => [l, maksatNum(s.economy[k], !!c)]),
    ["Таза пайда", maksatNum(s.profit, true)],
  ];
  const ladder = MAKSAT_GOALS.map((g) => {
    const label = g >= 1e9 ? "$1 млрд" : g >= 1e6 ? "$" + g / 1e6 + " млн" : maksatNum(g, true);
    const cls = s.capital !== null && s.capital >= g ? "done" : g === s.goal ? "now" : "";
    return `<div class="${cls}">${label}${cls === "done" ? " ✓" : ""}</div>`;
  }).join("");
  const eps = (d.episodes || [])
    .map((ep) => `<a class="ep" href="${esc(ep.url || MAKSAT_IG)}" target="_blank" rel="noopener" data-track="episode"><div class="cover" style="background-image:url('${esc(ep.cover || MAKSAT_MEDIA + "/ep1.jpg")}')"></div><p><small>${esc(ep.season)}-СЕЗОН · ${esc(ep.number)}-СЕРИЯ</small>${esc(ep.title)}</p></a>`)
    .join("");
  const views = s.views === null ? "" : `<div class="stat"><b data-k="views">${maksatNum(s.views)}</b><span>Көрүүлөр</span></div>`;
  return `<!doctype html><html lang="ky"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${origin}/maksat">
<meta property="og:type" content="website"><meta property="og:site_name" content="IACA MEDIA"><meta property="og:title" content="МАКСАТ — Кыргызстанды өнүктүрөбүз"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${origin}/maksat"><meta property="og:image" content="${origin}${MAKSAT_MEDIA}/og.jpg"><meta property="og:image:width" content="1080"><meta property="og:image:height" content="1080"><meta property="og:locale" content="ky_KG"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#04101b">
<link rel="icon" href="/favicon.png"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Inter:wght@400;500;600;700;800&display=swap">
<link rel="preload" as="image" href="${MAKSAT_MEDIA}/hero.jpg">${analyticsHead(nonce)}
<style>
:root{--navy:#071b2b;--ink:#04101b;--gold:#f5ad1f;--gold2:#e0920c;--mut:#9fb0bd;--line:rgba(245,173,31,.22)}
*{box-sizing:border-box}body{margin:0;background:var(--ink);color:#fff;font:400 16px/1.6 Inter,system-ui,sans-serif}a{color:inherit}
.hero{position:relative;min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;text-align:center;padding:calc(min(96vw,78vh) - 120px) 20px 64px;overflow:hidden;isolation:isolate}
.hero::before,.hero::after{content:"";position:absolute;left:0;right:0;top:0;height:min(96vw,78vh)}
.hero::before{background:url(${MAKSAT_MEDIA}/hero.jpg) 50% 0/cover;z-index:-2;animation:drift 30s ease-in-out infinite alternate}
.hero::after{background:linear-gradient(180deg,rgba(4,16,27,.1) 0%,rgba(4,16,27,0) 45%,rgba(4,16,27,.8) 80%,var(--ink) 100%);z-index:-1}
@keyframes drift{from{transform:scale(1)}to{transform:scale(1.06)}}
@media (prefers-reduced-motion:reduce){.hero::before{animation:none}}
.top{position:absolute;top:18px;left:20px;right:20px;display:flex;justify-content:space-between;align-items:center;font:600 .75rem Manrope,Inter;letter-spacing:.2em;color:#dfe6ec;text-shadow:0 1px 6px #000}
.top span{display:flex;align-items:center;gap:8px}.top a{text-decoration:none;color:var(--gold)}
.logo{margin:0;font:800 clamp(3.4rem,13vw,7rem)/1 Manrope,Inter;letter-spacing:.04em;color:#fff;text-shadow:0 6px 30px rgba(0,0,0,.5)}
.logo::after{content:"";display:block;width:110px;height:4px;background:var(--gold);margin:16px auto 0;border-radius:2px}
.slogan{margin:14px 0 36px;font:800 clamp(1rem,2.6vw,1.3rem) Manrope,Inter;color:var(--gold);letter-spacing:.06em;text-transform:uppercase}
.cap-label{font:700 .7rem Manrope,Inter;letter-spacing:.24em;color:var(--gold);text-transform:uppercase}
.cap{font:800 clamp(2.8rem,11vw,6rem)/1.05 Manrope,Inter;font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:6px 0 4px}
.rule{color:var(--mut);font-size:.95rem}.rule b{color:var(--gold)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));grid-auto-flow:column;gap:10px;width:min(720px,100%);margin:28px 0 22px}
.stat{border:1px solid var(--line);border-radius:14px;padding:14px 10px;background:rgba(7,27,43,.6)}
.stat b{display:block;font:700 1.35rem Manrope,Inter;font-variant-numeric:tabular-nums}.stat span{font-size:.72rem;color:var(--mut)}
.goal{width:min(720px,100%);text-align:left}.goal-head{display:flex;justify-content:space-between;font:600 .8rem Manrope,Inter;color:var(--mut);margin-bottom:8px}
.bar{height:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--gold2),#f7cf74);border-radius:99px;transition:width 1.2s ease}
.call{margin:30px 0 0;max-width:560px;font:700 1.15rem/1.45 Manrope,Inter;color:var(--gold);text-shadow:0 2px 12px rgba(0,0,0,.6)}
.cta{margin-top:30px;display:inline-flex;align-items:center;gap:12px;padding:16px 34px;border-radius:999px;background:linear-gradient(135deg,#f7cf74,var(--gold2));color:var(--ink);font:800 1.05rem/1.35 Manrope,Inter;text-decoration:none;max-width:560px;text-align:left;box-shadow:0 12px 40px rgba(245,173,31,.35)}
.upd{margin-top:12px;font-size:.75rem;color:var(--mut)}
section{width:min(1080px,100%);margin:0 auto;padding:64px 20px}
h2{font:800 clamp(1.6rem,4vw,2.4rem) Manrope,Inter;margin:0 0 6px}.sub{color:var(--mut);margin:0 0 28px}
.eco{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.eco div{border:1px solid var(--line);border-radius:14px;padding:18px;background:rgba(7,27,43,.6)}
.eco b{display:block;font:700 1.25rem Manrope,Inter;font-variant-numeric:tabular-nums}.eco span{font-size:.8rem;color:var(--mut)}
.ladder{display:flex;gap:8px;flex-wrap:wrap}.ladder div{flex:1 1 140px;border:1px solid var(--line);border-radius:12px;padding:14px;font:700 1rem Manrope,Inter;color:var(--mut)}
.ladder .done{color:var(--ink);background:var(--gold)}.ladder .now{color:#fff;border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset}
.eps{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.ep{border-radius:16px;overflow:hidden;background:var(--navy);border:1px solid var(--line);text-decoration:none}
.ep .cover{aspect-ratio:9/16;background:center/cover;position:relative}.ep .cover::after{content:"▶";position:absolute;inset:0;display:grid;place-items:center;font-size:2rem;color:#fff;background:rgba(4,16,27,.25)}
.ep p{margin:0;padding:12px 14px;font:600 .95rem Manrope,Inter}.ep small{display:block;color:var(--gold);font-size:.72rem;letter-spacing:.1em}
.vote{border:1px dashed var(--line);border-radius:16px;padding:22px;color:var(--mut);text-align:center;margin-top:18px}
footer{border-top:1px solid var(--line);padding:40px 20px 56px;text-align:center;color:var(--mut)}footer img{width:56px;height:56px}
footer .p{font:700 1rem Manrope,Inter;color:#fff;margin:10px 0}footer .links a{color:var(--gold);margin:0 10px;font-weight:600;display:inline-block}
.disc{margin:22px auto 0;max-width:620px;padding:14px 18px;border:1px solid var(--line);border-radius:12px;font-size:.85rem}
@media(max-width:720px){.stat b{font-size:1.1rem}.stat span{font-size:.65rem}.eco{grid-template-columns:repeat(2,1fr)}.eps{grid-template-columns:repeat(2,1fr)}.cta{width:100%;justify-content:center}}
@media(min-width:900px){.hero{min-height:min(100vh,860px);align-items:flex-start;text-align:left;justify-content:center;padding:110px max(40px,calc((100vw - 1160px)/2)) 64px}
.hero::before{left:auto;width:58%;height:100%}.hero::after{height:100%;background:linear-gradient(90deg,var(--ink) 0%,var(--ink) 40%,rgba(4,16,27,.6) 52%,rgba(4,16,27,0) 70%),linear-gradient(180deg,rgba(4,16,27,0) 70%,var(--ink) 100%)}
.hero>*{max-width:560px;width:100%}.logo::after{margin:16px 0 0}.stats,.goal{width:560px}.top{max-width:none!important;width:auto!important;left:max(40px,calc((100vw - 1160px)/2));right:max(40px,calc((100vw - 1160px)/2));top:40px}.cta{width:auto!important}}
</style></head><body>
<header class="hero">
<div class="top"><span><img src="/logo-emblem.png" width="28" height="28" alt="">IACA MEDIA</span><a href="${utm("/ky", "top")}">iacainvest.com →</a></div>
<h1 class="logo">МАКСАТ</h1>
<div class="slogan">Кыргызстандын өнүгүүсү — биздин максат</div>
<div class="cap-label">Виртуалдык капитал</div>
<div class="cap" data-k="capital" data-v="${s.capital ?? ""}">${maksatNum(s.capital, true)}</div>
<div class="rule">Ар бир катталуучу = <b>+$100</b> виртуалдык капитал</div>
<div class="stats"><div class="stat"><b data-k="followers">${maksatNum(s.followers)}</b><span>Катталуучулар</span></div><div class="stat"><b>${s.episodes}</b><span>Чыккан сериялар</span></div>${views}</div>
<div class="goal"><div class="goal-head"><span>Кийинки максат: <b data-k="goal">${maksatNum(s.goal, true)}</b></span><span data-k="progress">${String(s.progress).replace(".", ",")}%</span></div><div class="bar"><i style="width:${s.progress}%"></i></div></div>
<p class="call">Максатты колдоо үчүн каналга катталып, досторуң менен бөлүш.</p>
<div class="upd" data-k="updated">${s.updatedAt ? "Акыркы жаңылоо: " + maksatTime(s.updatedAt) + (s.source === "instagram" ? " · Instagram" : "") : "Маалымат жакында жаңыланат"}</div>
</header>
<section><h2>Максаттын экономикасы</h2><p class="sub">Сериалдын сюжетине ылайык виртуалдык көрсөткүчтөр</p><div class="eco">${econ.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("")}</div></section>
<section><h2>Финансылык максаттар</h2><p class="sub">Ар бир жетишкендик кийинки максатты ачат</p><div class="ladder">${ladder}</div></section>
<section><h2>Сериялар</h2><p class="sub">Бардык чыккан сериялар</p><div class="eps">${eps}</div><div class="vote">Жакында: Максаттын бизнесинин багытын өзүңөр тандай турган добуш берүү</div></section>
<footer><img src="/logo-emblem.png" alt="IACA"><div class="p">Долбоордун өнөктөшү — IACA</div>
<div class="links"><a href="${utm("/ky", "footer")}" data-track="iaca">iacainvest.com</a><a href="${utm("/ky/projects", "footer")}" data-track="projects">Чыныгы инвестициялык долбоорлор</a></div>
<div class="disc">Бул виртуалдык долбоор. Көрсөтүлгөн капитал чыныгы акча каражаты эмес. IACAнын чыныгы инвестициялык ишмердүүлүгү сериалдын виртуалдык экономикасынан бөлөк.</div></footer>
<script nonce="${nonce}">
(()=>{const fmt=(v,c)=>v==null?"—":(c?"$":"")+Math.round(v).toLocaleString("ru-RU").replace(/,/g," ");
const el=k=>document.querySelector('[data-k="'+k+'"]');
function tween(node,to,cur){const from=Number(node.dataset.v)||0;if(to==null||from===to){node.textContent=fmt(to,cur);node.dataset.v=to??"";return}const t0=performance.now();const step=t=>{const p=Math.min(1,(t-t0)/1200),e=1-Math.pow(1-p,3);node.textContent=fmt(from+(to-from)*e,cur);if(p<1)requestAnimationFrame(step);else node.dataset.v=to};requestAnimationFrame(step)}
async function load(){try{const r=await fetch("/api/maksat",{cache:"no-store"});if(!r.ok)return;const s=await r.json();
tween(el("capital"),s.capital,true);el("followers").textContent=fmt(s.followers);if(el("views")&&s.views!=null)el("views").textContent=fmt(s.views);
el("goal").textContent=fmt(s.goal,true);el("progress").textContent=String(s.progress).replace(".",",")+"%";document.querySelector(".bar i").style.width=s.progress+"%";
if(s.updatedAt)el("updated").textContent="Акыркы жаңылоо: "+new Date(s.updatedAt).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+(s.source==="instagram"?" · Instagram":"")}catch{}}
setInterval(load,5*60*1000);
document.addEventListener("click",e=>{const a=e.target.closest("[data-track]");if(a&&window.gtag)gtag("event","maksat_click",{target:a.dataset.track})});
})();
</script></body></html>`;
}

function maksatAdmin(d, s, msg) {
  const f = (name, label, value) => `<label>${label}<input name="${name}" inputmode="numeric" value="${value ?? ""}"></label>`;
  const eps = [...(d.episodes || []), {}, {}].map((ep, i) => `<fieldset><legend>Серия ${i + 1}</legend><label>Сезон<input name="ep_season_${i}" value="${esc(ep.season ?? "")}"></label><label>Серия №<input name="ep_number_${i}" value="${esc(ep.number ?? "")}"></label><label>Аталышы<input name="ep_title_${i}" value="${esc(ep.title ?? "")}"></label><label>Ссылка на видео<input name="ep_url_${i}" value="${esc(ep.url ?? "")}"></label><label>Обложка (ссылка)<input name="ep_cover_${i}" value="${esc(ep.cover ?? "")}"></label></fieldset>`).join("");
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>МАКСАТ — управление</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#15212b}label{display:block;margin:8px 0}input{display:block;width:100%;padding:8px;font:inherit;border:1px solid #c9cec9;border-radius:8px}fieldset{border:1px solid #e2e4e0;border-radius:10px;margin:12px 0}button{padding:12px 22px;border:0;border-radius:10px;background:#071b2b;color:#fff;font:600 15px system-ui;margin-top:12px}.msg{padding:10px;background:#e8f5ec;border-radius:8px}.note{color:#4e5b65;font-size:13px}</style></head><body>
<h1>МАКСАТ — управление страницей</h1>${msg ? `<p class="msg">${esc(msg)}</p>` : ""}
<p class="note">Страница: <a href="/maksat" target="_blank">iacainvest.com/maksat</a>. Капитал считается сам: подписчики × $100. Пустое поле = «—» на сайте. ${s.source === "instagram" ? "Подписчики обновляются из Instagram автоматически" + (d.igUsername ? " (@" + esc(d.igUsername) + ")" : "") + "." : "Instagram не подключён — подписчиков вводите вручную."}${d.igError ? " Последняя ошибка Instagram: " + esc(d.igError) : ""}</p>
<p><a href="/maksat/admin/instagram" style="display:inline-block;padding:12px 22px;border-radius:10px;background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);color:#fff;font-weight:600;text-decoration:none">${s.source === "instagram" ? "Переподключить Instagram" : "Подключить Instagram"}</a></p>
<form method="post" action="/maksat/admin">
<label><input type="checkbox" name="enabled" value="1" ${d.enabled !== false ? "checked" : ""} style="display:inline;width:auto"> Страница включена</label>
<h2>Показатели</h2>${f("followers", "Подписчики (если Instagram не подключён)", d.followers)}${f("views", "Просмотры сериала", d.views)}
<h2>Экономика Максата (по сюжету)</h2>${MAKSAT_ECON.map(([k, l]) => f("eco_" + k, l, d.economy?.[k])).join("")}
<h2>Серии</h2><p class="note">Чтобы убрать серию, очистите её название.</p>${eps}
<button>Сохранить</button></form></body></html>`;
}

async function maksatRoute(request, env, u, nonce) {
  if (!env.BUCKET) return new Response("Not found", { status: 404 });
  let d = await maksatData(env);
  if (u.pathname === "/api/maksat") {
    if (d.enabled === false) return json({ error: "Not found" }, 404);
    d = await maksatRefresh(env, d);
    return new Response(JSON.stringify(maksatStats(d)), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" } });
  }
  if (u.pathname === "/maksat/admin/instagram" || u.pathname === "/maksat/admin/instagram/callback") {
    if (!(await isAdmin(request, env))) return Response.redirect(u.origin + "/ru/admin", 302);
    if (!env.IG_APP_ID || !env.IG_APP_SECRET) return Response.redirect(u.origin + "/maksat/admin?ig=" + encodeURIComponent("Сначала нужно добавить IG_APP_ID и IG_APP_SECRET в Cloudflare."), 302);
    if (u.pathname.endsWith("/callback")) return maksatIgCallback(request, env, u, d);
    const state = authRandom(16);
    const auth = "https://www.instagram.com/oauth/authorize?" + new URLSearchParams({ client_id: env.IG_APP_ID, redirect_uri: maksatIgRedirect(u), response_type: "code", scope: "instagram_business_basic", state });
    return new Response(null, { status: 302, headers: { Location: auth, "Set-Cookie": `maksat_ig_state=${state}; Path=/maksat/admin/instagram; Max-Age=600; HttpOnly; Secure; SameSite=Lax`, "Cache-Control": "no-store" } });
  }
  if (u.pathname === "/maksat/admin") {
    if (!(await isAdmin(request, env))) return Response.redirect(u.origin + "/ru/admin", 302);
    const html = (m) => new Response(maksatAdmin(d, maksatStats(d), m), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
    if (request.method === "POST") {
      const origin = request.headers.get("origin");
      if (origin && origin !== u.origin) return new Response("Forbidden", { status: 403 });
      const form = await request.formData();
      const num = (k) => {
        const v = String(form.get(k) ?? "").replace(/[\s$,]/g, "");
        return v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
      };
      const next = { ...d, enabled: form.get("enabled") === "1", views: num("views"), economy: Object.fromEntries(MAKSAT_ECON.map(([k]) => [k, num("eco_" + k)])) };
      if (d.followersSource !== "instagram") {
        const fl = num("followers");
        if (fl !== d.followers) Object.assign(next, { followers: fl, followersAt: fl === null ? null : new Date().toISOString(), followersSource: fl === null ? "" : "manual" });
      }
      next.episodes = [];
      for (let i = 0; i < 60 && form.has("ep_title_" + i); i++) {
        const t = String(form.get("ep_title_" + i) || "").trim().slice(0, 120);
        if (!t) continue;
        const url = String(form.get("ep_url_" + i) || "").trim(),
          cover = String(form.get("ep_cover_" + i) || "").trim();
        next.episodes.push({
          season: Number(form.get("ep_season_" + i)) || 1,
          number: Number(form.get("ep_number_" + i)) || next.episodes.length + 1,
          title: t,
          url: /^https:\/\//.test(url) ? url : MAKSAT_IG,
          cover: /^(https:\/\/|\/_static\/|\/_media\/)/.test(cover) ? cover : MAKSAT_MEDIA + "/ep1.jpg",
        });
      }
      await maksatSave(env, next);
      d = next;
      return html("Сохранено.");
    }
    return html(u.searchParams.get("ig") || "");
  }
  if (d.enabled === false) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
  d = await maksatRefresh(env, d);
  return new Response(maksatPage(d, maksatStats(d), nonce, u.origin), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": siteCSP(nonce) },
  });
}
