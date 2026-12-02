// SEO: page titles/descriptions per language, project-page metadata, structured data (schema.org) and helpers.
// Texts are written for people first; they name the topics the site really covers (no keyword stuffing).
const SEO_TEXT = {
  ru: {
    home: ["Инвестиции в Кыргызстане и Центральной Азии — IACA", "IACA — Инвестиционный альянс Центральной Азии: инвестиционные проекты Кыргызстана, привлечение инвестиций и сопровождение инвесторов."],
    projects: ["Инвестиционные проекты Кыргызстана — каталог | IACA", "Каталог инвестиционных проектов Кыргызстана: {n} проектов в энергетике, АПК, туризме, промышленности и логистике. Фильтры по отрасли, региону и сумме."],
    investors: ["Инвестиции в Кыргызстан: возможности для инвесторов | IACA", "Инвестиционные возможности Кыргызстана для иностранных инвесторов: отрасли, проекты, подготовка сделок и сопровождение переговоров. Местный партнёр — IACA."],
    entrepreneurs: ["Привлечение инвестиций в проекты Кыргызстана | IACA", "Подготовка бизнес-проектов Кыргызстана к привлечению инвестиций: паспорт проекта, финансовая модель, презентация, поиск инвестора и переговоры."],
    services: ["Сопровождение инвесторов в Кыргызстане — услуги | IACA", "Услуги IACA: сопровождение инвесторов и инвестиционных проектов в Кыргызстане и Центральной Азии — анализ, документы, переговоры, сопровождение этапов."],
    media: ["Новости и аналитика: инвестиции в Центральной Азии | IACA", "Новости и аналитика IACA об инвестициях в Кыргызстане и Центральной Азии: проекты, отрасли, инвестиционный климат."],
    contacts: ["Контакты — IACA, Инвестиционный альянс Центральной Азии", "Свяжитесь с IACA: обсудить инвестиционный проект в Кыргызстане, запросить презентацию проекта или консультацию по инвестициям."],
    privacy: ["Политика конфиденциальности | IACA", "Как IACA обрабатывает и защищает персональные данные, отправленные через сайт iacainvest.com."],
    project: ["{title} — инвестиционный проект, {place} | IACA", "{title} — инвестиционный проект в Кыргызстане. Отрасль: {sector}. Регион: {place}. Объём инвестиций: {amount}. № {id}. {summary}"],
    projectShort: "{title} — инвестпроект | IACA",
    home_crumb: "Главная", projects_crumb: "Инвестиционные проекты", related: "Другие проекты отрасли «{sector}»", tbd: "сумма уточняется",
    notFound: ["Страница не найдена", "Такой страницы нет. Возможно, адрес изменился или проект снят с публикации.", "На главную", "Все инвестиционные проекты"],
    country: "Кыргызстан",
  },
  en: {
    home: ["Investment in Kyrgyzstan & Central Asia — IACA", "IACA, the Investment Alliance of Central Asia: investment projects in Kyrgyzstan, capital raising and investor support from first contact to the deal."],
    projects: ["Investment Projects in Kyrgyzstan — Catalog | IACA", "Catalog of {n} investment projects in Kyrgyzstan: energy, agribusiness, tourism, industry and logistics. Filter by sector, region and investment size."],
    investors: ["Invest in Kyrgyzstan: Investment Opportunities | IACA", "Investment opportunities in Kyrgyzstan for foreign investors: sectors, projects, deal preparation and support in negotiations. Your local partner — IACA."],
    entrepreneurs: ["Raise Investment for Projects in Kyrgyzstan | IACA", "Preparing business projects in Kyrgyzstan to attract investment: project passport, financial model, presentation, investor search and negotiations."],
    services: ["Investor Support Services in Kyrgyzstan | IACA", "IACA services: support for investors and investment projects in Kyrgyzstan and Central Asia — analysis, documents, negotiations and project stages."],
    media: ["News & Insights: Investing in Central Asia | IACA", "IACA news and insights on investment in Kyrgyzstan and Central Asia: projects, sectors and the investment climate."],
    contacts: ["Contact IACA — Investment Alliance of Central Asia", "Contact IACA to discuss an investment project in Kyrgyzstan, request a project presentation or get advice on investing."],
    privacy: ["Privacy Policy | IACA", "How IACA processes and protects personal data submitted through iacainvest.com."],
    project: ["{title} — Investment Project in {place} | IACA", "{title}: investment opportunity in Kyrgyzstan. Sector: {sector}. Region: {place}. Investment: {amount}. ID {id}. {summary}"],
    projectShort: "{title} — Investment Project | IACA",
    home_crumb: "Home", projects_crumb: "Investment projects", related: "More {sector} projects", tbd: "to be confirmed",
    notFound: ["Page not found", "This page does not exist. The address may have changed or the project is no longer published.", "Home page", "All investment projects"],
    country: "Kyrgyzstan",
  },
  zh: {
    home: ["吉尔吉斯斯坦及中亚投资 — IACA 中亚投资联盟", "IACA 中亚投资联盟：吉尔吉斯斯坦投资项目、项目融资与投资者服务——项目目录、项目评估与商务谈判支持。"],
    projects: ["吉尔吉斯斯坦投资项目目录 | IACA", "吉尔吉斯斯坦 {n} 个投资项目：能源、农业、旅游、工业与物流。可按行业、地区和投资规模筛选。"],
    investors: ["投资吉尔吉斯斯坦：投资机会 | IACA", "面向外国投资者的吉尔吉斯斯坦投资机会：重点行业、投资项目、交易准备与谈判支持。IACA 是您的本地合作伙伴。"],
    entrepreneurs: ["吉尔吉斯斯坦项目招商引资 | IACA", "帮助吉尔吉斯斯坦企业项目吸引投资：项目简介、财务模型、项目推介、寻找投资者与谈判。"],
    services: ["吉尔吉斯斯坦投资者服务 | IACA", "IACA 服务：为吉尔吉斯斯坦及中亚的投资者和投资项目提供支持——分析、文件准备、谈判与项目推进。"],
    media: ["中亚投资新闻与分析 | IACA", "IACA 关于吉尔吉斯斯坦及中亚投资的新闻与分析：项目、行业与投资环境。"],
    contacts: ["联系 IACA 中亚投资联盟", "联系 IACA：洽谈吉尔吉斯斯坦投资项目、索取项目介绍或咨询投资事宜。"],
    privacy: ["隐私政策 | IACA", "IACA 如何处理和保护通过 iacainvest.com 提交的个人数据。"],
    project: ["{title} — 吉尔吉斯斯坦投资项目（{place}）| IACA", "{title}：吉尔吉斯斯坦投资项目。行业：{sector}。地区：{place}。投资额：{amount}。编号 {id}。{summary}"],
    projectShort: "{title} — 吉尔吉斯斯坦投资项目 | IACA",
    home_crumb: "首页", projects_crumb: "投资项目", related: "{sector} 行业的其他项目", tbd: "金额待定",
    notFound: ["页面未找到", "该页面不存在。地址可能已更改，或项目已不再发布。", "返回首页", "全部投资项目"],
    country: "吉尔吉斯斯坦",
  },
  tr: {
    home: ["Kırgızistan ve Orta Asya'da Yatırım — IACA", "IACA, Orta Asya Yatırım İttifakı: Kırgızistan'da yatırım projeleri, yatırım çekme ve yatırımcı desteği — proje kataloğu, değerlendirme ve müzakereler."],
    projects: ["Kırgızistan Yatırım Projeleri Kataloğu | IACA", "Kırgızistan'da {n} yatırım projesi: enerji, tarım, turizm, sanayi ve lojistik. Sektöre, bölgeye ve yatırım tutarına göre filtreleyin."],
    investors: ["Kırgızistan'a Yatırım: Yatırım Fırsatları | IACA", "Yabancı yatırımcılar için Kırgızistan'daki yatırım fırsatları: sektörler, projeler, anlaşma hazırlığı ve müzakere desteği. Yerel ortağınız IACA."],
    entrepreneurs: ["Kırgızistan'daki Projelere Yatırım Çekme | IACA", "Kırgızistan'daki iş projelerini yatırıma hazırlama: proje pasaportu, finansal model, sunum, yatırımcı arayışı ve müzakereler."],
    services: ["Kırgızistan'da Yatırımcı Destek Hizmetleri | IACA", "IACA hizmetleri: Kırgızistan ve Orta Asya'daki yatırımcılara ve yatırım projelerine destek — analiz, belgeler, müzakereler ve proje aşamaları."],
    media: ["Orta Asya'da Yatırım: Haberler ve Analizler | IACA", "Kırgızistan ve Orta Asya'daki yatırımlar hakkında IACA haberleri ve analizleri: projeler, sektörler ve yatırım ortamı."],
    contacts: ["İletişim — IACA Orta Asya Yatırım İttifakı", "Kırgızistan'daki bir yatırım projesini görüşmek, proje sunumu istemek veya yatırım danışmanlığı almak için IACA ile iletişime geçin."],
    privacy: ["Gizlilik Politikası | IACA", "IACA'nın iacainvest.com üzerinden gönderilen kişisel verileri nasıl işlediği ve koruduğu."],
    project: ["{title} — {place} Yatırım Projesi | IACA", "{title}: Kırgızistan'da yatırım fırsatı. Sektör: {sector}. Bölge: {place}. Yatırım: {amount}. No {id}. {summary}"],
    projectShort: "{title} — Yatırım Projesi | IACA",
    home_crumb: "Ana sayfa", projects_crumb: "Yatırım projeleri", related: "{sector} sektöründeki diğer projeler", tbd: "netleştiriliyor",
    notFound: ["Sayfa bulunamadı", "Bu sayfa mevcut değil. Adres değişmiş veya proje artık yayında olmayabilir.", "Ana sayfa", "Tüm yatırım projeleri"],
    country: "Kırgızistan",
  },
  ky: {
    home: ["Кыргызстандагы жана Борбордук Азиядагы инвестициялар — IACA", "IACA — Борбордук Азиянын инвестициялык альянсы. Кыргызстандын инвестициялык долбоорлору, инвестиция тартуу жана инвесторлорду коштоо."],
    projects: ["Кыргызстандын инвестициялык долбоорлору — каталог | IACA", "Кыргызстандын {n} инвестициялык долбоору: энергетика, айыл чарба, туризм, өнөр жай жана логистика. Тармак, аймак жана инвестиция көлөмү боюнча чыпкалар."],
    investors: ["Кыргызстанга инвестиция: мүмкүнчүлүктөр | IACA", "Чет элдик инвесторлор үчүн Кыргызстандын инвестициялык мүмкүнчүлүктөрү: тармактар, долбоорлор, бүтүмдөрдү даярдоо жана сүйлөшүүлөр."],
    entrepreneurs: ["Долбоорлорго инвестиция тартуу — Кыргызстан | IACA", "Кыргызстандагы бизнес-долбоорлорду инвестиция тартууга даярдоо: долбоордун паспорту, каржылык модель, презентация жана инвестор издөө."],
    services: ["Кыргызстанда инвесторлорду коштоо кызматтары | IACA", "IACA кызматтары: Кыргызстандагы жана Борбордук Азиядагы инвесторлорду жана инвестициялык долбоорлорду коштоо."],
    media: ["Борбордук Азиядагы инвестициялар: жаңылыктар | IACA", "Кыргызстандагы жана Борбордук Азиядагы инвестициялар боюнча IACAнын жаңылыктары жана талдоолору."],
    contacts: ["Байланыш — IACA, Борбордук Азиянын инвестициялык альянсы", "Кыргызстандагы инвестициялык долбоорду талкуулоо же презентация суроо үчүн IACA менен байланышыңыз."],
    privacy: ["Купуялык саясаты | IACA", "IACA iacainvest.com аркылуу жөнөтүлгөн жеке маалыматтарды кантип иштетет жана коргойт."],
    project: ["{title} — инвестициялык долбоор, {place} | IACA", "{title} — Кыргызстандагы инвестициялык долбоор. Тармак: {sector}. Аймак: {place}. Инвестиция көлөмү: {amount}. № {id}. {summary}"],
    projectShort: "{title} — инвестициялык долбоор | IACA",
    home_crumb: "Башкы бет", projects_crumb: "Инвестициялык долбоорлор", related: "«{sector}» тармагындагы башка долбоорлор", tbd: "такталууда",
    notFound: ["Барак табылган жок", "Мындай барак жок. Дарек өзгөргөн же долбоор жарыяланбай калган болушу мүмкүн.", "Башкы бетке", "Бардык инвестициялык долбоорлор"],
    country: "Кыргызстан",
  },
  ar: {
    home: ["الاستثمار في قيرغيزستان وآسيا الوسطى — IACA", "IACA، تحالف الاستثمار في آسيا الوسطى: مشاريع استثمارية في قيرغيزستان، جذب الاستثمارات ودعم المستثمرين — دليل المشاريع والتقييم والمفاوضات."],
    projects: ["دليل المشاريع الاستثمارية في قيرغيزستان | IACA", "{n} مشروعًا استثماريًا في قيرغيزستان: الطاقة والزراعة والسياحة والصناعة والخدمات اللوجستية. تصفية حسب القطاع والمنطقة وحجم الاستثمار."],
    investors: ["الاستثمار في قيرغيزستان: فرص للمستثمرين | IACA", "فرص الاستثمار في قيرغيزستان للمستثمرين الأجانب: القطاعات والمشاريع وإعداد الصفقات ودعم المفاوضات. شريكك المحلي IACA."],
    entrepreneurs: ["جذب الاستثمارات لمشاريع قيرغيزستان | IACA", "إعداد مشاريع الأعمال في قيرغيزستان لجذب الاستثمار: جواز المشروع، النموذج المالي، العرض التقديمي، البحث عن مستثمر والمفاوضات."],
    services: ["خدمات دعم المستثمرين في قيرغيزستان | IACA", "خدمات IACA: دعم المستثمرين والمشاريع الاستثمارية في قيرغيزستان وآسيا الوسطى — التحليل والوثائق والمفاوضات ومراحل المشروع."],
    media: ["أخبار وتحليلات الاستثمار في آسيا الوسطى | IACA", "أخبار وتحليلات IACA حول الاستثمار في قيرغيزستان وآسيا الوسطى: المشاريع والقطاعات ومناخ الاستثمار."],
    contacts: ["اتصل بـ IACA — تحالف الاستثمار في آسيا الوسطى", "تواصل مع IACA لمناقشة مشروع استثماري في قيرغيزستان أو طلب عرض تقديمي أو استشارة استثمارية."],
    privacy: ["سياسة الخصوصية | IACA", "كيف تعالج IACA البيانات الشخصية المرسلة عبر iacainvest.com وتحميها."],
    project: ["{title} — مشروع استثماري في {place} | IACA", "{title}: فرصة استثمارية في قيرغيزستان. القطاع: {sector}. المنطقة: {place}. حجم الاستثمار: {amount}. الرقم {id}. {summary}"],
    projectShort: "{title} — مشروع استثماري | IACA",
    home_crumb: "الرئيسية", projects_crumb: "المشاريع الاستثمارية", related: "مشاريع أخرى في قطاع {sector}", tbd: "قيد التحديد",
    notFound: ["الصفحة غير موجودة", "هذه الصفحة غير موجودة. ربما تغيّر العنوان أو لم يعد المشروع منشورًا.", "الصفحة الرئيسية", "جميع المشاريع الاستثمارية"],
    country: "قيرغيزستان",
  },
};
// Landing pages for one sector or one region of the catalog (indexable, own title and heading).
const SEO_LANDING = {
  ru: { sector: ["{label}: инвестиционные проекты Кыргызстана | IACA", "{label} — инвестиционные проекты в Кыргызстане: {n} проектов с описанием, суммой инвестиций и регионом. Обсудите участие с IACA.", "{label}: инвестиционные проекты"], region: ["Инвестиционные проекты: {label} | IACA", "Инвестиционные проекты, {label}: {n} проектов в разных отраслях с описанием и суммой инвестиций. Сопровождение инвесторов — IACA.", "Инвестиционные проекты: {label}"] },
  en: { sector: ["{label} Investment Projects in Kyrgyzstan | IACA", "{label} investment projects in Kyrgyzstan: {n} projects with description, investment amount and region. Discuss participation with IACA.", "{label}: investment projects"], region: ["Investment Projects in {label}, Kyrgyzstan | IACA", "Investment projects in {label}, Kyrgyzstan: {n} projects across sectors with description and investment amount. Investor support by IACA.", "Investment projects: {label}"] },
  zh: { sector: ["吉尔吉斯斯坦{label}投资项目 | IACA", "吉尔吉斯斯坦{label}投资项目：共 {n} 个项目，含项目介绍、投资额和地区。欢迎与 IACA 洽谈合作。", "{label}：投资项目"], region: ["{label}投资项目 | IACA", "{label}投资项目：共 {n} 个项目，涵盖多个行业，含项目介绍和投资额。IACA 提供投资者服务。", "投资项目：{label}"] },
  tr: { sector: ["Kırgızistan'da {label} Yatırım Projeleri | IACA", "Kırgızistan'da {label} yatırım projeleri: açıklama, yatırım tutarı ve bölge bilgisiyle {n} proje. Katılımı IACA ile görüşün.", "{label}: yatırım projeleri"], region: ["Yatırım Projeleri: {label} | IACA", "{label} yatırım projeleri: farklı sektörlerde, açıklama ve yatırım tutarıyla {n} proje. Yatırımcı desteği: IACA.", "Yatırım projeleri: {label}"] },
  ky: { sector: ["{label}: Кыргызстандын инвестициялык долбоорлору | IACA", "{label} тармагындагы Кыргызстандын инвестициялык долбоорлору: {n} долбоор, сүрөттөмөсү, инвестиция көлөмү жана аймагы менен.", "{label}: инвестициялык долбоорлор"], region: ["Инвестициялык долбоорлор: {label} | IACA", "{label}: ар кайсы тармактагы {n} инвестициялык долбоор, сүрөттөмөсү жана инвестиция көлөмү менен. IACA инвесторлорду коштойт.", "Инвестициялык долбоорлор: {label}"] },
  ar: { sector: ["مشاريع {label} الاستثمارية في قيرغيزستان | IACA", "مشاريع استثمارية في قطاع {label} في قيرغيزستان: {n} مشروعًا مع الوصف وحجم الاستثمار والمنطقة. ناقش المشاركة مع IACA.", "{label}: مشاريع استثمارية"], region: ["المشاريع الاستثمارية: {label} | IACA", "المشاريع الاستثمارية في {label}: {n} مشروعًا في قطاعات مختلفة مع الوصف وحجم الاستثمار. دعم المستثمرين من IACA.", "المشاريع الاستثمارية: {label}"] },
};
const seoFill = (tpl, values) => tpl.replace(/\{(\w+)\}/g, (_m, k) => String(values[k] ?? ""));
// Cut at a word boundary so search snippets never end mid-word.
function seoClip(text, max = 160) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const i = cut.lastIndexOf(" ");
  return (i > max * 0.6 ? cut.slice(0, i) : cut).replace(/[\s,.;:—-]+$/, "") + "…";
}
function seoPageMeta(route, lang, extra = {}) {
  const L = SEO_TEXT[lang] || SEO_TEXT.en;
  const pair = L[route || "home"];
  if (!pair) return null;
  return { title: seoFill(pair[0], extra), description: seoClip(seoFill(pair[1], extra)) };
}
function seoProjectMeta(record, lang, { sector, place, amount }) {
  const L = SEO_TEXT[lang] || SEO_TEXT.en;
  const values = { title: record.title, sector, place: place || L.country, amount: amount || L.tbd, id: record.iacaId || "", summary: record.summary || "" };
  let title = seoFill(L.project[0], values);
  if (title.length > 75) title = seoFill(L.projectShort, values);
  const description = seoClip(seoFill(L.project[1], values).replace(/\s*№\s*\.|\s*No\s*\.|ID\s*\./g, ""), 165);
  return { title, description };
}
const seoJson = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
function seoStructuredData({ origin, lang, route, canonical, title, description, crumbs = [], project = null, image = "", items = [], settings = {} }) {
  const org = {
    "@type": "Organization",
    "@id": origin + "/#organization",
    name: "Investment Alliance of Central Asia",
    alternateName: ["IACA", "Инвестиционный альянс Центральной Азии"],
    url: origin + "/" + lang,
    logo: origin + "/logo-emblem.png",
    areaServed: [{ "@type": "Country", name: "Kyrgyzstan" }, { "@type": "Place", name: "Central Asia" }],
    // Same address as the verified Google Business Profile (consistent name/address helps local search).
    address: { "@type": "PostalAddress", streetAddress: "130/2 Anarbek Bakaev St.", addressLocality: "Bishkek", postalCode: "720044", addressCountry: "KG" },
    ...(settings.contacts?.email ? { email: settings.contacts.email } : {}),
    ...(settings.contacts?.phone ? { telephone: settings.contacts.phone } : {}),
  };
  const graph = [
    org,
    {
      "@type": "WebSite",
      "@id": origin + "/#website",
      url: origin + "/" + lang,
      name: "IACA — Investment Alliance of Central Asia",
      inLanguage: lang,
      publisher: { "@id": origin + "/#organization" },
      potentialAction: { "@type": "SearchAction", target: origin + "/" + lang + "/projects?q={search_term_string}", "query-input": "required name=search_term_string" },
    },
    {
      "@type": "WebPage",
      "@id": canonical + "#webpage",
      url: canonical,
      name: title,
      description,
      inLanguage: lang,
      isPartOf: { "@id": origin + "/#website" },
      ...(image ? { primaryImageOfPage: { "@type": "ImageObject", url: image } } : {}),
      ...(project ? { about: project, mainEntity: project } : {}),
    },
  ];
  if (crumbs.length > 1)
    graph.push({ "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })) });
  if (items.length)
    graph.push({ "@type": "ItemList", name: title, numberOfItems: items.length, itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, url: it.url, name: it.name })) });
  return `<script type="application/ld+json" nonce="__NONCE_PLACEHOLDER__">${seoJson({ "@context": "https://schema.org", "@graph": graph })}</script>`;
}

