/**
 * IACA — automatic processing of investment project documents in Google Drive.
 * Runs inside Google Apps Script under the owner's account (see README.md):
 *   iacaRun     — every 5 minutes: inbox queue, reviewed rows, site status sync, site data export;
 *   iacaBackup  — daily: copy of the registry and of the site data.
 * Requires the advanced service "Drive API" (v3) — declared in appsscript.json.
 */
var IACA_ROOT_DEFAULT = "1H9GYvkxyqgAvRabh3Hd5OeEAc_Kg2-R5";
var IACA_SITE_URL_DEFAULT = "https://iacainvest.com/api/integrations/drive/projects";
var IACA_FOLDERS = {
  inbox: "00. Входящие — новые проекты",
  originals: "01. Оригиналы инвестиционных проектов",
  byInitiator: "02. По инициатору",
  byAmount: "03. По сумме инвестиций",
  byRegion: "04. По регионам",
  byIndustry: "05. По отраслям",
  review: "06. Требуют проверки",
  duplicates: "07. Дубликаты",
  archive: "08. Архив проектов",
  site: "09. Данные для сайта",
};
var IACA_REGISTRY_NAME = "IACA — Единый реестр проектов";
var IACA_COLUMNS = [
  "№", "Идентификатор", "Название проекта", "Инициатор", "Тип инициатора", "Отрасль", "Регион",
  "Район или населённый пункт", "Сумма инвестиций (USD)", "Категория по сумме", "Краткое описание",
  "Статус проекта", "Ссылка на оригинал", "Статус публикации на сайте", "Дата обновления", "Примечание",
  "Причина проверки", "Версия", "ID файла", "Контрольная сумма (MD5)",
];
var IACA_STATUS = {
  done: "Обработан",
  review: "Требует проверки",
  reviewed: "Проверено — обработать",
  resort: "Изменено — пересортировать",
  duplicate: "Дубликат",
  error: "Ошибка",
};
var IACA_SITE_STATUS = { pending: "Ожидает публикации", published: "Опубликован", failed: "Ошибка отправки", off: "Не отправлено" };
var IACA_REGION_NAMES = IACA_REGIONS.map(function (r) { return r[0]; }).concat([IACA_INTERREGIONAL, "Регион не указан"]);
var IACA_MAX_RUN_MS = 4.5 * 60 * 1000;
var IACA_MAX_ATTEMPTS = 3;

/* ---------- configuration ---------- */
function iacaProps() {
  return PropertiesService.getScriptProperties();
}
function iacaConfig() {
  var p = iacaProps().getProperties();
  return {
    rootId: p.ROOT_FOLDER_ID || IACA_ROOT_DEFAULT,
    siteUrl: p.SITE_URL || IACA_SITE_URL_DEFAULT,
    siteSecret: p.SITE_SECRET || "",
    notifyEmail: p.NOTIFY_EMAIL || Session.getEffectiveUser().getEmail(),
    rates: { EUR_USD: Number(p.EUR_USD) || 1.086, KGS_PER_USD: Number(p.KGS_PER_USD) || 87.5 },
  };
}

