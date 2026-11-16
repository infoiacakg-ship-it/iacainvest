import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
for(const language of ['ru','ky','en','zh','tr','ar']){
 for(const path of ['/projects?budget=100k-to-1m','/contacts?service=Design%20%26%20engineering','/investors?project=Project%20name']){
  const response=await app.fetch(new Request('https://example.test/'+language+path),{});
  const html=await response.text();assert.equal(response.status,200);
  const options=[...html.matchAll(/<a class="language-option"[^>]*href="([^"]+)"[^>]*>/g)];
  assert.equal(options.length,6);assert.equal(options.filter(x=>x[0].includes('aria-current="true"')).length,1);
  for(const [index,option]of options.entries()){
   const target=new URL(option[1].replaceAll('&amp;','&'),'https://example.test');
   const original=new URL('https://example.test/'+language+path);
   assert.equal(target.pathname.split('/')[1],['ru','ky','en','zh','tr','ar'][index]);
   assert.equal(target.pathname.split('/')[2],original.pathname.split('/')[2]);
   assert.deepEqual([...target.searchParams],[...original.searchParams]);
  }
  assert.ok(html.includes('class="language-flag" src="data:image/svg+xml;base64,'));
  assert.ok(html.includes('aria-controls="main-navigation"'));
  if(language==='ar')assert.ok(html.includes('dir="rtl"'));
 }
}
const callbacks={},classes=new Set();let focused='';
const picker={open:true,contains:target=>target==='inside',querySelector:()=>({focus(){focused='language'}})};
const menu={addEventListener:(type,cb)=>callbacks.menu=cb,setAttribute:(name,value)=>menu[name]=value,focus(){focused='menu'}};
const nav={classList:{toggle(k){if(classes.has(k))classes.delete(k);else classes.add(k)},contains:k=>classes.has(k),remove:k=>classes.delete(k)}};
const detail={open:false,matches:selector=>selector==='.service-detail'};
const document={getElementById:id=>id==='initial'?{textContent:'{"t":{},"suffix":""}'}:id==='service-2'?detail:null,querySelector:selector=>({'#language-picker':picker,'#menu':menu,'.nav':nav}[selector]||null),addEventListener:(name,cb)=>callbacks[name]=cb};
new vm.Script(fs.readFileSync(new URL('../client.js',import.meta.url),'utf8')).runInContext(vm.createContext({document,location:{hash:'#service-2'}}));
assert.equal(detail.open,true);
callbacks.menu({currentTarget:menu});assert.equal(classes.has('open'),true);assert.equal(menu['aria-expanded'],true);assert.equal(picker.open,false);
callbacks.keydown({key:'Escape'});assert.equal(classes.has('open'),false);assert.equal(menu['aria-expanded'],'false');assert.equal(focused,'menu');
picker.open=true;callbacks.click({target:'inside'});assert.equal(picker.open,true);callbacks.click({target:'outside'});assert.equal(picker.open,false);
picker.open=true;callbacks.keydown({key:'Escape'});assert.equal(picker.open,false);assert.equal(focused,'language');
console.log('PASS: six-language links retain page and enquiry context; active language, inline flags, Arabic direction, mobile menu, keyboard dismissal, outside-click and linked service expansion.');