function seoLanding(kind, lang, label, n) {
  const L = (SEO_LANDING[lang] || SEO_LANDING.en)[kind];
  return { title: seoFill(L[0], { label, n }), description: seoClip(seoFill(L[1], { label, n })), heading: seoFill(L[2], { label, n }) };
}
// Visitor statistics (Google tag / Google Analytics 4). Public pages only, never in the admin panel.
const ANALYTICS_ID = "G-4HL1ELVQM7"; // GA4 web stream «IACA сайт»
function analyticsHead(nonce) {
  return `<script async nonce="${nonce}" src="https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}"></script><script nonce="${nonce}">window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ANALYTICS_ID}');</script>`;
}
const ANALYTICS_PRIVACY = {
  ru: ["Статистика посещений", "Сайт использует Google Analytics (Google LLC), чтобы понимать, какие страницы и проекты интересны посетителям. Google получает технические данные о посещении (просмотренные страницы, тип устройства и браузера, примерное местоположение) и может использовать файлы cookie. Отключить сбор статистики можно в настройках браузера (блокировка cookie) или с помощью дополнения Google Analytics Opt-out."],
  en: ["Visitor statistics", "This website uses Google Analytics (Google LLC) to understand which pages and projects interest visitors. Google receives technical data about the visit (pages viewed, device and browser type, approximate location) and may use cookies. You can turn off statistics in your browser settings (block cookies) or with the Google Analytics Opt-out add-on."],
  zh: ["访问统计", "本网站使用 Google Analytics（Google LLC）了解访问者关注哪些页面和项目。Google 会收到访问的技术数据（浏览的页面、设备和浏览器类型、大致位置），并可能使用 Cookie。您可以在浏览器设置中（屏蔽 Cookie）或通过 Google Analytics Opt-out 插件关闭统计。"],
  tr: ["Ziyaret istatistikleri", "Bu web sitesi, ziyaretçilerin hangi sayfalarla ve projelerle ilgilendiğini anlamak için Google Analytics (Google LLC) kullanır. Google, ziyarete ilişkin teknik veriler (görüntülenen sayfalar, cihaz ve tarayıcı türü, yaklaşık konum) alır ve çerezler kullanabilir. İstatistikleri tarayıcı ayarlarından (çerezleri engelleyerek) veya Google Analytics Opt-out eklentisiyle kapatabilirsiniz."],
  ky: ["Келүүлөрдүн статистикасы", "Сайт келүүчүлөрдү кайсы барактар жана долбоорлор кызыктырарын түшүнүү үчүн Google Analytics (Google LLC) колдонот. Google келүү тууралуу техникалык маалыматтарды (каралган барактар, түзмөк жана браузердин түрү, болжолдуу жайгашкан жер) алат жана cookie файлдарын колдонушу мүмкүн. Статистиканы браузердин жөндөөлөрүнөн (cookie бөгөттөө) же Google Analytics Opt-out кошумчасы аркылуу өчүрсөңүз болот."],
  ar: ["إحصاءات الزيارات", "يستخدم هذا الموقع Google Analytics (شركة Google LLC) لمعرفة الصفحات والمشاريع التي تهم الزوار. تتلقى Google بيانات تقنية عن الزيارة (الصفحات التي تمت مشاهدتها، ونوع الجهاز والمتصفح، والموقع التقريبي) وقد تستخدم ملفات تعريف الارتباط. يمكنك إيقاف الإحصاءات من إعدادات المتصفح (حظر ملفات تعريف الارتباط) أو عبر إضافة Google Analytics Opt-out."],
};