/* ---------- one-time setup (run manually once) ---------- */
function setup() {
  var cfg = iacaConfig();
  var props = iacaProps();
  if (!props.getProperty("ROOT_FOLDER_ID")) props.setProperty("ROOT_FOLDER_ID", cfg.rootId);
  if (!props.getProperty("NOTIFY_EMAIL")) props.setProperty("NOTIFY_EMAIL", cfg.notifyEmail);
  Object.keys(IACA_FOLDERS).forEach(function (k) { iacaFolder(k); });
  iacaServiceFolder();
  var folders = iacaCreateAllFolders(Date.now());
  Logger.log("Папки категорий: создано " + folders.created + ", уже было " + folders.existing + ".");
  var sheet = iacaRegistrySheet();
  iacaLogSheet();
  iacaApplySheetRules(sheet);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (["iacaRun", "iacaBackup"].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("iacaRun").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("iacaBackup").timeBased().everyDays(1).atHour(3).create();
  var secret = props.getProperty("SITE_SECRET");
  if (!secret) {
    secret = (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
    props.setProperty("SITE_SECRET", secret);
  }
  Logger.log("Готово. Обработка запускается каждые 5 минут, резервная копия — ежедневно в 03:00.");
  Logger.log("Ключ для сайта (добавьте его в Cloudflare как секрет DRIVE_SYNC_SECRET): " + secret);
  iacaLog("Настройка", "", "", "OK", "Триггеры и папки проверены");
}

/* ---------- folders ---------- */
function iacaRoot() {
  return DriveApp.getFolderById(iacaConfig().rootId);
}
function iacaChild(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function iacaFolder(key) {
  var cache = iacaFolder.cache || (iacaFolder.cache = {});
  if (!cache[key]) cache[key] = iacaChild(iacaRoot(), IACA_FOLDERS[key]);
  return cache[key];
}
function iacaServiceFolder() {
  return iacaChild(iacaFolder("site"), "_служебные файлы");
}
var IACA_INDUSTRY_NAMES = IACA_INDUSTRIES.map(function (i) { return i[0]; }).concat([IACA_OTHER_INDUSTRY]);
var IACA_SECTION_CATEGORIES = {
  byInitiator: ["Государственные проекты", "Муниципальные проекты", "Частные проекты", "Государственно-частное партнёрство (ГЧП)", "Другие проекты"],
  byAmount: IACA_AMOUNT_CATEGORIES.map(function (c) { return c[1]; }).concat([IACA_AMOUNT_UNKNOWN]),
  byRegion: IACA_REGION_NAMES,
  byIndustry: IACA_INDUSTRY_NAMES,
};
/** Creates every category folder of the four filter sections that is still missing (idempotent). */
function iacaCreateAllFolders(started) {
  var stats = { created: 0, existing: 0, complete: true };
  Object.keys(IACA_SECTION_CATEGORIES).forEach(function (section) {
    var parent = iacaFolder(section);
    var present = {};
    var it = parent.getFolders();
    while (it.hasNext()) present[it.next().getName()] = true;
    IACA_SECTION_CATEGORIES[section].forEach(function (category) {
      if (Date.now() - started > IACA_MAX_RUN_MS) { stats.complete = false; return; }
      if (present[category]) stats.existing++;
      else { parent.createFolder(category); stats.created++; }
    });
  });
  iacaProps().setProperty("FOLDERS_COMPLETE", stats.complete ? "1" : "0");
  return stats;
}
function iacaPath(sectionKey, category) {
  return iacaChild(iacaFolder(sectionKey), category);
}

/* ---------- registry & log ---------- */
function iacaSpreadsheet() {
  if (iacaSpreadsheet.cache) return iacaSpreadsheet.cache;
  var props = iacaProps();
  var id = props.getProperty("REGISTRY_ID");
  var ss = null;
  if (id) try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  if (!ss) {
    var it = iacaRoot().getFilesByName(IACA_REGISTRY_NAME);
    if (it.hasNext()) ss = SpreadsheetApp.open(it.next());
    else {
      ss = SpreadsheetApp.create(IACA_REGISTRY_NAME);
      DriveApp.getFileById(ss.getId()).moveTo(iacaRoot());
    }
    props.setProperty("REGISTRY_ID", ss.getId());
  }
  return (iacaSpreadsheet.cache = ss);
}
function iacaRegistrySheet() {
  var ss = iacaSpreadsheet();
  var sheet = ss.getSheetByName("Реестр") || ss.getSheets()[0];
  if (sheet.getName() !== "Реестр") sheet.setName("Реестр");
  var header = sheet.getRange(1, 1, 1, IACA_COLUMNS.length).getValues()[0];
  if (header.join("|") !== IACA_COLUMNS.join("|")) sheet.getRange(1, 1, 1, IACA_COLUMNS.length).setValues([IACA_COLUMNS]);
  return sheet;
}
function iacaLogSheet() {
  var ss = iacaSpreadsheet();
  var sheet = ss.getSheetByName("Журнал");
  if (!sheet) {
    sheet = ss.insertSheet("Журнал");
    sheet.getRange(1, 1, 1, 6).setValues([["Дата и время", "Действие", "Файл", "Идентификатор", "Результат", "Подробности"]]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}
function iacaApplySheetRules(sheet) {
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, IACA_COLUMNS.length).setFontWeight("bold").setBackground("#0b2236").setFontColor("#ffffff").setWrap(true);
  var rows = Math.max(sheet.getMaxRows() - 1, 1000);
  var list = function (col, values) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build();
    sheet.getRange(2, IACA_COLUMNS.indexOf(col) + 1, rows, 1).setDataValidation(rule);
  };
  list("Тип инициатора", Object.keys(IACA_INITIATOR_CATEGORIES).map(function (k) { return IACA_INITIATOR_CATEGORIES[k]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }));
  list("Отрасль", IACA_INDUSTRY_NAMES);
  list("Регион", IACA_REGION_NAMES);
  list("Категория по сумме", IACA_AMOUNT_CATEGORIES.map(function (c) { return c[1]; }).concat([IACA_AMOUNT_UNKNOWN]));
  list("Статус проекта", Object.keys(IACA_STATUS).map(function (k) { return IACA_STATUS[k]; }));
  if (!sheet.getFilter()) sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 2), IACA_COLUMNS.length).createFilter();
}
function iacaRows() {
  var sheet = iacaRegistrySheet();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, IACA_COLUMNS.length).getValues().map(function (values, i) {
    var row = { _row: i + 2 };
    IACA_COLUMNS.forEach(function (c, j) { row[c] = values[j]; });
    return row;
  });
}
function iacaSaveRow(row) {
  var sheet = iacaRegistrySheet();
  var values = IACA_COLUMNS.map(function (c) { return row[c] === undefined || row[c] === null ? "" : row[c]; });
  if (row._row) sheet.getRange(row._row, 1, 1, values.length).setValues([values]);
  else {
    sheet.appendRow(values);
    row._row = sheet.getLastRow();
    var filter = sheet.getFilter();
    if (filter && filter.getRange().getLastRow() < row._row) {
      filter.remove();
      sheet.getRange(1, 1, row._row, IACA_COLUMNS.length).createFilter();
    }
  }
  return row;
}
function iacaLog(action, fileName, id, result, details) {
  iacaLogSheet().appendRow([new Date(), action, fileName || "", id || "", result || "", details || ""]);
}

