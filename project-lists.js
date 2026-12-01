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
];
const classLabel = (list, id, lang) => {
  const item = list.find(([key]) => key === id);
  return item ? item[1][lang] || item[1].en : "";
};