// News pages: words used around a single news item.
const SEO_NEWS = {
  ru: { suffix: "Новости IACA", readMore: "Читать полностью", back: "Все новости и аналитика", crumb: "Новости и аналитика", source: "Источник", sources: "Источники", photo: "Фото", illustration: "Иллюстративное фото", related: "Проекты IACA по теме" },
  en: { suffix: "IACA News", readMore: "Read more", back: "All news and insights", crumb: "News and insights", source: "Source", sources: "Sources", photo: "Photo", illustration: "Illustrative photo", related: "Related IACA projects" },
  zh: { suffix: "IACA 新闻", readMore: "阅读全文", back: "全部新闻与分析", crumb: "新闻与分析", source: "来源", sources: "来源", photo: "图片", illustration: "示意图片", related: "相关 IACA 项目" },
  tr: { suffix: "IACA Haberleri", readMore: "Devamını oku", back: "Tüm haberler ve analizler", crumb: "Haberler ve analizler", source: "Kaynak", sources: "Kaynaklar", photo: "Fotoğraf", illustration: "Temsili fotoğraf", related: "İlgili IACA projeleri" },
  ky: { suffix: "IACA жаңылыктары", readMore: "Толук окуу", back: "Бардык жаңылыктар жана талдоолор", crumb: "Жаңылыктар жана талдоолор", source: "Булак", sources: "Булактар", photo: "Сүрөт", illustration: "Иллюстрациялык сүрөт", related: "Темага тиешелүү IACA долбоорлору" },
  ar: { suffix: "أخبار IACA", readMore: "اقرأ المزيد", back: "جميع الأخبار والتحليلات", crumb: "الأخبار والتحليلات", source: "المصدر", sources: "المصادر", photo: "الصورة", illustration: "صورة توضيحية", related: "مشاريع IACA ذات الصلة" },
};
const seoDate = (iso, lang) => {
  const d = new Date(iso || "");
  if (isNaN(d)) return "";
  try { return new Intl.DateTimeFormat({ ru: "ru-RU", ky: "ky-KG", en: "en-GB", zh: "zh-CN", tr: "tr-TR", ar: "ar" }[lang] || "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d); } catch { return d.toISOString().slice(0, 10); }
};

// Bottom of every news item: all sources (with a direct link to the original) and photo credits, small and muted.
function newsFooter(item, lang) {
  const N = SEO_NEWS[lang] || SEO_NEWS.en;
  const sources = (item.sources && item.sources.length ? item.sources : item.sourceUrl ? [{ name: item.sourceName, url: item.sourceUrl }] : []).filter((s) => s.url);
  const photos = (item.media || []).filter((m) => m.credit);
  const credit = (m) => esc(m.credit) + (m.license ? ` (${m.pageUrl ? `<a href="${esc(m.pageUrl)}" rel="noopener nofollow" target="_blank">${esc(m.license)}</a>` : esc(m.license)})` : "");
  if (!sources.length && !photos.length) return "";
  return (
    `<footer class="news-sources">` +
    (sources.length ? `<p>${esc(sources.length > 1 ? N.sources : N.source)}: ${sources.map((s) => `<a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name || s.url)}</a>`).join(", ")}</p>` : "") +
    (photos.length ? `<p>${esc(N.photo)}: ${[...new Map(photos.map((m) => [m.credit + m.license, m])).values()].map(credit).join(", ")}</p>` : "") +
    `</footer>`
  );
}
