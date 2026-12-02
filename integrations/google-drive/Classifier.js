/**
 * IACA project document classifier.
 * Pure JavaScript: runs both in Google Apps Script (as Classifier.gs) and in Node tests.
 * It only reports what is written in the document; anything it cannot find is listed in `missing`
 * so the file goes to "06. Требуют проверки" instead of being guessed.
 */
var IACA_INDUSTRIES = [
  ["Сельское хозяйство и животноводство", ["сельск", "агро", "фермер", "теплиц", "животновод", "скотовод", "птицефабр", "птицевод", "посев", "урожа", "садоводств", "орошени", "ирригац", "пастбищ", "поголов"]],
  ["Пищевая и перерабатывающая промышленность", ["пищев", "молочн", "мясокомбинат", "мясн", "консерв", "хлебо", "кондитер", "напитк", "переработк сельхоз", "переработки сельхоз", "мукомол", "сыровар", "перерабатывающ"]],
  ["Промышленность и производство", ["завод", "фабрик", "цех ", "промышленн", "производственн", "выпуск продукц", "производство продукц", "станк", "литейн", "машиностро"]],
  ["Лёгкая и текстильная промышленность", ["текстил", "швейн", "трикотаж", "пряж", "ткан", "одежд", "кожевен", "обувн", "лёгкой промышлен", "легкой промышлен"]],
  ["Строительство и недвижимость", ["жилой комплекс", "жилого комплекса", "недвижимост", "застройк", "бизнес-центр", "квартир", "девелоп", "многоэтажн"]],
  ["Производство строительных материалов", ["строительных материал", "стройматериал", "цемент", "кирпич", "бетон", "тротуарн", "бордюр", "гипс", "щебен", "железобетон"]],
  ["Туризм и гостиничный бизнес", ["туризм", "туристи", "курорт", "отел", "гостиниц", "лыжн", "горнолыж", "санатор", "глэмпинг", "шале"]],
  ["Энергетика и возобновляемые источники энергии", ["гэс", "электростанц", "гидроэнерг", "мвт", "солнечн", "ветров", "возобновляем", "энергоблок", "выработк", "квт·ч", "квт/ч"]],
  ["Горнодобывающая промышленность и недропользование", ["месторожден", "рудник", "добыч", "золот", "угол", "полезных ископаем", "горнодоб", "обогатительн", "недропольз", "лиценз на разработ"]],
  ["Транспорт и логистика", ["железн", "логистик", "перевозк", "грузо", "складск", "транспорт", "терминал", "автодорог", "аэропорт", "локомотив", "вагон"]],
  ["Торговля и услуги", ["торгов", "ритейл", "магазин", "супермаркет", "сфера услуг", "сервисн"]],
  ["Информационные технологии и цифровизация", ["информационн", "цифров", "программн", "дата-центр", "стартап", "it-", "ит-", "искусственн", "автоматизац"]],
  ["Телекоммуникации", ["телеком", "связи", "оптоволок", "мобильн", "интернет-провайд", "базовых станц", "широкополос"]],
  ["Здравоохранение и фармацевтика", ["больниц", "клиник", "медицин", "здравоохран", "диагностическ", "фармацевт", "лекарств"]],
  ["Образование и наука", ["школ", "университет", "образовательн", "обучени", "колледж", "детский сад", "научн", "исследовательск"]],
  ["Инфраструктура и ЖКХ", ["инфраструктур", "водоснабжени", "канализац", "водоотведени", "мост", "тоннел", "дорожн", "теплоснабжени", "жкх", "коммунальн"]],
  ["Экология и переработка отходов", ["отход", "мусор", "утилизац", "вторсыр", "экологическ", "очистн"]],
  ["Финансы и банковский сектор", ["банк", "микрокредит", "микрофинанс", "страхован", "лизинг", "инвестиционный фонд"]],
  ["Спорт и развлечения", ["спорт", "стадион", "фитнес", "развлекат", "аквапарк", "ледов", "кинотеатр", "парк аттракцион"]],
];
var IACA_OTHER_INDUSTRY = "Другие отрасли";

