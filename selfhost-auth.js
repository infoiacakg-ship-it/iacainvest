// Self-hosted Cloudflare Worker entry point (replaces the OpenAI Sites ingress).
//
// 1. Every incoming `oai-authenticated-*` header is removed: outside Sites they
//    can be forged by any visitor, so they must never reach the application.
// 2. Owner setup without Sites: while the secret ADMIN_SETUP_TOKEN is set (>= 32
//    characters), the owner can open /owner-setup, enter that token and receive
//    a short-lived signed cookie. Requests carrying a valid cookie are given the
//    synthetic owner identity that the existing enrollment / password-setup code
//    expects. Remove ADMIN_SETUP_TOKEN after setup to disable this path entirely.
// 3. Non-production hosts (*.workers.dev) are marked noindex.

const SELFHOST_OWNER_ID = 'selfhost-owner';
const SELFHOST_COOKIE = '__Host-iaca-owner-setup';
const SELFHOST_TTL_SECONDS = 30 * 60;

function selfhostSetupEnabled(env) {
  return typeof env.ADMIN_SETUP_TOKEN === 'string' && env.ADMIN_SETUP_TOKEN.length >= 32 && !!env.ADMIN_BOOTSTRAP_EMAIL;
}

async function selfhostMac(env, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('iaca-owner-setup:' + env.ADMIN_SETUP_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function selfhostEqual(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function selfhostCookie(request) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SELFHOST_COOKIE) return rest.join('=');
  }
  return '';
}

async function selfhostCookieValid(request, env) {
  if (!selfhostSetupEnabled(env)) return false;
  const [expiry, mac] = selfhostCookie(request).split('.');
  if (!expiry || !mac || !/^\d+$/.test(expiry) || Number(expiry) < Date.now() / 1000) return false;
  return selfhostEqual(mac, await selfhostMac(env, 'owner:' + expiry));
}

function selfhostCleanRequest(request, owner, env) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.toLowerCase().startsWith('oai-authenticated')) headers.delete(name);
  if (owner) {
    headers.set('oai-authenticated-user-id', SELFHOST_OWNER_ID);
    headers.set('oai-authenticated-user-email', String(env.ADMIN_BOOTSTRAP_EMAIL));
  }
  return new Request(request, { headers });
}

function selfhostPage(message, status = 200) {
  const body = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>IACA — настройка владельца</title><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f6f4ef;color:#071b2b}main{max-width:420px;margin:12vh auto;padding:32px;background:#fff;border:1px solid #e3ddd0}h1{font-size:22px;margin:0 0 12px}label{display:block;margin:16px 0 6px;font-weight:600}input{width:100%;box-sizing:border-box;padding:12px;font-size:16px;border:1px solid #b9b2a3}button{margin-top:16px;width:100%;padding:12px;font-size:16px;background:#071b2b;color:#fff;border:0;cursor:pointer}p.note{color:#4a5560;font-size:14px}</style></head><body><main><h1>Настройка владельца IACA</h1>${message}</main></body></html>`;
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function selfhostOwnerSetup(request, env, url) {
  if (!selfhostSetupEnabled(env)) return selfhostPage('<p>Настройка владельца отключена.</p>', 404);
  if (request.method === 'GET') {
    return selfhostPage('<p class="note">Введите код настройки, сохранённый в секретах Cloudflare (ADMIN_SETUP_TOKEN). Доступ действует 30 минут.</p><form method="post"><label for="token">Код настройки</label><input id="token" name="token" type="password" autocomplete="off" required><button type="submit">Продолжить</button></form>');
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return selfhostPage('<p>Запрос отклонён.</p>', 403);
  const form = await request.formData();
  const token = String(form.get('token') || '');
  if (!selfhostEqual(token, env.ADMIN_SETUP_TOKEN)) {
    await new Promise(r => setTimeout(r, 800));
    return selfhostPage('<p>Неверный код.</p><p><a href="/owner-setup">Попробовать снова</a></p>', 403);
  }
  const expiry = String(Math.floor(Date.now() / 1000) + SELFHOST_TTL_SECONDS);
  const value = expiry + '.' + await selfhostMac(env, 'owner:' + expiry);
  return new Response(null, { status: 303, headers: { Location: '/ru/admin?setup=1', 'Cache-Control': 'no-store', 'Set-Cookie': `${SELFHOST_COOKIE}=${value}; Path=/; Max-Age=${SELFHOST_TTL_SECONDS}; HttpOnly; Secure; SameSite=Lax` } });
}

function selfhostReturnTo(url) {
  const target = url.searchParams.get('return_to') || '/ru/admin';
  return target.startsWith('/') && !target.startsWith('//') ? target : '/ru/admin';
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const preview = url.hostname.endsWith('.workers.dev');
    let response;
    if (url.pathname === '/owner-setup') {
      response = await selfhostOwnerSetup(request, env, url);
    } else if (url.pathname === '/signin-with-chatgpt') {
      response = new Response(null, { status: 302, headers: { Location: selfhostSetupEnabled(env) ? '/owner-setup' : selfhostReturnTo(url) } });
    } else if (url.pathname === '/signout-with-chatgpt') {
      const target = selfhostReturnTo(url);
      response = new Response(null, { status: 302, headers: { Location: target.includes('/signin-with-chatgpt') ? '/ru/admin' : target, 'Set-Cookie': `${SELFHOST_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
    } else if (preview && url.pathname === '/robots.txt') {
      response = new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
    } else {
      const owner = await selfhostCookieValid(request, env);
      response = await iacaApp.fetch(selfhostCleanRequest(request, owner, env), env, context);
    }
    if (preview) {
      const headers = new Headers(response.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      response = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return response;
  }
};
