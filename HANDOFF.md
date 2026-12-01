# Передача iacainvest.com

Дата: 2 декабря 2026, Asia/Bishkek. Подготовлена только документация и упаковка: код, дизайн, рабочие данные, DNS и публикация не менялись.

## 1. Исходники и Git

- Путь проекта: `/workspace/sites/caia`.
- Текущая ветка: `main`. До передачи рабочее дерево чистое, несохранённых изменений нет.
- Последний опубликованный код: `7770287259944237195e6dd96bf299b0acb11a0a`, версия Sites 35.
- Документы передачи добавлены отдельным локальным коммитом `handoff: состояние на дату передачи`; точный SHA смотрите командой `git log -1` в архиве.
- Приватного GitHub-репозитория среди remotes нет. Push при передаче не выполнялся.

Состояние до создания этих документов:

```text
$ git status --short --branch
## main...origin/main

$ git remote -v
origin https://git.chatgpt-team.site/3a36021e-2c43-40ba-a75f-0027420b07d5/appgprj_6af6cdfd91288191b16d566e6fe10170.git (fetch)
origin https://git.chatgpt-team.site/3a36021e-2c43-40ba-a75f-0027420b07d5/appgprj_6af6cdfd91288191b16d566e6fe10170.git (push)

$ git log --oneline -15
7770287 Add localized floating WhatsApp quick access using public CMS contact
4cbb8e3 Publish provisional IACA wordmark and public multi-size favicons
f69d1f4 Use portable ZIP dates for administrator backup downloads
e0542b2 Add private recovery exports, admin email notifications and security hardening
020f86d Refine contact buttons with gold styling and clear mobile menu access
5435c7f Add original director photo upload with circular profile portraits across languages
2d51daf Add owner-provisioned email and password access with secure sessions and recovery
34e5bb5 Enable full public launch with private enquiries, abuse controls and retention
e98808a Prepare initial public launch with direct contact channels while intake is disabled
133398d Refine investor experience, country and legal sections, and contact buttons
9e8e351 Polish contact page copy, bold communication cards and messenger icons
b05bdd8 Refine investment range cards and simplify project enquiry actions
da99de0 Redesign IACA presentation, typography, buttons and accessible flag language navigation
97ddac1 Unify compact card styling and tone down process and director panels
4a743ab Refine homepage process cards and present the director prominently
```

Это Git-хостинг Sites. Для сетевого доступа нужны отдельно выданные права/временная авторизация владельца; архив содержит самостоятельную копию `.git` и не требует токена для просмотра истории.

## 2. Стек и структура

Cloudflare Worker ES module с `fetch` handler, серверный HTML, обычные JavaScript/CSS, Web Crypto и приватное R2. React, Next.js, Vite, ORM и отдельного прикладного фреймворка нет. Сборка — Python, сторонние runtime-зависимости отсутствуют. Нет `package.json`, lock-файлов и закреплённой версии Node в репозитории.

На машине передачи: Node `v24.22.3`, npm `11.19.1`, Python `3.12.14`, Pillow `13.0.0`. npm нужен только для необязательного локального Wrangler; Pillow — для проверки форматов favicon в тестах. Эти версии не являются настройкой production Worker.

Основные файлы:

- `server.js`: маршруты, HTML, SEO, формы заявок, защитные заголовки.
- `cms-server.js`, `admin-client.js`: CMS и её API/интерфейс.
- `admin-auth.js`, `auth-client.js`: парольный вход, сеансы, восстановление.
- `media-server.js`: загрузка и выдача медиа.
- `intake-security.js`: ограничения отправки заявок и срок хранения.
- `backup-server.js`: история изменений, восстановление, ZIP-экспорт.
- `notifications-server.js`: уведомления Resend и очередь.
- `whatsapp-server.js`: плавающая ссылка на публичный WhatsApp из CMS.
- `translations.json`, `flags.json`: исходные тексты шести языков и флаги.
- `page.html`, `styles/`: общий шаблон и стили.
- `assets/favicon.png`, `assets/favicon.ico`, `favicon-server.js`: иконки.
- `build.py`: встраивает исходники/ресурсы в `dist/server/index.js`.
- `tests/*.test.mjs`: проверки с изолированными данными и подменами сервисов.