var IACA_REGIONS = [
  ["Бишкек", "bishkek", ["бишкек"]],
  ["Ош", "osh-city", ["г. ош", "г.ош", "городе ош", "город ош", "города ош", "мэрия ош"]],
  ["Чуйская область", "chui", ["чуйск", "чүй", "токмок", "кант ", "кара-балт", "кемин", "сокулук", "аламедин", "жайыл", "панфилов", "московский район", "иссык-атинск", "чуйская долин"]],
  ["Ошская область", "osh-region", ["ошской", "ошская", "ошскую", "кара-суу", "узген", "өзгөн", "ноокат", "алайск", "чон-алай", "араван", "кара-кулдж", "кара-кульдж", "ак-буур", "папан"]],
  ["Баткенская область", "batken", ["баткен", "лейлек", "кадамжай", "сулюкт", "кызыл-кия", "исфан"]],
  ["Джалал-Абадская область", "jalal-abad", ["джалал-абад", "жалал-абад", "чаткал", "токтогул", "таш-кумыр", "кара-куль", "майлуу-суу", "сузак", "аксыйск", "ала-бук", "тогуз-торо", "ноокен", "базар-коргон", "каныш-кыя", "сары-челек"]],
  ["Иссык-Кульская область", "issyk-kul", ["иссык-куль", "ысык-көл", "балыкчы", "каракол", "чолпон-ат", "тюп", "джети-огуз", "жети-өгүз", "тонск", "бостери"]],
  ["Нарынская область", "naryn", ["нарынск", "нарын ", "кочкор", "ат-баш", "ак-талаа", "жумгал", "торугарт"]],
  ["Таласская область", "talas", ["таласск", "талас ", "кара-буур", "бакай-ат", "манасск"]],
];
var IACA_INTERREGIONAL = "Межрегиональные проекты";

var IACA_AMOUNT_CATEGORIES = [
  [100000, "До 100 000 USD"],
  [500000, "Свыше 100 000 до 500 000 USD"],
  [1000000, "Свыше 500 000 до 1 000 000 USD"],
  [10000000, "Свыше 1 000 000 до 10 000 000 USD"],
  [Infinity, "Свыше 10 000 000 USD"],
];
var IACA_AMOUNT_UNKNOWN = "Сумма не указана";

var IACA_INITIATOR_CATEGORIES = {
  state: "Государственные проекты",
  municipal: "Муниципальные проекты",
  company: "Частные проекты",
  entrepreneur: "Частные проекты",
  ppp: "Государственно-частное партнёрство (ГЧП)",
  other: "Другие проекты",
};

