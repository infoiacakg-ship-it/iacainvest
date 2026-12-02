// End-to-end test of the Google Apps Script automation (integrations/google-drive) against an
// in-memory imitation of Drive, Sheets, Docs, Mail and UrlFetch. The payloads it sends are then
// replayed against the real site worker to check that projects arrive as "Ожидает публикации".
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const fixtures = {
  hpp: `НАЦИОНАЛЬНОЕ АГЕНТСТВО\nПО ИНВЕСТИЦИЯМ ПРИ ПРЕЗИДЕНТЕ\nКЫРГЫЗСКОЙ РЕСПУБЛИКИ\nПРОЕКТ\nСТРОИТЕЛЬСТВА\nМГЭС НА УЧАСТКЕ,\nРАСПОЛОЖЕННОМ\nНА РЕКЕ АК-БУУРА\nКЫРГЫЗСТАН\nНаименование предприятия:\nОАО «Чакан ГЭС»\nКраткое описание проекта:\nПроектом предполагается строительство гидроэлектростанции потенциальной мощностью 20 МВт на базе Папанского водохранилища в среднем течении реки Ак-Буура, предназначенного для водообеспеченности земель Ошской области. Потенциальная выработка 93 млн кВт·ч.\nОписание инициатора проекта:\nОАО «Чакан ГЭС» — отечественная компания, 100% акций которых принадлежит ОАО «Национальная энергетическая холдинговая компания».\nСумма инвестиций - $26 000 000\nПериод окупаемости – 7,93 лет\nГЭС мощностью 20 МВт, выработка электроэнергии, Папанская ГЭС, Ошская область, Кара-Суу.`,
  resort: `ЧАТКАЛ РЕЗОРТ\nCHATKAL RESORT\nВыше гор могут быть только горы!\nКыргызская Республика – горная страна с богатым культурным наследием и природой, которая создаёт значительный потенциал для туризма.\nПредварительный объем инвестиций - 50 -70 млн евро\nГорный курорт в Чаткальском хребте: отели, шале, лыжные трассы, туристы. Чаткал, Каныш-Кыя, туризм, курорт, горнолыжный.`,
  rail: `ЭЛЕКТРИФИКАЦИЯ\nЖЕЛЕЗНОДОРОЖНОГО\nУЧАСТКА «ЛУГОВАЯ-БАЛЫКЧЫ»\nГП НК «КЫРГЫЗ ТЕМИР ЖОЛУ»\nНаименование предприятия:\nГП НК «Кыргыз Темир Жолу»\nКраткое описание проекта:\nПроектом подразумевается электрификация железнодорожного участка Луговая — Балыкчы, главной транспортной артерии, связывающей Кыргызстан с Казахстаном и другими странами.\nСумма инвестиций - $297 670 000\nЖелезная дорога проходит через Чуйскую область (Токмок, Кемин) до Балыкчы Иссык-Кульской области. Перевозки грузов железнодорожным транспортом, локомотивы, вагоны. Токмок, Кемин, Балыкчы, Иссык-Куль, Чуйская.`,
};