## 3. Установка, сборка и локальный запуск

Команды ниже рассчитаны на Bash: Linux, macOS или WSL, из корня распакованного проекта. `npm install` для проекта не требуется.

```bash
mkdir -p dist/server
python3 build.py
node --check dist/server/index.js
```

Локальная среда создаётся отдельно от production. В репозитории нет wrangler-конфига, поэтому временный конфиг создаётся вне проекта. `iaca-local` ниже — только локальное имя, не имя рабочего R2.

```bash
export IACA_LOCAL_CONFIG_DIR="$(mktemp -d)"
python3 - "$IACA_LOCAL_CONFIG_DIR/wrangler.json" <<'PY'
import json, pathlib, sys
config = {
    "name": "iaca-local",
    "main": str(pathlib.Path("dist/server/index.js").resolve()),
    "compatibility_date": "2026-11-16",
    "r2_buckets": [{"binding": "BUCKET", "bucket_name": "iaca-local"}]
}
pathlib.Path(sys.argv[1]).write_text(json.dumps(config))
PY
npx --yes wrangler@4.170.0 dev \
  --config "$IACA_LOCAL_CONFIG_DIR/wrangler.json" \
  --local --port 3000 --persist-to .wrangler/state
```

Открыть `http://localhost:3000/ru`. Wrangler этой версии требует Node не ниже `22.12.0`; при первом запуске npx скачает его. Полный локальный запуск при передаче не выполнялся: проверялись исходники и команды, сервер не запускался.

Локальное R2 пустое: production-фото, проекты и настройки сами не появятся. Временный конфиг не получает секреты Sites; админка потребует отдельной настройки доступа. Если нужны локальные переменные, заполните копию `.env.example` вне архива и явно подключите её в своей среде. Ни Python-сборка, ни этот временный конфиг автоматически `.env.example` не читают.

Необязательный полный набор тестов:

```bash
python3 -m venv /tmp/iaca-handoff-qa
. /tmp/iaca-handoff-qa/bin/activate
python -m pip install Pillow==13.0.0
mkdir -p dist/server
python build.py
for test_file in tests/*.test.mjs; do
  node "$test_file" || exit 1
done
```

Тесты при этой передаче не запускались повторно; результаты предыдущих проверок описаны в README/ARCHITECTURE. Тестовые строки, похожие на пароли и ключи, являются искусственными fixtures и сохранены как часть исходников, а не рабочими учётными данными.

## 4. Production и публикация

- Хостинг: управляемый Cloudflare Workers через OpenAI Sites, не Cloudflare Pages.
- Название проекта: `IACA — Investment Alliance of Central Asia`.
- ID Sites: `appgprj_6af6cdfd91288191b16d566e6fe10170`.
- Worker: `release---6af6d16eb71c81918f2e358f94f3d616`.
- Cloudflare-аккаунт: отображаемое название не предоставлено API Sites и не подтверждено. Отдельный доступ к нему в комплект не входит.
- Манифест: `.openai/hosting.json`. Файлов `wrangler.toml`, `wrangler.json`, `wrangler.jsonc` в исходниках нет.
- Домены `iacainvest.com` и `www.iacainvest.com` зарегистрированы в Sites, оба с активным HTTPS; код перенаправляет `www` на основной домен с сохранением пути/параметров.
- Публичный платформенный адрес: `https://caia-investment-alliance.knitoctopus1.chatgpt.site`.

Фактический процесс публикации: сборка → push согласованного исходного коммита → упаковка Worker → `sites_save_site_version` → `sites_deploy_site_version` с полученным ID версии. Доступ к этим операциям передаётся отдельно через владельца Sites.

```bash
# Только подготовка артефакта для будущей публикации, не команда деплоя:
mkdir -p dist/server
python3 build.py
tar -czf /tmp/iaca-deploy.tar.gz .openai/hosting.json dist/server/index.js
```

Готовой shell-команды деплоя на текущий production в репозитории нет. Обычный `wrangler deploy` не равнозначен публикации существующего сайта Sites. Самостоятельный Worker потребует своего аккаунта, привязок, секретов, настройки домена и безопасной замены платформенного входа.

