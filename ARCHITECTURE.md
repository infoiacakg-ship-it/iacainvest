# IACA

Dependency-free server-rendered Cloudflare Worker. Build: `python build.py`.

## Structure

- `server.js`: six-language public pages and enquiry handling.
- `cms-server.js`: content loading, owner enrollment, authorization and CMS API.
- `media-server.js`: authenticated multipart uploads, binary R2 storage and record-bound media delivery.
- `client.js`: public interactions; `admin-client.js`: CMS interface.
- `translations.json`: original content, preserved as the baseline for restoring text.
- `page.html`: shared document/styles; `build.py`: embeds assets in `dist/server/index.js`.
- `.openai/hosting.json`: Site identity and private R2 binding `BUCKET`.

## Administration

`/[locale]/admin` provides text editing for six languages, navigation rename/order/visibility, company contacts, base colours, project/news CRUD, additional text pages, and private enquiries with processing status. Changes are explicitly saved/published. Hidden navigation entries preserve the underlying page. New pages can become menu entries; removal deletes their content after confirmation. Custom page bodies are plain text, with line breaks preserved.

Editable content uses validated, whitelisted leaf paths. Original content and saved overrides are merged at request time; per-language edits do not overwrite other languages. No admin data or account email is included in public responses. Navigation order, contact channels and theme are global. Rekvizites/address, company name and translations are per language. Existing legacy records without publication state remain published.

R2 stores `cms/locales/<locale>.json`, `cms/site.json`, `auth/owner.json`, and private `projects/`, `news/`, `pages/`, `enquiries/` prefixes. Public pages load only published project/news/page records. Content and settings use optimistic revision checks and conditional ETag writes. Record edits use UUID revisions and conditional writes. Deletions require confirmation and are permanent. There is no full visual layout editor. Record editors support image, document and video attachments.

## Owner access

Sites dispatch owns ChatGPT sign-in. The Site owner’s verified account email is configured as the secret `ADMIN_BOOTSTRAP_EMAIL` outside source. First setup requires a matching dispatch-authenticated email and user ID, an explicit same-origin POST, and an atomic write of the Site-scoped ID to `auth/owner.json`. After enrollment, authorization uses that stable ID, not the email. Existing `ADMIN_USER_IDS` is also supported. All CMS operations enforce server-side authorization. An unauthenticated visitor, service bypass token without identity, or other signed-in account cannot administer the site.

No passwords, sign-up flows or user-to-user communication are implemented. Owner activation is completed in the browser after signing in to the account that owns the Site. Access audience remains owner-private pending an explicit public-launch request.

## Personal data and launch

Enquiries accept email, phone, WhatsApp, Telegram and WeChat; at least one is required. A preferred channel requires corresponding contact information. Only administrators can read, update status or delete enquiries. Data is not stored in browser storage. Intake remains disabled unless `INTAKE_ENABLED=true` and administrator access/storage are configured. Contact info, service selection, consent time and enquiry purpose are stored privately when intake is enabled.

Public launch: intake requires INTAKE_ENABLED=true, configured storage and administrator access. INTAKE_HMAC_SECRET protects private, per-minute network-address counters (10 submissions per minute when the trusted Cloudflare client-address header is available). Raw IPs are not stored. New enquiries receive a 365-day expiry; expired entries are excluded and removed during administration reads and periodic request-triggered housekeeping. The privacy page identifies the supplied legal entity, public contact channels, purposes and retention. Source versions are retained by Sites; an independent backup of runtime content/media, external monitoring and an independent security audit have not been configured. No search ranking is guaranteed.

## Verification

`node --check dist/server/index.js`, `node --check client.js`, `node --check admin-client.js`, `node tests/cms.test.mjs`.

The CMS tests cover owner enrollment and takeover prevention, stable identity, server authorization, XSS, language content publishing, revision conflicts, contacts, navigation, strict theme validation, draft/public records, project/news/custom-page CRUD and enquiry confidentiality. Managed browser QA requires the platform `cua_repl.js` tool; it is unavailable in this session, so interactive browser verification is still required.

Embedded scripts and JSON use a single-pass function-based template substitution so JavaScript dollar sequences and user text remain literal. `tests/rendering.test.mjs` compiles the actual delivered script on all six-language routes and executes the real activation-button handler against a controlled DOM/API fixture. Public identity uses a provisional IACA wordmark until the owner supplies final brand artwork.

## Media attachments

Administrators can attach up to eight files per project, publication or custom page, each up to 10 MiB. JPG/PNG/WebP/GIF, PDF, DOCX/XLSX/PPTX and MP4/WebM are accepted, with filename-extension and binary-signature checks. HTML and SVG are rejected. Files use separate `uploads-data/` binary and `uploads-meta/` JSON prefixes. Public URLs validate the owning published record and its attachment list; drafts require admin identity. Responses disable caching so unpublishing also removes public file access. Documents are served as downloads with nosniff; no malicious-file scanning is claimed. Images support alt text and selecting a cover. Removing an existing attachment takes effect when saving the record; unlinked binary objects are retained privately unless explicitly deleted. Newly uploaded pending files can be removed and deleted.

`tests/media.test.mjs` verifies backend file validation and privacy, publishing/unpublishing, downloads/deletion, and executes the actual record-form upload handler against controlled DOM and fetch fixtures. The homepage now uses a distinct split layout with text and a separate illustrative mountain image; no company or project results are invented.

## Independent administrator login

`admin-auth.js` adds owner-provisioned email/password authentication to the existing Sites identity, as explicitly requested by the owner. The public Site audience and existing owner enrollment remain unchanged. Only a verified existing owner can create the first credential; local sessions can change credentials only after verifying the current password. Protected CMS and private media operations use the same `isAdmin` guard for both supported identities.

Credentials live in private `auth/admin-password.json`. Passwords use per-credential random salts and PBKDF2-SHA256 at the Worker-supported 100000 iterations, then HMAC with the environment-only pepper `ADMIN_PASSWORD_PEPPER`. Recovery codes contain 128 random bits each, are returned once, and are stored only as keyed digests. Reset consumes the old set atomically and creates a new credential revision. Browser session tokens contain 256 random bits; only keyed token digests are stored. Sessions are host-bound, expire after eight hours, and require the current credential revision.

All state-changing requests retain same-origin and JSON checks. Password forms use POST even without JavaScript. Cookies use the __Host- prefix, HttpOnly, Secure and SameSite=Lax. Account and network throttling use private HMAC keys; no raw network addresses are stored. No password reset email is sent. The password owner downloads recovery codes; Sites owner sign-in is retained for emergency recovery. Expired local sessions and counters are removed by bounded housekeeping.

`tests/admin-auth.test.mjs` covers owner-only setup, credential storage, cookie-only CMS access, origin isolation, CSRF, logout, password/session rotation, expiry, recovery replay rejection, attempt limits and the actual login form handler.

## Director portrait

Global settings reference one validated image asset by UUID in `directorPhoto`. The owner uploads through the existing authenticated media endpoint and publishes through settings with revision checks. Only JPEG/PNG/WebP are accepted for the portrait. The public `/_media/director/:id` route serves only the current selected asset and returns the original bytes; CSS supplies the circular presentation. Other unselected files remain private. Active portraits cannot be deleted until the settings reference is removed. `tests/director-photo.test.mjs` covers publication, privacy, six-language rendering, reference protection and the actual upload-control handler.