/* ---------- identifiers ---------- */
function iacaNextId(rows) {
  var props = iacaProps();
  var max = Number(props.getProperty("LAST_ID_NUMBER")) || 0;
  rows.forEach(function (r) {
    var m = String(r["Идентификатор"]).match(/^IACA-(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  });
  max += 1;
  props.setProperty("LAST_ID_NUMBER", String(max));
  return "IACA-" + ("00" + max).slice(-Math.max(3, String(max).length));
}
/** Project number already written in the file name by the owner ("IACA-001 — …"), if it is still free. */
function iacaIdFromName(name, rows) {
  var m = String(name).match(/^(IACA-\d{3,6})(?!\d)/);
  if (!m) return "";
  var taken = rows.some(function (r) { return r["Идентификатор"] === m[1]; });
  if (taken) return "";
  var props = iacaProps();
  var n = Number(m[1].slice(5));
  if (n > (Number(props.getProperty("LAST_ID_NUMBER")) || 0)) props.setProperty("LAST_ID_NUMBER", String(n));
  return m[1];
}

/* ---------- main loop ---------- */
function iacaRun() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  var ctx = { started: Date.now(), done: [], review: [], duplicates: [], versions: [], errors: [], changed: false };
  try {
    if (iacaProps().getProperty("FOLDERS_COMPLETE") !== "1") iacaCreateAllFolders(ctx.started);
    iacaProcessInbox(ctx);
    iacaProcessRegistryEdits(ctx);
    iacaSyncSiteStatuses(ctx);
    if (ctx.changed) iacaWriteSiteData();
  } catch (e) {
    ctx.errors.push("Общая ошибка: " + e.message);
    iacaLog("Запуск", "", "", "Ошибка", e.stack || e.message);
  } finally {
    lock.releaseLock();
  }
  iacaNotify(ctx);
}
function iacaTimeLeft(ctx) {
  return Date.now() - ctx.started < IACA_MAX_RUN_MS;
}

function iacaProcessInbox(ctx) {
  var files = iacaFolder("inbox").getFiles();
  while (files.hasNext() && iacaTimeLeft(ctx)) {
    var file = files.next();
    if (file.getMimeType() === "application/vnd.google-apps.shortcut") continue;
    var key = "attempts_" + file.getId();
    try {
      if (/\.zip$/i.test(file.getName()) || /zip/.test(file.getMimeType())) iacaUnzip(file, ctx);
      else iacaProcessFile(file, ctx);
      iacaProps().deleteProperty(key);
    } catch (e) {
      var attempts = Number(iacaProps().getProperty(key) || 0) + 1;
      iacaProps().setProperty(key, String(attempts));
      iacaLog("Ошибка обработки", file.getName(), "", "Попытка " + attempts, e.message);
      if (attempts >= IACA_MAX_ATTEMPTS) {
        file.moveTo(iacaFolder("review"));
        iacaSaveRow({
          "№": iacaRows().length + 1, "Название проекта": file.getName(), "Статус проекта": IACA_STATUS.error,
          "Причина проверки": "Не удалось обработать автоматически: " + e.message, "Ссылка на оригинал": file.getUrl(),
          "ID файла": file.getId(), "Дата обновления": new Date(), "Статус публикации на сайте": IACA_SITE_STATUS.off,
        });
        iacaProps().deleteProperty(key);
        ctx.errors.push(file.getName() + ": " + e.message);
      }
    }
  }
}

function iacaUnzip(file, ctx) {
  var blobs = Utilities.unzip(file.getBlob());
  var inbox = iacaFolder("inbox");
  blobs.forEach(function (b) {
    if (!b.getName() || /\/$/.test(b.getName()) || /(^|\/)(__MACOSX|\.)/.test(b.getName())) return;
    inbox.createFile(b.setName(b.getName().split("/").pop()));
  });
  file.moveTo(iacaFolder("archive"));
  iacaLog("Распаковка архива", file.getName(), "", "OK", blobs.length + " файл(ов) поставлено в очередь");
  ctx.changed = true;
}

function iacaMd5(fileId) {
  try { return Drive.Files.get(fileId, { fields: "md5Checksum" }).md5Checksum || ""; } catch (e) { return ""; }
}

function iacaProcessFile(file, ctx) {
  var cfg = iacaConfig();
  var rows = iacaRows();
  var md5 = iacaMd5(file.getId());
  var same = md5 && rows.filter(function (r) { return r["Контрольная сумма (MD5)"] === md5; })[0];
  if (same) {
    file.setName("Дубликат " + same["Идентификатор"] + " — " + file.getName());
    file.moveTo(iacaFolder("duplicates"));
    iacaLog("Дубликат", file.getName(), same["Идентификатор"], "Перемещён в «07. Дубликаты»", "Совпадает контрольная сумма файла");
    ctx.duplicates.push(file.getName());
    return;
  }
  var text = iacaExtractText(file);
  var a = iacaAnalyze(text, cfg.rates);
  var ownId = (String(file.getName()).match(/^(IACA-\d{3,6})(?!\d)/) || [])[1] || "";
  var match = iacaFindSameProject(rows, a);
  if (match && ownId && match["Идентификатор"] !== ownId) match = null; // different numbers = different projects
  if (match) return iacaNewVersion(match, file, a, md5, ctx);
  var row = {
    "№": rows.length + 1,
    "Идентификатор": iacaIdFromName(file.getName(), rows) || iacaNextId(rows),
    "Название проекта": a.title,
    "Инициатор": a.initiatorName,
    "Тип инициатора": a.initiatorCategory,
    "Отрасль": a.industry,
    "Регион": a.regionCategory,
    "Район или населённый пункт": a.locality,
    "Сумма инвестиций (USD)": a.amountUSD || "",
    "Категория по сумме": a.amountCategory,
    "Краткое описание": a.summary,
    "Примечание": a.notes.join("; "),
    "Версия": 1,
    "ID файла": file.getId(),
    "Контрольная сумма (MD5)": md5,
    "_siteRegionId": a.regionId,
    "_privateEntrepreneur": a.initiatorType === "entrepreneur",
  };
  if (a.missing.length) {
    var ext = iacaExt(file.getName());
    file.setName(row["Идентификатор"] + " — " + iacaSafe(a.title || file.getName().replace(/\.[^.]+$/, "")) + " (на проверке)" + ext);
    file.moveTo(iacaFolder("review"));
    row["Статус проекта"] = IACA_STATUS.review;
    row["Причина проверки"] = "Не удалось достоверно определить: " + a.missing.join(", ") + ". Заполните поля и выберите статус «" + IACA_STATUS.reviewed + "».";
    row["Ссылка на оригинал"] = file.getUrl();
    row["Статус публикации на сайте"] = IACA_SITE_STATUS.off;
    row["Дата обновления"] = new Date();
    iacaSaveRow(row);
    iacaLog("Требует проверки", file.getName(), row["Идентификатор"], "Перемещён в «06. Требуют проверки»", a.missing.join(", "));
    ctx.review.push(row["Идентификатор"] + " — " + (a.title || file.getName()) + " (" + a.missing.join(", ") + ")");
    ctx.changed = true;
    return;
  }
  iacaComplete(row, file, ctx);
}

function iacaFindSameProject(rows, a) {
  if (!a.title) return null;
  return rows.filter(function (r) {
    if (r["Статус проекта"] === IACA_STATUS.duplicate || !r["ID файла"]) return false;
    var sim = iacaTitleSimilarity(r["Название проекта"], a.title);
    var sameInitiator = !a.initiatorName || !r["Инициатор"] || iacaTitleSimilarity(r["Инициатор"], a.initiatorName) >= 0.6;
    var sameRegion = !a.regionCategory || !r["Регион"] || r["Регион"] === a.regionCategory;
    return sim >= 0.8 && sameInitiator && sameRegion;
  })[0] || null;
}

/** A newer document of an existing project: keep the ID, keep history, refresh the original. */
function iacaNewVersion(row, file, a, md5, ctx) {
  var id = row["Идентификатор"];
  var version = (Number(row["Версия"]) || 1) + 1;
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  var original = DriveApp.getFileById(row["ID файла"]);
  if (original.getMimeType() === file.getMimeType()) {
    // Same format: upload as a new revision of the original (Drive keeps the full version history).
    Drive.Files.update({}, original.getId(), file.getBlob());
    file.setName(id + " — входящий файл версии " + version + " (" + stamp + ")" + iacaExt(file.getName()));
    file.moveTo(iacaFolder("archive"));
  } else {
    original.setName(id + " — версия " + (version - 1) + " до " + stamp + iacaExt(original.getName()));
    original.moveTo(iacaFolder("archive"));
    row["ID файла"] = file.getId();
    original = file;
  }
  row["Версия"] = version;
  row["Контрольная сумма (MD5)"] = md5;
  if (a.summary) row["Краткое описание"] = a.summary;
  if (a.amountUSD) {
    row["Сумма инвестиций (USD)"] = a.amountUSD;
    row["Категория по сумме"] = a.amountCategory;
  }
  row["Примечание"] = [row["Примечание"], "Версия " + version + " загружена " + stamp].filter(String).join("; ");
  iacaLog("Новая версия", file.getName(), id, "Версия " + version, "Идентификатор сохранён");
  ctx.versions.push(id + " — версия " + version);
  iacaComplete(row, original, ctx);
}

/** Final step: rename, move to originals, a copy in each of the 4 filter sections, registry row, site card, log. */
function iacaComplete(row, file, ctx) {
  var id = row["Идентификатор"];
  if (String(file.getName()).indexOf(id + " ") !== 0) file.setName(id + " — " + iacaSafe(row["Название проекта"]) + iacaExt(file.getName()));
  file.moveTo(iacaFolder("originals"));
  row["Категория по сумме"] = iacaAmountCategory(Number(row["Сумма инвестиций (USD)"]) || 0);
  iacaCopies(row, file);
  row["ID файла"] = file.getId();
  row["Ссылка на оригинал"] = file.getUrl();
  row["Статус проекта"] = IACA_STATUS.done;
  row["Причина проверки"] = "";
  row["Дата обновления"] = new Date();
  row["Статус публикации на сайте"] = iacaPushToSite(row);
  iacaSaveRow(row);
  iacaLog("Обработан", file.getName(), id, "OK", [row["Тип инициатора"], row["Отрасль"], row["Регион"], row["Категория по сумме"]].join(" · "));
  ctx.done.push(id + " — " + row["Название проекта"]);
  ctx.changed = true;
}

/** Puts a full copy of the original into its category folder in each filter section (4 copies). */
function iacaCopies(row, file) {
  var id = row["Идентификатор"];
  var key = "copies_" + id;
  JSON.parse(iacaProps().getProperty(key) || "[]").forEach(function (cid) {
    try { DriveApp.getFileById(cid).setTrashed(true); } catch (e) {}
  });
  var created = [
    iacaPath("byInitiator", row["Тип инициатора"] || IACA_INITIATOR_CATEGORIES.other),
    iacaPath("byAmount", row["Категория по сумме"] || IACA_AMOUNT_UNKNOWN),
    iacaPath("byRegion", row["Регион"] || "Регион не указан"),
    iacaPath("byIndustry", row["Отрасль"] || IACA_OTHER_INDUSTRY),
  ].map(function (folder) {
    return file.makeCopy(file.getName(), folder).getId();
  });
  iacaProps().setProperty(key, JSON.stringify(created));
}

/* ---------- staff edits in the registry ---------- */
function iacaProcessRegistryEdits(ctx) {
  iacaRows().forEach(function (row) {
    if (!iacaTimeLeft(ctx)) return;
    var status = row["Статус проекта"];
    if (status !== IACA_STATUS.reviewed && status !== IACA_STATUS.resort) return;
    var missing = [];
    if (!String(row["Название проекта"]).trim()) missing.push("название проекта");
    if (!row["Тип инициатора"]) missing.push("тип инициатора");
    if (!row["Отрасль"]) missing.push("отрасль");
    if (!row["Регион"]) missing.push("регион");
    if (!(Number(row["Сумма инвестиций (USD)"]) > 0) && row["Категория по сумме"] !== IACA_AMOUNT_UNKNOWN) missing.push("сумма инвестиций");
    if (!row["ID файла"]) missing.push("ID файла");
    if (!row["Идентификатор"]) row["Идентификатор"] = iacaNextId(iacaRows());
    if (missing.length) {
      row["Статус проекта"] = IACA_STATUS.review;
      row["Причина проверки"] = "Не заполнено: " + missing.join(", ");
      iacaSaveRow(row);
      return;
    }
    try {
      var file = DriveApp.getFileById(row["ID файла"]);
      iacaLog(status === IACA_STATUS.resort ? "Пересортировка" : "Проверено сотрудником", file.getName(), row["Идентификатор"], "", "");
      iacaComplete(row, file, ctx);
    } catch (e) {
      row["Статус проекта"] = IACA_STATUS.error;
      row["Причина проверки"] = e.message;
      iacaSaveRow(row);
      ctx.errors.push(row["Идентификатор"] + ": " + e.message);
    }
  });
}

/* ---------- text extraction ---------- */
function iacaExtractText(file) {
  var mime = file.getMimeType();
  if (mime === MimeType.GOOGLE_DOCS) return DocumentApp.openById(file.getId()).getBody().getText();
  if (mime === MimeType.GOOGLE_SHEETS) return iacaSheetText(SpreadsheetApp.openById(file.getId()));
  if (mime === MimeType.GOOGLE_SLIDES) return iacaSlidesText(SlidesApp.openById(file.getId()));
  if (/^text\//.test(mime)) return file.getBlob().getDataAsString("UTF-8");
  var target = MimeType.GOOGLE_DOCS;
  if (/spreadsheet|excel|csv/.test(mime) || /\.(xlsx?|csv|ods)$/i.test(file.getName())) target = MimeType.GOOGLE_SHEETS;
  if (/presentation|powerpoint/.test(mime) || /\.(pptx?|odp)$/i.test(file.getName())) target = MimeType.GOOGLE_SLIDES;
  var options = { fields: "id" };
  if (mime === MimeType.PDF || /^image\//.test(mime)) options.ocrLanguage = "ru";
  var tmp = Drive.Files.create({ name: "iaca-tmp-" + file.getId(), mimeType: target, parents: [iacaServiceFolder().getId()] }, file.getBlob(), options);
  try {
    if (target === MimeType.GOOGLE_SHEETS) return iacaSheetText(SpreadsheetApp.openById(tmp.id));
    if (target === MimeType.GOOGLE_SLIDES) return iacaSlidesText(SlidesApp.openById(tmp.id));
    return DocumentApp.openById(tmp.id).getBody().getText();
  } finally {
    DriveApp.getFileById(tmp.id).setTrashed(true);
  }
}
function iacaSheetText(ss) {
  return ss.getSheets().map(function (sh) {
    return sh.getDataRange().getDisplayValues().map(function (r) {
      return r.filter(String).join(": ");
    }).filter(String).join("\n");
  }).join("\n");
}
function iacaSlidesText(deck) {
  var out = [];
  deck.getSlides().forEach(function (slide) {
    slide.getShapes().forEach(function (shape) {
      try { out.push(shape.getText().asString()); } catch (e) {}
    });
  });
  return out.join("\n");
}

/* ---------- site integration ---------- */
var IACA_SITE_INITIATOR = {
  "Государственные проекты": "state",
  "Муниципальные проекты": "municipal",
  "Частные проекты": "company",
  "Государственно-частное партнёрство (ГЧП)": "ppp",
  "Другие проекты": "other",
};
function iacaSiteRegionId(row) {
  var found = IACA_REGIONS.filter(function (r) { return r[0] === row["Регион"]; })[0];
  return found ? found[1] : row._siteRegionId || "";
}
function iacaPushToSite(row) {
  var cfg = iacaConfig();
  if (!cfg.siteSecret) return IACA_SITE_STATUS.off;
  var initiatorType = IACA_SITE_INITIATOR[row["Тип инициатора"]] || "other";
  if (initiatorType === "company" && (row._privateEntrepreneur || /^(ип|индивидуальный предприниматель)(\s|$)/i.test(String(row["Инициатор"])))) initiatorType = "entrepreneur";
  var summary = String(row["Краткое описание"] || "");
  var body = [
    summary ? "О проекте\n" + summary : "",
    row["Инициатор"] ? "Инициатор проекта\n" + row["Инициатор"] : "",
    "Идентификатор проекта: " + row["Идентификатор"],
  ].filter(String).join("\n\n");
  var payload = {
    iacaId: row["Идентификатор"],
    title: String(row["Название проекта"]).slice(0, 300),
    summary: summary.slice(0, 600),
    body: body,
    initiatorName: String(row["Инициатор"] || "").slice(0, 300),
    initiatorType: initiatorType,
    industry: row["Отрасль"] || IACA_OTHER_INDUSTRY,
    regionId: iacaSiteRegionId(row),
    locality: String(row["Район или населённый пункт"] || "").slice(0, 300),
    amountUSD: Number(row["Сумма инвестиций (USD)"]) || 0,
    documentUrl: row["Ссылка на оригинал"] || "",
  };
  try {
    var res = UrlFetchApp.fetch(cfg.siteUrl, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + cfg.siteSecret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    var code = res.getResponseCode();
    if (code !== 200 && code !== 201) {
      iacaLog("Отправка на сайт", "", row["Идентификатор"], "Ошибка " + code, res.getContentText().slice(0, 300));
      return IACA_SITE_STATUS.failed;
    }
    return JSON.parse(res.getContentText()).published ? IACA_SITE_STATUS.published : IACA_SITE_STATUS.pending;
  } catch (e) {
    iacaLog("Отправка на сайт", "", row["Идентификатор"], "Ошибка", e.message);
    return IACA_SITE_STATUS.failed;
  }
}
function iacaSyncSiteStatuses(ctx) {
  var cfg = iacaConfig();
  if (!cfg.siteSecret) return;
  var rows = iacaRows().filter(function (r) { return r["Статус проекта"] === IACA_STATUS.done; });
  if (!rows.length) return;
  var res = UrlFetchApp.fetch(cfg.siteUrl, { headers: { Authorization: "Bearer " + cfg.siteSecret }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return;
  var published = {};
  JSON.parse(res.getContentText()).projects.forEach(function (p) { published[p.iacaId] = p.published; });
  rows.forEach(function (row) {
    var status = row["Статус публикации на сайте"];
    if (status === IACA_SITE_STATUS.failed || status === IACA_SITE_STATUS.off) {
      row["Статус публикации на сайте"] = iacaPushToSite(row);
      iacaSaveRow(row);
      ctx.changed = true;
      return;
    }
    if (!(row["Идентификатор"] in published)) return;
    var now = published[row["Идентификатор"]] ? IACA_SITE_STATUS.published : IACA_SITE_STATUS.pending;
    if (now !== status) {
      row["Статус публикации на сайте"] = now;
      iacaSaveRow(row);
      ctx.changed = true;
    }
  });
}

/** Structured data for the site and other systems: JSON + CSV in "09. Данные для сайта". */
function iacaWriteSiteData() {
  var rows = iacaRows().filter(function (r) { return r["Статус проекта"] === IACA_STATUS.done; });
  var projects = rows.map(function (r) {
    return {
      iacaId: r["Идентификатор"],
      title: r["Название проекта"],
      summary: r["Краткое описание"],
      initiatorName: r["Инициатор"],
      initiatorCategory: r["Тип инициатора"],
      initiatorType: IACA_SITE_INITIATOR[r["Тип инициатора"]] || "other",
      industry: r["Отрасль"],
      regionCategory: r["Регион"],
      regionId: iacaSiteRegionId(r),
      locality: r["Район или населённый пункт"],
      amountUSD: Number(r["Сумма инвестиций (USD)"]) || 0,
      amountCategory: r["Категория по сумме"],
      version: Number(r["Версия"]) || 1,
      siteStatus: r["Статус публикации на сайте"],
      documentFileId: r["ID файла"],
      updatedAt: r["Дата обновления"] instanceof Date ? r["Дата обновления"].toISOString() : String(r["Дата обновления"]),
    };
  });
  var json = JSON.stringify({ generatedAt: new Date().toISOString(), schemaVersion: 1, count: projects.length, projects: projects }, null, 2);
  var keys = Object.keys(projects[0] || { iacaId: "" });
  var csv = [keys.join(",")].concat(projects.map(function (p) {
    return keys.map(function (k) { return '"' + String(p[k] === undefined ? "" : p[k]).replace(/"/g, '""') + '"'; }).join(",");
  })).join("\n");
  iacaPutText("iaca-projects.json", json, "application/json");
  iacaPutText("iaca-projects.csv", "﻿" + csv, "text/csv");
}
function iacaPutText(name, content, mime) {
  var folder = iacaFolder("site");
  var it = folder.getFilesByName(name);
  if (it.hasNext()) it.next().setContent(content);
  else folder.createFile(name, content, mime);
}

/* ---------- backup & notifications ---------- */
function iacaBackup() {
  var folder = iacaChild(iacaFolder("archive"), "Резервные копии реестра");
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  DriveApp.getFileById(iacaSpreadsheet().getId()).makeCopy(IACA_REGISTRY_NAME + " — " + stamp, folder);
  var data = iacaFolder("site").getFilesByName("iaca-projects.json");
  if (data.hasNext()) data.next().makeCopy("iaca-projects — " + stamp + ".json", folder);
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(60).forEach(function (f) { f.setTrashed(true); });
  iacaLog("Резервная копия", IACA_REGISTRY_NAME, "", "OK", stamp);
}
function iacaNotify(ctx) {
  var parts = [];
  if (ctx.done.length) parts.push("Обработаны и отправлены на сайт (ожидают публикации):\n• " + ctx.done.join("\n• "));
  if (ctx.versions.length) parts.push("Загружены новые версии:\n• " + ctx.versions.join("\n• "));
  if (ctx.review.length) parts.push("Требуют проверки (заполните реестр):\n• " + ctx.review.join("\n• "));
  if (ctx.duplicates.length) parts.push("Дубликаты перемещены в «07. Дубликаты»:\n• " + ctx.duplicates.join("\n• "));
  if (ctx.errors.length) parts.push("Ошибки:\n• " + ctx.errors.join("\n• "));
  if (!parts.length) return;
  var url = iacaSpreadsheet().getUrl();
  MailApp.sendEmail(iacaConfig().notifyEmail, "IACA: обработка проектов — " + (ctx.errors.length ? "есть ошибки" : "готово"), parts.join("\n\n") + "\n\nРеестр: " + url + "\nАдминка сайта: https://iacainvest.com/ru/admin");
}

/* ---------- helpers ---------- */
function iacaExt(name) {
  var m = String(name).match(/\.[A-Za-z0-9]{2,5}$/);
  return m ? m[0].toLowerCase() : "";
}
function iacaSafe(text) {
  return String(text || "Без названия").replace(/[\\/:*?"<>|\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
}
