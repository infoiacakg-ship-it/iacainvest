# CAIA

Server-rendered multilingual Cloudflare Worker, no application dependencies.

- `/ru`, `/ky`, `/en`, `/zh`, `/tr`, `/ar`: locale-specific HTML and SEO metadata; Arabic RTL.
- `/[locale]/investors`, `/entrepreneurs`, `/services`, `/projects`, `/media`, `/contacts`.
- `/[locale]/admin`: server-authorized publishing and enquiries. `ADMIN_USER_IDS` is a comma-separated allowlist of Sites authenticated user IDs. Denied by default.
- R2 `BUCKET`: private project and media records, incoming enquiries. Only published projects/media are read by public pages. No public enquiry API or user-to-user communication.
- `/api/enquiries`: intake disabled until `INTAKE_ENABLED=true`, storage and administrator access are configured. Required consent, validation, body limits, same-origin writes, honeypot.
- `/api/admin/*`: server-side authorization; publish/delete projects and media, read/delete enquiries. Personal data never stored in browser storage.
- `/sitemap.xml`, `/robots.txt`, canonical URLs, hreflang, Organization JSON-LD. Search ranking cannot be guaranteed. Private preview is not discoverable by search engines.

## Before public launch

Confirm contact email/WhatsApp, director's Latin transliteration, privacy notice (controller, retention, deletion/contact), administrator identity and service scope. Configure ADMIN_USER_IDS and enable intake only after approval of privacy details. Add production rate limiting/anti-abuse, retention automation, backup and monitoring. Publish official project/news content. Set public access only on explicit owner request. Submit domain to Google Search Console and Yandex Webmaster.

## Build

`python build.py`, then `node --check dist/server/index.js`.

Rendering uses escaped company/editor data. Hosted sign-in is dispatch-owned. Website templates and translations are versioned; admin manages projects and media. General page copy is edited in source.

Enquiries accept email, international phone, WhatsApp number, Telegram username/phone and WeChat ID. At least one contact is required; email is optional. Preferred method, when selected, must have corresponding contact details. All contact fields are validated server-side and remain admin-only.

Project folders use USD amounts: (0,100000], (100000,1000000], (1000000,100000000], (100000000,+∞). Administrators provide amountUSD for new projects; legacy records without an amount appear only under All projects. Kyrgyz is supported throughout public pages, forms, SEO, content publishing and language selection.

Displayed company address updated at the owner’s request: Bishkek, 130/2 Anarbek Bakaev Street (all six locales).

Services contain nine supplied directions and 58 detailed items in six locales, using native accessible details/summary sections. Architectural design is featured on the homepage. A service-specific CTA preselects the service in the enquiry form; the selected service is saved to the admin-only enquiry record. Fees and qualifications/licensing conditions appear alongside the relevant services.

Investor pages introduce Kyrgyzstan opportunities, three concrete CAIA service benefits, illustrative sector interests and a prominent enquiry path in six languages. Sector topics do not represent published project availability.

Kyrgyzstan country outlook and sector context reference primary sources: National Investment Agency country guide, World Bank country overview, ADB country overview and EAEU accession treaty. External source links are available on investor pages. No investment returns, exemptions or project availability are promised.

Investor page now publishes the full owner-provided invitation, including seven investment sectors, seven support stages, five statutory-protection points and the director signature, translated into six languages. WTO membership source: https://www.wto.org/english/thewto_e/countries_e/kyrgyz_republic_e.htm . The previous country overview is replaced on the investor route to avoid duplicated messaging.