function iacaNormalizeText(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(/[   ]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function iacaLines(text) {
  return text
    .split("\n")
    .map(function (l) {
      return l.trim();
    })
    .filter(Boolean);
}

/** Value written after a label ("Метка: значение"), or on the following line(s). */
function iacaLabeled(lines, labels) {
  for (var i = 0; i < lines.length; i++) {
    for (var j = 0; j < labels.length; j++) {
      var re = new RegExp("^" + labels[j] + "\\s*[:：\\-–—]\\s*(.*)$", "i");
      var m = lines[i].match(re);
      if (m) {
        var value = m[1].trim();
        var k = i + 1;
        while (!value && k < lines.length && k <= i + 2) value = lines[k++];
        if (value) return value.replace(/[.;]\s*$/, "").trim();
      }
    }
  }
  return "";
}

function iacaSentenceCase(text) {
  var words = String(text).split(/(\s+)/);
  var out = words.map(function (w, i) {
    if (/^\s+$/.test(w)) return w;
    var bare = w.replace(/[«»"()\[\],.:;!?]/g, "");
    if (IACA_ABBREVIATIONS.indexOf(bare.toUpperCase()) !== -1) return w.toUpperCase();
    var lower = w.toLocaleLowerCase("ru");
    // Hyphenated words in project titles are place names (Ак-Буура, Иссык-Куль); Latin words are brand names.
    if (/[a-zа-яё]-[a-zа-яё]/i.test(bare) || /^[«"(]?[a-z]/i.test(lower))
      return lower.replace(/(^|[-«"(])([a-zа-яёөүң])/g, function (m, p, c) {
        return p + c.toLocaleUpperCase("ru");
      });
    if (/^«/.test(w)) return lower.replace(/^«(.)/, function (m, c) {
      return "«" + c.toLocaleUpperCase("ru");
    });
    return lower;
  });
  var joined = out.join("");
  return joined.charAt(0).toLocaleUpperCase("ru") + joined.slice(1);
}

var IACA_HEADER_NOISE = /(национальное агентство|по инвестициям|при президенте|кыргызской республики|^кыргызская республика$|^кыргызстан$|^kyrgyzstan$|^project$)/i;
var IACA_ABBREVIATIONS = ["ГЭС", "МГЭС", "ТЭЦ", "ТЭС", "СЭС", "ВЭС", "ГЧП", "ВИЭ", "СЭЗ", "ЖК", "IT", "ИТ", "ТЭО", "КР", "ЕАЭС", "ВТО", "США"];

function iacaTitle(lines) {
  var labeled = iacaLabeled(lines, ["Название проекта", "Наименование проекта", "Проект"]);
  if (labeled && labeled.length <= 200) return { value: labeled, confident: true };
  // Investment passports start with the project name in capital letters.
  var collected = [];
  for (var i = 0; i < Math.min(lines.length, 25); i++) {
    var line = lines[i];
    if (/^(наименование|краткое описание|описание|инициатор)/i.test(line)) break;
    var letters = line.replace(/[^A-Za-zА-Яа-яЁёӨөҮүҢң]/g, "");
    var isUpper = letters.length >= 3 && letters === letters.toUpperCase();
    if (isUpper && !IACA_HEADER_NOISE.test(line) && !/^(ГП|ОАО|ОсОО|ООО|ЗАО|АО|ИП)(?=[\s«"]|$)/.test(line)) collected.push(line);
    else if (collected.length) break;
  }
  if (collected.length) {
    var joined = collected.join(" ").replace(/\s+/g, " ").trim();
    if (joined.length >= 8 && joined.length <= 200) return { value: iacaSentenceCase(joined), confident: true };
  }
  return { value: "", confident: false };
}

function iacaInitiator(text, lines) {
  var name = iacaLabeled(lines, [
    "Наименование предприятия",
    "Наименование инициатора",
    "Инициатор проекта",
    "Инициатор",
    "Заявитель",
    "Наименование компании",
  ]);
  var lowerName = name.toLocaleLowerCase("ru");
  var lower = text.toLocaleLowerCase("ru");
  var type = "";
  if (/(механизм|форм[аы]|в рамках|на условиях)[^.\n]{0,40}(гчп|государственно-частного партн)/i.test(text)) type = "ppp";
  else if (/(мэри|айыл окмот|муниципальн|органы? местного самоуправления|городская администрац)/i.test(lowerName)) type = "municipal";
  else if (
    /^((гп|гу|гк|го)(?=[\s«"]|$)|министерств|государственн|национальн|агентств|государственная служба|фонд)/i.test(lowerName) ||
    /государственное предприятие/i.test(lowerName) ||
    (name && /100\s?%\s*акций[^.\n]{0,120}(государств|национальн[а-я]* (энергетическ|холдинг)|фонд[а-я]* по управлению)/i.test(lower))
  )
    type = "state";
  else if (/^(ип|индивидуальный предприниматель)(?=[\s«"]|$)/i.test(lowerName)) type = "entrepreneur";
  else if (/^(осоо|ооо|зао|оао|ао|чп|llc|ltd|ojsc|cjsc)(?=[\s«"]|$)/i.test(lowerName) || /частн/i.test(lowerName)) type = "company";
  return { name: name, type: type };
}

function iacaParseNumber(raw) {
  var cleaned = String(raw).replace(/\s/g, "");
  if (/,\d{1,2}$/.test(cleaned)) cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  else cleaned = cleaned.replace(/[,]/g, "");
  if (/\.\d{3}(\.|$)/.test(cleaned)) cleaned = cleaned.replace(/\./g, "");
  return parseFloat(cleaned);
}

function iacaAmount(text, rates) {
  rates = rates || {};
  var eurUsd = Number(rates.EUR_USD) || 1.086;
  var kgsPerUsd = Number(rates.KGS_PER_USD) || 87.5;
  var patterns = [
    /(?:сумма|объ[её]м)\s+(?:необходимых\s+|предварительный\s+объ[её]м\s+)?инвестиций/i,
    /предварительный\s+объ[её]м\s+инвестиций/i,
    /стоимость\s+проекта/i,
    /требуемые\s+инвестиции/i,
    /общая\s+сумма/i,
  ];
  var number = "((?:\\d{1,3}(?:[ \\u00a0]\\d{3})+|\\d+)(?:[.,]\\d+)?)";
  var valueRe = new RegExp(
    "^[^\\d$€]{0,40}?([$€])?\\s*" + number + "(?:\\s*[-–]\\s*" + number + ")?\\s*(млрд|млн|тыс)?\\.?\\s*(долл[а-я.]*\\s*сша|долл[а-я.]*|usd|\\$|евро|eur|€|сом[а-я]*|kgs)?",
    "i"
  );
  for (var p = 0; p < patterns.length; p++) {
    var re = new RegExp(patterns[p].source, "gi");
    var m;
    while ((m = re.exec(text))) {
      var tail = text.slice(m.index + m[0].length, m.index + m[0].length + 90).replace(/\n/g, " ");
      var v = tail.match(valueRe);
      if (!v) continue;
      var low = iacaParseNumber(v[2]);
      var high = v[3] ? iacaParseNumber(v[3]) : low;
      if (!isFinite(high) || high <= 0) continue;
      var unit = (v[4] || "").toLowerCase();
      var mult = unit === "млрд" ? 1e9 : unit === "млн" ? 1e6 : unit === "тыс" ? 1e3 : 1;
      var cur = ((v[1] || "") + (v[5] || "")).toLowerCase();
      var currency = /€|евро|eur/.test(cur) ? "EUR" : /сом|kgs/.test(cur) ? "KGS" : /\$|долл|usd/.test(cur) ? "USD" : "";
      if (!currency) continue;
      var amount = high * mult;
      if (amount < 1000) continue;
      var usd = currency === "EUR" ? amount * eurUsd : currency === "KGS" ? amount / kgsPerUsd : amount;
      var note = "";
      if (currency !== "USD") note = "Пересчитано из " + currency + (currency === "EUR" ? " по курсу " + eurUsd : " по курсу " + kgsPerUsd + " сом/$");
      if (v[3]) note = (note ? note + "; " : "") + "в документе диапазон, взята верхняя граница";
      return { usd: Math.round(usd), source: v[0].replace(/^[^\d$€]*/, "").trim(), note: note };
    }
  }
  return { usd: 0, source: "", note: "" };
}

function iacaAmountCategory(usd) {
  if (!(usd > 0)) return IACA_AMOUNT_UNKNOWN;
  for (var i = 0; i < IACA_AMOUNT_CATEGORIES.length; i++) if (usd <= IACA_AMOUNT_CATEGORIES[i][0]) return IACA_AMOUNT_CATEGORIES[i][1];
  return IACA_AMOUNT_CATEGORIES[IACA_AMOUNT_CATEGORIES.length - 1][1];
}

function iacaCount(haystack, needle) {
  var n = 0,
    i = 0;
  while ((i = haystack.indexOf(needle, i)) !== -1) {
    n++;
    i += needle.length;
  }
  return n;
}

function iacaRegion(text, lines) {
  var labeled = iacaLabeled(lines, ["Регион", "Местоположение", "Место реализации", "Расположение", "Область"]);
  var body = lines
    .filter(function (l) {
      return !/(юридический адрес|адрес:|ул\.|улица|тел\.|телефон|e-mail|email)/i.test(l);
    })
    .join("\n")
    .toLocaleLowerCase("ru");
  var scores = IACA_REGIONS.map(function (r) {
    var s = 0;
    r[2].forEach(function (k) {
      s += Math.min(iacaCount(body, k), 6);
    });
    if (labeled) r[2].forEach(function (k) {
      if ((labeled.toLocaleLowerCase("ru") + " ").indexOf(k) !== -1) s += 20;
    });
    return { name: r[0], id: r[1], score: s };
  });
  // Ош (city) and Ошская область share words; the oblast wins when both are present.
  var osh = scores[1],
    oshRegion = scores[3];
  if (osh.score && oshRegion.score >= osh.score) osh.score = 0;
  scores.sort(function (a, b) {
    return b.score - a.score;
  });
  var top = scores[0];
  if (!top.score || top.score < 2) return { category: "", id: "", locality: labeled, scores: scores };
  var strong = scores.filter(function (s) {
    return s.score >= Math.max(3, top.score * 0.4);
  });
  if (strong.length > 1 && !(labeled && top.score >= 20))
    return { category: IACA_INTERREGIONAL, id: top.id, locality: labeled, scores: scores };
  return { category: top.name, id: top.id, locality: labeled, scores: scores };
}

function iacaIndustry(text, title) {
  var lowerTitle = String(title || "").toLocaleLowerCase("ru");
  var lower = text.toLocaleLowerCase("ru");
  var scores = IACA_INDUSTRIES.map(function (ind) {
    var s = 0;
    ind[1].forEach(function (k) {
      s += Math.min(iacaCount(lower, k), 8) + 6 * Math.min(iacaCount(lowerTitle, k), 1);
    });
    return { name: ind[0], score: s };
  });
  scores.sort(function (a, b) {
    return b.score - a.score;
  });
  var top = scores[0],
    second = scores[1];
  if (top.score < 4) return { name: "", scores: scores };
  if (second.score && top.score < second.score * 1.25) return { name: "", scores: scores, ambiguous: [top.name, second.name] };
  return { name: top.name, scores: scores };
}

function iacaSummary(lines) {
  var labeled = iacaLabeled(lines, ["Краткое описание проекта", "Краткое описание", "Описание проекта", "О проекте"]);
  var idx = -1;
  for (var i = 0; i < lines.length; i++)
    if (/^(краткое описание проекта|краткое описание|описание проекта)\s*[:：]?\s*$/i.test(lines[i]) || (labeled && lines[i].indexOf(labeled) !== -1)) {
      idx = i;
      break;
    }
  var parts = [];
  if (idx >= 0) {
    for (var j = idx; j < lines.length && parts.join(" ").length < 600; j++) {
      var l = lines[j].replace(/^(краткое описание проекта|краткое описание|описание проекта)\s*[:：]?\s*/i, "");
      if (!l) continue;
      if (j > idx && /^[А-ЯЁA-Z\s]{6,}$/.test(l)) break;
      if (/^(описание инициатора|наименование|стоимость проекта|сумма инвестиций)/i.test(l)) break;
      parts.push(l);
    }
  }
  if (!parts.length) {
    var prose = lines
      .filter(function (l) {
        var letters = l.replace(/[^A-Za-zА-Яа-яЁё]/g, "");
        return letters.length >= 3 && letters !== letters.toUpperCase();
      })
      .join(" ")
      .replace(/(\S)- (\S)/g, "$1$2");
    var first = prose.match(/[А-ЯЁA-Z][^.!?]{60,}[.!?]/);
    if (first) parts = [prose.slice(prose.indexOf(first[0]))];
  }
  var textOut = parts.join(" ").replace(/\s+/g, " ").replace(/(\S)- (\S)/g, "$1$2").trim();
  if (!textOut) return "";
  if (textOut.length <= 400) return textOut;
  var cut = textOut.slice(0, 400);
  var end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return end > 150 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

/** Main entry point: analyse extracted document text. */
function iacaAnalyze(rawText, rates) {
  var text = iacaNormalizeText(rawText);
  var lines = iacaLines(text);
  var missing = [];
  var notes = [];
  var title = iacaTitle(lines);
  if (!title.value) missing.push("название проекта");
  var initiator = iacaInitiator(text, lines);
  if (!initiator.type) missing.push(initiator.name ? "тип инициатора («" + initiator.name + "»)" : "инициатор");
  var amount = iacaAmount(text, rates);
  if (!amount.usd) missing.push("сумма инвестиций");
  if (amount.note) notes.push(amount.note);
  var region = iacaRegion(text, lines);
  if (!region.category) missing.push("регион");
  var industry = iacaIndustry(text, title.value);
  if (!industry.name) missing.push(industry.ambiguous ? "отрасль (подходят: " + industry.ambiguous.join(", ") + ")" : "отрасль");
  if (text.length < 200) missing.push("текст документа не распознан");
  return {
    title: title.value,
    initiatorName: initiator.name,
    initiatorType: initiator.type,
    initiatorCategory: initiator.type ? IACA_INITIATOR_CATEGORIES[initiator.type] : "",
    amountUSD: amount.usd,
    amountSource: amount.source,
    amountCategory: iacaAmountCategory(amount.usd),
    regionCategory: region.category,
    regionId: region.id,
    locality: region.locality,
    industry: industry.name,
    summary: iacaSummary(lines),
    missing: missing,
    notes: notes,
  };
}

/** Similarity of two project titles (0..1), used for duplicate / new-version detection. */
function iacaTitleSimilarity(a, b) {
  var words = function (s) {
    return String(s || "")
      .toLocaleLowerCase("ru")
      .replace(/[^a-zа-яёөүң0-9\s]/g, " ")
      .split(/\s+/)
      .filter(function (w) {
        return w.length > 2;
      })
      .map(function (w) {
        return w.slice(0, 6);
      });
  };
  var A = words(a),
    B = words(b);
  if (!A.length || !B.length) return 0;
  var setB = {};
  B.forEach(function (w) {
    setB[w] = true;
  });
  var common = A.filter(function (w) {
    return setB[w];
  }).length;
  return (2 * common) / (A.length + B.length);
}

if (typeof module !== "undefined") module.exports = { iacaAnalyze: iacaAnalyze, iacaTitleSimilarity: iacaTitleSimilarity, iacaAmountCategory: iacaAmountCategory, IACA_INDUSTRIES: IACA_INDUSTRIES, IACA_REGIONS: IACA_REGIONS };
