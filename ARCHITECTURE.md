# IACA

Dependency-free server-rendered Cloudflare Worker. Build: `python build.py`.

## Structure

- `server.js`: six-language public pages and enquiry handling.
- `cms-server.js`: content loading, owner enrollment, authorization and CMS API.
- `client.js`: public interactions; `admin-client.js`: CMS interface.
- `translations.json`: original content, preserved as the baseline for restoring text.
- `page.html`: shared document/styles; `build.py`: embeds assets in `dist/server/index.js`.
- `.openai/hosting.json`: Site identity and private R2 binding `BUCKET`.

## Administration

`/[locale]/admin` provides text editing for six languages, navigation rename/order/visibility, company contacts, base colours, project/news CRUD, additional text pages, and private enquiries with processing status. Changes are explicitly saved/published. Hidden navigation entries preserve the underlying page. New pages can become menu entries; removal deletes their content after confirmation. Custom page bodies are plain text, with line breaks preserved.

Editable content uses validated, whitelisted leaf paths. Original content and saved overrides are merged at request time; per-language edits do not overwrite other languages. No admin data or account email is included in public responses. Navigation order, contact channels and theme are global. Rekvizites/address, company name and translations are per language. Existing legacy records without publication state remain published.

R2 stores `cms/locales/<locale>.json`, `cms/site.json`, `auth/owner.json`, and private `projects/`, `news/`, `pages/`, `enquiries/` prefixes. Public pages load only published project/news/page records. Content and settings use optimistic revision checks and conditional ETag writes. Record edits use UUID revisions and conditional writes. Deletions require confirmation and are permanent. There is no full visual layout editor or media upload manager.

## Owner access

Sites dispatch owns ChatGPT sign-in. The Site owner’s verified account email is configured as the secret `ADMIN_BOOTSTRAP_EMAIL` outside source. First setup requires a matching dispatch-authenticated email and user ID, an explicit same-origin POST, and an atomic write of the Site-scoped ID to `auth/owner.json`. After enrollment, authorization uses that stable ID, not the email. Existing `ADMIN_USER_IDS` is also supported. All CMS operations enforce server-side authorization. An unauthenticated visitor, service bypass token without identity, or other signed-in account cannot administer the site.

No passwords, sign-up flows or user-to-user communication are implemented. Owner activation is completed in the browser after signing in to the account that owns the Site. Access audience remains owner-private pending an explicit public-launch request.

## Personal data and launch

Enquiries accept email, phone, WhatsApp, Telegram and WeChat; at least one is required. A preferred channel requires corresponding contact information. Only administrators can read, update status or delete enquiries. Data is not stored in browser storage. Intake remains disabled unless `INTAKE_ENABLED=true` and administrator access/storage are configured. Contact info, service selection, consent time and enquiry purpose are stored privately when intake is enabled.

Before public launch: confirm official contacts and privacy policy (controller, retention, deletion process), enable and test intake, configure abuse/rate limiting, retention, backups and monitoring, then approve public access and domain. There is no automated backup/retention policy yet. No search ranking is guaranteed.

## Verification

`node --check dist/server/index.js`, `node --check client.js`, `node --check admin-client.js`, `node tests/cms.test.mjs`.

The CMS tests cover owner enrollment and takeover prevention, stable identity, server authorization, XSS, language content publishing, revision conflicts, contacts, navigation, strict theme validation, draft/public records, project/news/custom-page CRUD and enquiry confidentiality. Managed browser QA requires the platform `cua_repl.js` tool; it is unavailable in this session, so interactive browser verification is still required.

Embedded scripts and JSON use a single-pass function-based template substitution so JavaScript dollar sequences and user text remain literal. `tests/rendering.test.mjs` compiles the actual delivered script on all six-language routes and executes the real activation-button handler against a controlled DOM/API fixture. Public identity uses a provisional IACA wordmark until the owner supplies final brand artwork.
