// Fixed project classification lists used by the catalog filters and the CMS.
const projectRegions = [
  ["batken", { ru: "Баткенская область", ky: "Баткен облусу", en: "Batken Region", zh: "巴特肯州", tr: "Batken Bölgesi", ar: "إقليم باتكين" }],
  ["jalal-abad", { ru: "Джалал-Абадская область", ky: "Жалал-Абад облусу", en: "Jalal-Abad Region", zh: "贾拉拉巴德州", tr: "Celalabad Bölgesi", ar: "إقليم جلال آباد" }],
  ["issyk-kul", { ru: "Иссык-Кульская область", ky: "Ысык-Көл облусу", en: "Issyk-Kul Region", zh: "伊塞克湖州", tr: "Issık Göl Bölgesi", ar: "إقليم إيسيك كول" }],
  ["naryn", { ru: "Нарынская область", ky: "Нарын облусу", en: "Naryn Region", zh: "纳伦州", tr: "Narın Bölgesi", ar: "إقليم نارين" }],
  ["osh-region", { ru: "Ошская область", ky: "Ош облусу", en: "Osh Region", zh: "奥什州", tr: "Oş Bölgesi", ar: "إقليم أوش" }],
  ["talas", { ru: "Таласская область", ky: "Талас облусу", en: "Talas Region", zh: "塔拉斯州", tr: "Talas Bölgesi", ar: "إقليم تالاس" }],
  ["chui", { ru: "Чуйская область", ky: "Чүй облусу", en: "Chui Region", zh: "楚河州", tr: "Çüy Bölgesi", ar: "إقليم تشوي" }],
  ["bishkek", { ru: "Бишкек", ky: "Бишкек шаары", en: "Bishkek", zh: "比什凯克市", tr: "Bişkek", ar: "بيشكيك" }],
  ["osh-city", { ru: "Ош", ky: "Ош шаары", en: "Osh (city)", zh: "奥什市", tr: "Oş (şehir)", ar: "مدينة أوش" }],
];
const projectInitiatorTypes = [
  ["state", { ru: "Государственный орган", ky: "Мамлекеттик орган", en: "Government body", zh: "国家机关", tr: "Devlet kurumu", ar: "جهة حكومية" }],
  ["municipal", { ru: "Орган местного самоуправления", ky: "Жергиликтүү өз алдынча башкаруу органы", en: "Local self-government body", zh: "地方自治机关", tr: "Yerel yönetim kurumu", ar: "هيئة حكم محلي" }],
  ["company", { ru: "Частная компания", ky: "Жеке компания", en: "Private company", zh: "私营公司", tr: "Özel şirket", ar: "شركة خاصة" }],
  ["entrepreneur", { ru: "Индивидуальный предприниматель", ky: "Жеке ишкер", en: "Individual entrepreneur", zh: "个体工商户", tr: "Bireysel girişimci", ar: "رائد أعمال فردي" }],
  ["ppp", { ru: "Государственно-частное партнёрство", ky: "Мамлекеттик-жеке өнөктөштүк", en: "Public-private partnership", zh: "政府和社会资本合作", tr: "Kamu-özel ortaklığı", ar: "شراكة بين القطاعين العام والخاص" }],
  ["other", { ru: "Другие инициаторы", ky: "Башка демилгечилер", en: "Other initiators", zh: "其他发起方", tr: "Diğer girişimciler", ar: "جهات مبادرة أخرى" }],
];
// Drive database industry names (Russian, as used in Google Drive folders) → site sector ids.
const projectIndustrySectors = {
  "Сельское хозяйство и животноводство": "agriculture",
  "Пищевая и перерабатывающая промышленность": "food",
  "Промышленность и производство": "industry",
  "Лёгкая и текстильная промышленность": "textile",
  "Строительство и недвижимость": "construction",
  "Производство строительных материалов": "materials",
  "Туризм и гостиничный бизнес": "tourism",
  "Энергетика и возобновляемые источники энергии": "energy",
  "Горнодобывающая промышленность и недропользование": "mining",
  "Транспорт и логистика": "logistics",
  "Торговля и услуги": "trade",
  "Информационные технологии и цифровизация": "technology",
  "Телекоммуникации": "telecom",
  "Здравоохранение и фармацевтика": "health",
  "Образование и наука": "education",
  "Инфраструктура и ЖКХ": "infrastructure",
  "Экология и переработка отходов": "ecology",
  "Финансы и банковский сектор": "finance",
  "Спорт и развлечения": "sport",
  "Другие отрасли": "other",
};
const classLabel = (list, id, lang) => {
  const item = list.find(([key]) => key === id);
  return item ? item[1][lang] || item[1].en : "";
};