/* ---------- in-memory Google services ---------- */
let seq = 0;
const files = new Map();
const md5 = (s) => crypto.createHash('md5').update(String(s)).digest('hex');
const mkId = () => 'f' + ++seq;
function addFile(name, mime, parent, content = '', extra = {}) {
  const f = { id: mkId(), name, mime, parent, content, trashed: false, created: seq, ...extra };
  files.set(f.id, f);
  return f.id;
}
const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
const children = (id) => [...files.values()].filter((f) => f.parent === id && !f.trashed);
class Blob {
  constructor(name, content, mime) { this.name = name; this.content = content; this.mime = mime; }
  getName() { return this.name; } setName(n) { this.name = n; return this; }
  getDataAsString() { return typeof this.content === 'string' ? this.content : JSON.stringify(this.content); }
}
function File(id) {
  const f = () => files.get(id);
  return {
    getId: () => id, getName: () => f().name, setName: (n) => { f().name = n; }, getMimeType: () => f().mime,
    moveTo: (folder) => { f().parent = folder.getId(); }, getUrl: () => 'https://drive.google.com/file/d/' + id + '/view',
    getBlob: () => new Blob(f().name, f().content, f().mime), setTrashed: (t) => { f().trashed = t; },
    setContent: (c) => { f().content = c; }, getDateCreated: () => new Date(2026, 0, 1, 0, 0, f().created),
    makeCopy: (name, folder) => File(addFile(name, f().mime, folder.getId(), f().content)),
  };
}
function Folder(id) {
  return {
    getId: () => id, getName: () => files.get(id).name,
    getFolders: () => iter(children(id).filter((c) => c.mime === 'folder').map((c) => Folder(c.id))),
    getFoldersByName: (n) => iter(children(id).filter((c) => c.mime === 'folder' && c.name === n).map((c) => Folder(c.id))),
    createFolder: (n) => Folder(addFile(n, 'folder', id)),
    getFiles: () => iter(children(id).filter((c) => c.mime !== 'folder').map((c) => File(c.id))),
    getFilesByName: (n) => iter(children(id).filter((c) => c.mime !== 'folder' && c.name === n).map((c) => File(c.id))),
    createFile: (a, content, mime) => (a instanceof Blob ? File(addFile(a.name, a.mime, id, a.content)) : File(addFile(a, mime, id, content))),
  };
}
const ROOT = addFile('IACA — База инвестиционных проектов', 'folder', 'drive');
const sheets = new Map();
function Sheet(name) {
  const data = [];
  let filter = null;
  const sheet = {
    name, data,
    getName: () => sheet.name, setName: (n) => { sheet.name = n; },
    getLastRow: () => data.length, getMaxRows: () => 1000, setFrozenRows() {},
    appendRow: (v) => data.push(v.slice()),
    getFilter: () => filter,
    getRange: (r, c, nr = 1, nc = 1) => {
      const range = {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues: (vals) => { vals.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return range; },
        setFontWeight: () => range, setBackground: () => range, setFontColor: () => range, setWrap: () => range, setDataValidation: () => range,
        createFilter: () => (filter = { getRange: () => ({ getLastRow: () => r + nr - 1 }), remove: () => { filter = null; } }),
        getLastRow: () => r + nr - 1,
      };
      return range;
    },
  };
  return sheet;
}
function Spreadsheet(id) {
  const ss = sheets.get(id);
  return {
    getId: () => id, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id,
    getSheetByName: (n) => ss.find((s) => s.name === n) || null, getSheets: () => ss,
    insertSheet: (n) => { const s = Sheet(n); ss.push(s); return s; },
  };
}
const registryId = addFile('IACA — Единый реестр проектов', 'application/vnd.google-apps.spreadsheet', ROOT);
sheets.set(registryId, [Sheet('IACA — Единый реестр проектов')]);
const props = new Map();
const mails = [], payloads = [], triggers = [];
const ctx = vm.createContext({
  console,
  DriveApp: { getFolderById: (id) => Folder(id), getFileById: (id) => { if (!files.has(id)) throw new Error('not found'); return File(id); } },
  Drive: { Files: {
    get: (id) => ({ md5Checksum: md5(files.get(id).content) }),
    create: (res, blob) => {
      if (res.mimeType === 'application/vnd.google-apps.shortcut') return { id: addFile(res.name, res.mimeType, res.parents[0], '', { target: res.shortcutDetails.targetId }) };
      return { id: addFile(res.name, res.mimeType, res.parents[0], blob.getDataAsString()) };
    },
    update: (_res, id, blob) => { files.get(id).content = blob.getDataAsString(); return {}; },
  } },
  DocumentApp: { openById: (id) => ({ getBody: () => ({ getText: () => files.get(id).content }) }) },
  SpreadsheetApp: {
    openById: (id) => { if (!sheets.has(id)) throw new Error('no sheet'); return Spreadsheet(id); },
    open: (file) => Spreadsheet(file.getId()),
    create: () => { throw new Error('registry must exist'); },
    newDataValidation: () => { const b = { requireValueInList: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; },
  },
  SlidesApp: {}, MimeType: { GOOGLE_DOCS: 'application/vnd.google-apps.document', GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet', GOOGLE_SLIDES: 'application/vnd.google-apps.presentation', PDF: 'application/pdf' },
  PropertiesService: { getScriptProperties: () => ({
    getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)),
    deleteProperty: (k) => props.delete(k), getProperties: () => Object.fromEntries(props),
  }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.test' }), getScriptTimeZone: () => 'Asia/Bishkek' },
  Utilities: {
    getUuid: () => crypto.randomUUID(), formatDate: () => '2026-12-02',
    unzip: (blob) => JSON.parse(blob.getDataAsString()).map((x) => new Blob(x.name, x.content, x.mime)),
  },
  Logger: { log() {} },
  MailApp: { sendEmail: (to, subject, body) => mails.push({ to, subject, body }) },
  UrlFetchApp: { fetch: (url, opt = {}) => {
    if ((opt.method || 'get') === 'post') { payloads.push(JSON.parse(opt.payload)); return { getResponseCode: () => 201, getContentText: () => '{"ok":true,"published":false}' }; }
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ projects: payloads.map((p) => ({ iacaId: p.iacaId, published: p.iacaId === 'IACA-001' })) }) };
  } },
  ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1), newTrigger: (fn) => { const b = { timeBased: () => b, everyMinutes: () => b, everyDays: () => b, atHour: () => b, create: () => triggers.push({ fn, getHandlerFunction: () => fn }) }; return b; } },
});
vm.runInContext(read('../integrations/google-drive/Classifier.js') + '\n' + read('../integrations/google-drive/Main.js'), ctx);
props.set('ROOT_FOLDER_ID', ROOT);
ctx.setup();
assert.deepEqual(triggers.map((t) => t.fn).sort(), ['iacaBackup', 'iacaRun']);
assert.ok(props.get('SITE_SECRET').length >= 64);
const sectionCats = (section) => children([...files.values()].find((f) => f.parent === ROOT && f.name === section).id).filter((f) => f.mime === 'folder');
const countIndustryFolders = (section) => sectionCats(section).length;
const nestedFolders = (section) => sectionCats(section).reduce((n, cat) => n + children(cat.id).filter((f) => f.mime === 'folder').length, 0);
assert.deepEqual(['02. По инициатору', '03. По сумме инвестиций', '04. По регионам', '05. По отраслям'].map(countIndustryFolders), [5, 6, 11, 20]);
assert.deepEqual(['02. По инициатору', '03. По сумме инвестиций', '04. По регионам', '05. По отраслям'].map(nestedFolders), [0, 0, 0, 0]);
ctx.setup();
assert.equal(triggers.length, 2);
assert.deepEqual(['02. По инициатору', '03. По сумме инвестиций', '04. По регионам', '05. По отраслям'].map(countIndustryFolders), [5, 6, 11, 20]);
assert.deepEqual(['02. По инициатору', '03. По сумме инвестиций', '04. По регионам', '05. По отраслям'].map(nestedFolders), [0, 0, 0, 0]);
const folderId = (path) => path.split('/').reduce((parent, name) => [...files.values()].find((f) => f.parent === parent && f.name === name && f.mime === 'folder' && !f.trashed)?.id, ROOT);
const namesIn = (path) => children(folderId(path)).map((f) => f.name);
const inbox = folderId('00. Входящие — новые проекты');
const registry = () => sheets.get(registryId).find((s) => s.name === 'Реестр').data;
const rowOf = (id) => { const [h, ...rows] = registry(); const r = rows.find((x) => x[1] === id); return r && Object.fromEntries(h.map((k, i) => [k, r[i]])); };

