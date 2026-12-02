import fs from 'node:fs';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
class B{data=new Map();async get(k){const o=this.data.get(k);return o?{json:async()=>JSON.parse(o),text:async()=>o}:null}async put(k,v){this.data.set(k,v)}async delete(k){this.data.delete(k)}async list({prefix}){return{objects:[...this.data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}}
const env={BUCKET:new B()};
env.BUCKET.data.set('news/n1',JSON.stringify({id:'n1',lang:'ru',title:'IACA обсудила сотрудничество',body:'Первый абзац новости.\n\nВторой абзац.',sector:'news',published:true,createdAt:'2026-12-02T10:00:00Z',media:[]}));
env.BUCKET.data.set('news/n2',JSON.stringify({id:'n2',lang:'ru',title:'Черновик',body:'x',sector:'news',published:false,createdAt:'2026-12-02T10:00:00Z',media:[]}));
const get=async p=>{const r=await app.fetch(new Request('https://x.test'+p),env);return [r.status,await r.text()]};
let [s,h]=await get('/ru/media');assert.equal(s,200);assert.ok(h.includes('href="/ru/media/n1"'),'list links to the news page');assert.ok(!h.includes('Черновик'));
[s,h]=await get('/ru/media/n1');assert.equal(s,200);assert.ok(/<title>IACA обсудила сотрудничество \| Новости IACA<\/title>/.test(h));assert.ok(h.includes('"@type":"NewsArticle"'));assert.ok(h.includes('rel="canonical" href="https://x.test/ru/media/n1"'));assert.ok(h.includes('<time datetime="2026-12-02">'));
assert.equal((await get('/ru/media/n2'))[0],404,'unpublished news is not reachable');assert.equal((await get('/ru/media/zzz'))[0],404);
const sm=(await get('/sitemap.xml'))[1];assert.ok(sm.includes('/ru/media/n1'));assert.ok(!sm.includes('/ru/media/n2'));
console.log('PASS: every published news item has its own page (title, date, NewsArticle, canonical), the list links to it, drafts stay hidden, sitemap lists news.');
