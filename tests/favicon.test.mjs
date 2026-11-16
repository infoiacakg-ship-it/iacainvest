import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const source=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
for(const [name,type]of [['favicon.png','image/png'],['favicon.ico','image/vnd.microsoft.icon']]){
 const request=(method='GET',headers={})=>app.fetch(new Request('https://iacainvest.com/'+name,{method,headers:{'User-Agent':'Googlebot',...headers}}),{});
 const response=await request();assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),type);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(new URL('../assets/'+name,import.meta.url)));
 assert.equal(response.headers.get('X-Robots-Tag'),null);assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
 const cached=await request('GET',{'If-None-Match':response.headers.get('ETag')});assert.equal(cached.status,304);assert.equal((await cached.arrayBuffer()).byteLength,0);
 const head=await request('HEAD');assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);assert.ok(Number(head.headers.get('Content-Length'))>0);
 assert.equal((await request('POST')).status,405);
}
for(const lang of ['ru','ky','en','zh','tr','ar'])for(const page of ['','admin','contacts','investors','entrepreneurs','projects','services','media','privacy']){
 const response=await app.fetch(new Request('https://iacainvest.com/'+lang+(page?'/'+page:'')),{}),html=await response.text();assert.equal(response.status,200);
 assert.match(html,/<link rel="icon" type="image\/vnd.microsoft.icon"[^>]*href="\/favicon.ico\?v=[a-f0-9]{12}">/);
 assert.match(html,/<link rel="icon" type="image\/png" sizes="512x512" href="\/favicon.png\?v=[a-f0-9]{12}">/);
 assert.ok(!html.includes('__FAVICON_VERSION__'));
}
execFileSync('python',['-c',`from PIL import Image
from pathlib import Path
p=Path(${JSON.stringify(new URL('../assets',import.meta.url).pathname)})
with Image.open(p/'favicon.png') as im:
 assert im.format == 'PNG' and im.size == (512,512);im.verify()
with Image.open(p/'favicon.ico') as im:
 assert im.format == 'ICO'
 assert im.ico.sizes() == {(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)}
 for size in im.ico.sizes():
  decoded=im.ico.getimage(size);assert decoded.size == size;decoded.load()
`]);
console.log('PASS: both public favicon URLs deliver exact source bytes, crawler access, correct MIME, ETags/HEAD, multi-resolution ICO decoding and versioned icon links on all 54 locale pages.');