CI/workflows и GitHub-автодеплой в репозитории не обнаружены. Ранее использовался явный deploy Sites из исходников ветки `main`. Полная серверная конфигурация автоматизации Git недоступна для проверки: не считать произвольный push гарантированно безопасным. При передаче push и deploy не выполнялись.

## 5. Bindings и переменные — только имена

R2 binding: `BUCKET`. D1 и KV не используются; SQL-таблиц нет. Физическое имя production-бакета не содержится в исходниках и отдельно не подтверждено.

| Имя | Назначение |
|---|---|
| `ADMIN_BOOTSTRAP_EMAIL` | Секрет первоначального назначения владельца через Sites |
| `ADMIN_PASSWORD_PEPPER` | Серверный секрет защиты паролей, сеансов, кодов и ключа почтовой интеграции |
| `INTAKE_HMAC_SECRET` | Секрет приватных ограничителей отправки заявок |
| `INTAKE_ENABLED` | Переключатель приёма заявок |
| `ADMIN_USER_IDS` | Необязательный список доверенных платформенных ID; поддерживается кодом |

Первые четыре имени присутствуют в конфигурации Sites; последнее найдено только в коде. Значения не выгружались в файлы передачи. Resend настраивается через CMS; его зашифрованный ключ хранится в R2, а не в `.env`. Значений R2-данных и секретов в этом архиве нет.

## 6. Данные и медиа

Хранение — JSON-объекты и бинарные файлы R2, не реляционная база:

| Префикс/объект | Содержание/структура |
|---|---|
| `cms/locales/<lang>.json` | Ревизия, изменённые строки по путям полей, время обновления |
| `cms/site.json` | Контакты, меню, цвета, отрасли, ссылка на фото руководителя; ревизия |
| `projects/<id>` | Язык, заголовок/описание, сумма USD, отрасль, регион, стадия, показатели, параметры, вложения, статус публикации, даты/ревизия |
| `news/<id>` | Язык, заголовок, текст, тип/отрасль, вложения, публикация, даты/ревизия |
| `pages/<id>` | Тексты, язык, slug, название/видимость в меню, вложения, даты/ревизия |
| `enquiries/<id>` | Контакты заявителя, тип/язык, сообщение, интересующий проект/услуга, согласие, статус, даты и срок хранения |
| `uploads-meta/<id>.json` | Имя файла, MIME, размер, дата |
| `uploads-data/<id>` | Исходные байты загруженного файла |
| `auth/owner.json` | Платформенная идентичность владельца |
| `auth/admin-password.json`, `auth/sessions/`, `auth/login-limits/` | Приватные данные аутентификации и лимитов |
| `backups/versions/`, `backups/blobs/` | История изменений и копии удаляемых медиа |
| `integrations/email.json`, `integrations/email-status.json` | Закрытая конфигурация почты и результат отправки |
| `notification-outbox/`, `intake-limits/`, `maintenance/` | Очередь, ограничения, курсоры обслуживания |

Публичная выдача медиа: `/_media/{projects|news|pages}/<record-id>/<asset-id>` и `/_media/director/<asset-id>`. Доступ проверяется через опубликованную запись/текущую ссылку на портрет. Черновики доступны администрации. Отдельная закрытая выдача — `/api/admin/media/<id>/file`.

Лимиты: до 8 вложений на запись, до 10 МиБ каждый. Поддерживаются изображения, PDF, Office-документы и видео; HTML/SVG в медиа не разрешены. Заявки хранятся до 365 дней, история изменений — 30 дней. Очистка запускается запросами к сайту, не отдельным гарантированным cron.

ВАЖНО: исходный Git-архив не включает текущие данные R2: контакты из CMS, проекты, заявки, портрет и прочие загруженные файлы. Владелец должен отдельно открыть `/ru/admin` → «Резервные копии» → «Скачать полный архив» и передать его безопасным способом. Такой экспорт содержит персональные данные и не зашифрован; ограничен 400 объектами и исключает данные входа/ключи. Подключение прежнего R2 или импорт требуют отдельного доступа.

## 7. Админка и доверенная граница

