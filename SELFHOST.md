# Self-host на собственном Cloudflare (тестовый этап)

Ветка `selfhost-cloudflare`. Сборка `python3 build.py` даёт `dist/selfhost/index.js` —
то же приложение, обёрнутое `selfhost-auth.js` (удаляет поддельные `oai-authenticated-*`,
вход владельца через `/owner-setup` по секрету `ADMIN_SETUP_TOKEN`, noindex на `*.workers.dev`).

- Аккаунт: `7a1885ab53e7dc7355d69639a9e0424c`, Worker `iacainvest-selfhost`, R2 `iacainvest-site` (binding `BUCKET`).
- Публикация только на `*.workers.dev`. Маршрутов и пользовательских доменов в `wrangler.jsonc` нет —
  `iacainvest.com` продолжает обслуживаться OpenAI Sites, пока переключение не согласовано.

## Workers Builds (GitHub → Cloudflare)

Workers → Create → Import a repository → `infoiacakg-ship-it/iacainvest`:

| Поле | Значение |
|---|---|
| Project name | `iacainvest-selfhost` (должно совпадать с `name` в `wrangler.jsonc`) |
| Production branch | `selfhost-cloudflare` |
| Build command | *(пусто — сборку выполняет `build.command` в `wrangler.jsonc`)* |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

## Секреты (Settings → Variables and Secrets, тип Secret)

`ADMIN_PASSWORD_PEPPER`, `INTAKE_HMAC_SECRET`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_SETUP_TOKEN` (≥ 32 символов).
Для переноса существующих паролей/сеансов и ключа Resend `ADMIN_PASSWORD_PEPPER` должен совпадать с Sites;
для чистого тестового стенда можно задать новый. После настройки владельца удалить `ADMIN_SETUP_TOKEN`.

## Первая настройка владельца

1. `https://iacainvest-selfhost.<поддомен>.workers.dev/owner-setup` → ввести `ADMIN_SETUP_TOKEN`.
2. Откроется `/ru/admin?setup=1` — задать почту и пароль владельца.
3. Удалить секрет `ADMIN_SETUP_TOKEN` — путь `/owner-setup` отключится.

## Проверка локально

```bash
mkdir -p dist/server && python3 build.py
for t in tests/*.test.mjs; do node "$t" || exit 1; done
npx --yes wrangler@4 deploy --dry-run
```