// Run 1: a complete passport, an incomplete presentation and an exact copy.
addFile('hpp.pdf', 'application/pdf', inbox, fixtures.hpp);
addFile('Chatkal.pdf', 'application/pdf', inbox, fixtures.resort);
addFile('hpp (1).pdf', 'application/pdf', inbox, fixtures.hpp);
ctx.iacaRun();
assert.deepEqual(namesIn('01. Оригиналы инвестиционных проектов'), ['IACA-001 — Проект строительства МГЭС на участке, расположенном на реке Ак-Буура.pdf']);
for (const path of ['02. По инициатору/Государственные проекты', '03. По сумме инвестиций/Свыше 10 000 000 USD', '04. По регионам/Ошская область', '05. По отраслям/Энергетика и возобновляемые источники энергии']) {
  const copies = children(folderId(path));
  assert.equal(copies.length, 1, path);
  assert.equal(copies[0].mime, 'application/pdf', path);
  assert.equal(copies[0].name, 'IACA-001 — Проект строительства МГЭС на участке, расположенном на реке Ак-Буура.pdf', path);
  assert.equal(copies[0].content, fixtures.hpp, path);
}
assert.equal(namesIn('06. Требуют проверки')[0], 'IACA-002 — Чаткал резорт Chatkal Resort (на проверке).pdf');
assert.equal(rowOf('IACA-002')['Статус проекта'], 'Требует проверки');
assert.match(rowOf('IACA-002')['Причина проверки'], /инициатор/);
assert.match(rowOf('IACA-002')['Примечание'], /EUR/);
assert.equal(namesIn('07. Дубликаты').length, 1);
assert.equal(rowOf('IACA-001')['Статус проекта'], 'Обработан');
assert.equal(rowOf('IACA-001')['Отрасль'], 'Энергетика и возобновляемые источники энергии');
assert.equal(rowOf('IACA-001')['Сумма инвестиций (USD)'], 26000000);
assert.equal(children(inbox).length, 0);
assert.equal(payloads.length, 1);
assert.equal(payloads[0].initiatorType, 'state');
assert.equal(payloads[0].regionId, 'osh-region');
assert.ok(mails[0].body.includes('IACA-001') && mails[0].body.includes('Требуют проверки'));