Адрес: `https://iacainvest.com/ru/admin`. После настройки используется личная почта и пароль владельца; открытой регистрации нет. Парольные сеансы привязаны к домену, действуют восемь часов; cookie защищена HttpOnly/Secure/SameSite. Восстановление — сохранённые одноразовые коды либо существующий платформенный вход владельца. Первая настройка: `/ru/admin?setup=1` с подтверждением владельца через Sites.

Панель управляет текстами по языкам, меню, контактами, цветами, отраслями, проектами, публикациями, страницами, заявками, резервными копиями, уведомлениями и доступом. Редактирование требует явного сохранения. Нет прямого общения пользователей друг с другом; WhatsApp ведёт к публичному контакту администрации.

КРИТИЧНО ПРИ МИГРАЦИИ: платформенный вход доверяет заголовкам `oai-authenticated-user-id` и `oai-authenticated-user-email`, которые должен защищать доверенный входной слой Sites. Нельзя выставлять перенесённый Worker напрямую в интернет и доверять таким заголовкам от посетителя: сперва заменить/отключить платформенную ветку аутентификации или обеспечить проверенный прокси. Локальный Wrangler не имитирует Sites-вход.

`ADMIN_PASSWORD_PEPPER` нельзя произвольно менять: это нарушит проверку существующих паролей/сеансов и расшифровку ключа почтовой интеграции. Секреты передаются отдельно владельцем либо выполняется согласованная перенастройка доступа. Они не восстанавливаются из этого Git-архива.

## 8. Маршруты и языки

Языки: `ru`, `ky`, `en`, `zh`, `tr`, `ar`; арабская версия RTL.

- `/` перенаправляет на `/ru`; `/admin` — на `/ru/admin`.
- `/<lang>` — главная.
- `/<lang>/{entrepreneurs,investors,projects,services,media,contacts,privacy,admin}` — основные разделы.
- `/<lang>/projects/<id>` — паспорт проекта и анкета интереса.
- `/<lang>/<slug>` — дополнительные CMS-страницы.
- `/api/enquiries` — отправка обращения; `/api/admin/*` — закрытое управление.
- `/api/admin/auth/*` — вход, выход, настройка и восстановление доступа.
- `/api/admin/backups/*`, `/api/admin/notifications/*`, `/api/admin/media/*` — служебные операции.
- `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/favicon.png`, `/_media/*` — служебные публичные ресурсы.

## 9. Готовность, ограничения, известные вопросы

Сделано: шесть языков, адаптивные страницы, каталог с диапазонами инвестиций/отраслями, паспорта проектов, девять направлений услуг, формы, CMS, два способа входа администратора, медиа, портрет, история/экспорт, интеграция Resend, favicon, плавающий WhatsApp, robots/sitemap, HTTPS и перенаправление www. Рабочая версия в Sites — 35.

Не подтверждено/не завершено:

- Текущие настройки и успешная доставка Resend не проверялись при передаче; для работы нужны аккаунт владельца, подтверждённый домен и тестовое включение.
- Автоматические независимые внешние копии и внешнее мониторирование не настроены в исходниках. История R2 не заменяет отдельную резервную копию.
- Полный независимый аудит безопасности и антивирус загружаемых файлов не проводились.
- Логотип/favicon — временный текстовый вариант. Новый графический концепт из чата в код не внедрён; итоговый фирменный знак требует решения владельца.
- Ранее Google Search Console показывал для Sitemap «Не получено», а пользователь не видел favicon в выдаче. Текущий приватный статус Google/Яндекса не проверен; индексация и позиции не гарантируются.
- Визуальные браузерные проверки на всех устройствах не подтверждены. Автотесты не заменяют такую проверку.
- Ошибки доступа, истечения/ротации секретов, восстановления данных и границы доверия при переносе нужно проверить отдельно до изменения инфраструктуры.

Рабочие секреты не найдены в проверенных файлах и Git-объектах; история проверялась отдельно от содержимого ZIP. Исторических `.env`/`.dev.vars`/private-key файлов в Git не найдено. Искусственные тестовые fixtures не удалялись. Архив проверен на запрещённые пути, известные форматы реальных ключей, корректность ZIP и сохранность `.git`.

После подготовки этих материалов проект зафиксирован. Публикаций, push, изменений кода, дизайна, рабочей базы, секретов и DNS при передаче не выполнялось.
