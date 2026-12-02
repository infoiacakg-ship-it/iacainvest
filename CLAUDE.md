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

## Состояние (2026-12-01, вечер)
- iacainvest.com и www.iacainvest.com привязаны к Worker `iacainvest-selfhost` (custom domains, есть в wrangler.jsonc).
  Откат: удалить custom domains и вернуть DNS (DNS-only): A iacainvest.com → 172.66.3.26 и 162.159.143.30,
  CNAME www → custom-domains.chatgpt.site (старый сайт в ChatGPT Sites ещё работает).
- Email Routing включён: catch-all @iacainvest.com → почта владельца (адрес подтверждён). Старые MX Namecheap удалены.
- Новый дизайн (styles/site.css — единый файл), логотипы в assets/ (эмблема, надпись navy/white, favicon).
- Каталог: фильтры «Отрасль», «Регион» (9, regionId), «Тип инициатора» (4, initiatorType) — списки в project-lists.js.
- INTAKE_ENABLED=true (включено владельцем 2026-12-01); заявки видны в админке → «Заявки». Уведомления Resend ещё не настроены.
- Тестовые проекты владелец удалил в админке (резервные копии в backups/). Новые проекты придут PDF в Google Drive «IACA — проекты для сайта» (17GVOkGX0OrThqFZf9WeluMh5_tPar8fj) → черновики → публикация после «публикуй».
- Осталось: Resend в админке → INTAKE_ENABLED=true → через неделю стабильной работы отключить старый сайт.
- Владелец просит отчитываться о каждом действии; поправки присылает с телефона.
- База проектов на Google Drive: «IACA — База инвестиционных проектов» (1H9GYvkxyqgAvRabh3Hd5OeEAc_Kg2-R5),
  реестр «IACA — Единый реестр проектов» (1CekzVdaK5AQoc--LEqWD761iS4LSpioz9zUmuObf7bU). Владелец заполняет с нуля.
  Автоматика — Apps Script из integrations/google-drive (см. README там); сайт принимает карточки на
  /api/integrations/drive/projects (секрет DRIVE_SYNC_SECRET), они приходят неопубликованными («Ожидает публикации»).
- Сектора сайта = 20 отраслей базы (добавлены food, trade, health, education, infrastructure, ecology, finance, textile, materials, telecom, sport);
  типы инициатора + ppp, other. Три старых проекта (Луговая—Балыкчы, Chatkal Resort, МГЭС Папан) удалены с сайта по команде владельца 2026-12-02; копии в R2: backups/removed-by-owner-2026-12-02/projects/.
- Структура базы на Диске (с 2026-12-02): 00 Входящие, 01 Оригиналы, 4 раздела-фильтра без вложенных отраслей — 02 По инициатору (5), 03 По сумме (6), 04 По регионам (11), 05 По отраслям (20); 06 Требуют проверки, 07 Дубликаты, 08 Архив, 09 Данные для сайта. Каждый проект — полная копия в своей папке каждого из 4 разделов (решение владельца, вместо ярлыков).
- Номера проектов: формат владельца IACA-001 (3 цифры), номер из имени файла сохраняется, имя файла не меняется. На сайте номер виден: в карточке «№ IACA-001», на странице — «Идентификационный номер проекта: IACA-001» (6 языков).
- Решения владельца по размещению (2026-12-02): имя/данные инициатора на сайте НЕ показывать (только тип); проекты без суммы публиковать с «Сумма уточняется» (amountUSD=0); пока только русская версия; кыргызские паспорта как есть; PDF на сайт не выкладывать. Порядок: таблица 204 проектов → утверждение → раскладка на Диске → 5 пробных черновиков → остальные → публикация только по команде владельца.
- Тип инициатора не указан в паспорте → на Диске «Другие проекты», на сайте тип инициатора не выводится (initiatorType пустой). Таблица на утверждение: Google Таблица 1AUK9xd4N0TNzXJkxqizkM-8Q959Y66IgG54T9yGgM4k.