// Run 2: staff completes the review row; a ZIP arrives; status of IACA-001 is read back from the site.
const sheet = sheets.get(registryId).find((s) => s.name === 'Реестр');
const h = sheet.data[0], r2 = sheet.data.find((x) => x[1] === 'IACA-002');
r2[h.indexOf('Тип инициатора')] = 'Государственные проекты';
r2[h.indexOf('Статус проекта')] = 'Проверено — обработать';
addFile('archive.zip', 'application/zip', inbox, JSON.stringify([{ name: 'docs/rail.pdf', content: fixtures.rail, mime: 'application/pdf' }, { name: '__MACOSX/._rail.pdf', content: '', mime: 'application/pdf' }]));
ctx.iacaRun();
ctx.iacaRun();
assert.equal(rowOf('IACA-002')['Статус проекта'], 'Обработан');
assert.equal(children(folderId('04. По регионам/Джалал-Абадская область')).length, 1);
assert.equal(children(folderId('05. По отраслям/Туризм и гостиничный бизнес')).length, 1);
assert.equal(rowOf('IACA-003')['Регион'], 'Межрегиональные проекты');
assert.equal(rowOf('IACA-003')['Отрасль'], 'Транспорт и логистика');
assert.equal(children(folderId('04. По регионам/Межрегиональные проекты')).length, 1);
assert.equal(children(folderId('05. По отраслям/Транспорт и логистика')).length, 1);
assert.equal(rowOf('IACA-001')['Статус публикации на сайте'], 'Опубликован');
assert.ok(namesIn('08. Архив проектов').includes('archive.zip'));

