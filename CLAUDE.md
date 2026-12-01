# IACA — iacainvest.com

Сайт Investment Alliance of Central Asia. Общение с владельцем — по-русски, простыми шагами,
со ссылками; владелец не программист.

## Где что
- Рабочая ветка: `selfhost-cloudflare`. Пуш в неё = автодеплой (Cloudflare Workers Builds).
  `main` — исходное состояние после переноса из OpenAI Sites, не деплоится.
- Cloudflare account `7a1885ab53e7dc7355d69639a9e0424c`, Worker `iacainvest-selfhost`,
  R2 `iacainvest-site` (binding `BUCKET`), зона `iacainvest.com`.
- Тестовый адрес: https://iacainvest-selfhost.info-iaca-kg.workers.dev (noindex).
- Сборка/тесты: `mkdir -p dist/server && python3 build.py && for t in tests/*.test.mjs; do node "$t" || exit 1; done`
- Подробности: `HANDOFF.md` (архитектура, данные R2), `SELFHOST.md` (self-host, секреты).

## Правила
- Контент (тексты, проекты, новости, контакты) хранится в R2, не в git — см. HANDOFF.md §6.
  Менять через Cloudflare API (R2) или админ-API сайта; ID проектов сохранять (они в URL).
- Секреты только в панели Cloudflare; значения не спрашивать в чате и не коммитить. Репо публичный.
- Без явной команды владельца НЕ делать: переключение iacainvest.com на Worker (routes/custom domain),
  удаление старого сайта в ChatGPT Sites, удаление данных, смену `ADMIN_PASSWORD_PEPPER`.
- `ADMIN_SETUP_TOKEN` включать только временно и сразу удалять.

## Состояние (2026-12-01)
- Публичный контент старого сайта перенесён (2 проекта, 10 новостей, фото, контакты).
- DNS: зона добавлена в Cloudflare, NS в Namecheap сменены на arely/jarred.ns.cloudflare.com;
  записи скопированы как DNS-only и всё ещё указывают на старый сайт в ChatGPT Sites.
- Осталось: дождаться активации зоны → Email Routing (catch-all → почта владельца) →
  по команде владельца привязать iacainvest.com и www к Worker, включить INTAKE_ENABLED=true →
  настроить Resend в админке → через неделю стабильной работы отключить старый сайт.