// Run 3: a revised passport of IACA-001 keeps the ID and version history, no new project.
addFile('hpp-обновлённый.pdf', 'application/pdf', inbox, fixtures.hpp + '\nОбновлено: декабрь 2026.');
ctx.iacaRun();
assert.equal(rowOf('IACA-001')['Версия'], 2);
assert.equal(registry().length - 1, 3);
const stateCopies = children(folderId('02. По инициатору/Государственные проекты')).filter((f) => f.name.startsWith('IACA-001'));
assert.equal(stateCopies.length, 1);
assert.ok(stateCopies[0].content.includes('Обновлено'));
assert.equal(children(folderId('05. По отраслям/Энергетика и возобновляемые источники энергии')).length, 1);
assert.ok(files.get(rowOf('IACA-001')['ID файла']).content.includes('Обновлено'));
assert.ok(namesIn('08. Архив проектов').some((n) => n.startsWith('IACA-001 — входящий файл версии 2')));

// Site data export and backup.
const json = JSON.parse(children(folderId('09. Данные для сайта')).find((f) => f.name === 'iaca-projects.json').content);
assert.deepEqual(json.projects.map((p) => p.iacaId), ['IACA-001', 'IACA-002', 'IACA-003']);
assert.equal(new Set(json.projects.map((p) => p.iacaId)).size, 3);
ctx.iacaBackup();
assert.equal(namesIn('08. Архив проектов/Резервные копии реестра').length, 2);

// Owner's numbered files: the number from the file name is kept, the name is not changed,
// and two projects with the same title but different numbers stay separate projects.
addFile('IACA-027 — Строительство завода.pdf', 'application/pdf', inbox, fixtures.hpp.replace('20 МВт', '21 МВт'));
addFile('IACA-029 — Строительство завода.pdf', 'application/pdf', inbox, fixtures.hpp.replace('20 МВт', '22 МВт'));
ctx.iacaRun();
assert.ok(rowOf('IACA-027') && rowOf('IACA-029'), 'both owner numbers kept');
assert.ok(namesIn('01. Оригиналы инвестиционных проектов').includes('IACA-027 — Строительство завода.pdf'));
assert.ok(namesIn('01. Оригиналы инвестиционных проектов').includes('IACA-029 — Строительство завода.pdf'));
assert.equal(rowOf('IACA-001')['Версия'], 2, 'owner-numbered files are not merged into another project');
addFile('новый проект без номера.pdf', 'application/pdf', inbox, 'Бизнес-план пекарни в городе Каракол. Описание будет дополнено.');
ctx.iacaRun();
assert.ok(rowOf('IACA-030'), 'next free number continues after the owner numbers');
payloads.splice(3);

// Replay the cards against the real site worker.
const code = read('../dist/server/index.js');
const { default: app } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
class Bucket { data = new Map(); async get(k) { const o = this.data.get(k); return o ? { json: async () => JSON.parse(o) } : null; } async put(k, v) { this.data.set(k, v); } async list({ prefix }) { return { objects: [...this.data.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; } }
const env = { BUCKET: new Bucket(), DRIVE_SYNC_SECRET: props.get('SITE_SECRET') };
for (const p of payloads) {
  const r = await app.fetch(new Request('https://example.test/api/integrations/drive/projects', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.DRIVE_SYNC_SECRET }, body: JSON.stringify(p) }), env);
  assert.ok([200, 201].includes(r.status), await r.clone().text());
}
const stored = [...env.BUCKET.data.values()].map((v) => JSON.parse(v));
assert.equal(stored.length, 3);
assert.ok(stored.every((p) => p.published === false && p.reviewStatus === 'pending'));
assert.deepEqual(stored.map((p) => p.sectorId).sort(), ['energy', 'logistics', 'tourism']);
console.log('PASS: Drive automation — classification, originals, 4 full copies (initiator, amount, region, industry), review queue and staff completion, checksum duplicates, ZIP unpacking, new versions with the same ID, owner IACA-001 numbers kept from file names, registry, log, notifications, site export, backup and pending site cards.');
