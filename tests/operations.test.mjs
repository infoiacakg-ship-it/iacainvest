import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const source=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
class Bucket {
 data=new Map();n=0;
 async get(key){const value=this.data.get(key);if(!value)return null;return {etag:value.etag,size:value.bytes.length,body:new Response(value.bytes).body,json:async()=>JSON.parse(new TextDecoder().decode(value.bytes)),arrayBuffer:async()=>value.bytes.slice().buffer}}
 async put(key,input,options={}){const old=this.data.get(key),condition=options.onlyIf;if(condition?.etagMatches&&old?.etag!==condition.etagMatches||condition?.etagDoesNotMatch==='*'&&old)return null;const bytes=new Uint8Array(await new Response(input).arrayBuffer()),etag=String(++this.n);this.data.set(key,{bytes,etag});return {etag}}
 async delete(key){this.data.delete(key)}
 async list({prefix,limit=1000,cursor}){const keys=[...this.data.keys()].filter(key=>key.startsWith(prefix)).sort(),start=Number(cursor||0);return {objects:keys.slice(start,start+limit).map(key=>({key,size:this.data.get(key).bytes.length})),truncated:start+limit<keys.length,cursor:String(start+limit)}}
}
const BUCKET=new Bucket(),env={BUCKET,ADMIN_USER_IDS:'owner',ADMIN_PASSWORD_PEPPER:'test-only-encryption-secret-not-production',INTAKE_ENABLED:'true'},origin='https://iaca.test';
const call=(path,method='GET',data,owner=true)=>app.fetch(new Request(origin+path,{method,headers:{...(owner?{'oai-authenticated-user-id':'owner'}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)}),env);
const admin=(path,method='GET',data)=>call('/api/admin/'+path,method,data);
for(const path of ['backups','backups/export','notifications'])assert.equal((await call('/api/admin/'+path,'GET',undefined,false)).status,403);
const home=await call('/ru'),html=await home.text(),csp=home.headers.get('Content-Security-Policy'),nonce=html.match(/<script nonce="([a-f0-9]+)">/)[1];
assert.ok(csp.includes("'nonce-"+nonce+"'"));assert.ok(!csp.split(';')[1].includes('unsafe-inline'));assert.ok(csp.includes("object-src 'none'"));assert.equal(home.headers.get('Strict-Transport-Security'),'max-age=31536000');
const second=await(await call('/ru')).text();assert.ok(!second.includes('nonce="'+nonce+'"'));
const www=await app.fetch(new Request('https://www.iacainvest.com/en/projects?budget=up-to-100k'),env);assert.equal(www.status,308);assert.equal(www.headers.get('location'),'https://iacainvest.com/en/projects?budget=up-to-100k');
const oversized=await call('/api/admin/content/ru','PUT',{values:{intro:'a'.repeat(400001)}});assert.equal(oversized.status,413);assert.equal(oversized.headers.get('X-Content-Type-Options'),'nosniff');
let response=await admin('projects','POST',{lang:'ru',title:'Version one',body:'Original description',amountUSD:500000});assert.equal(response.status,201);let project=await response.json();
response=await admin('projects/'+project.id,'PUT',{...project,title:'Version two'});assert.equal(response.status,200);project=await response.json();
let backups=await(await admin('backups')).json();assert.equal(backups.items.length,1);assert.equal(backups.items[0].title,'Version one');
assert.equal((await admin('projects/'+project.id,'DELETE')).status,200);backups=await(await admin('backups')).json();assert.equal(backups.items.length,2);
const deleted=backups.items.find(x=>x.title==='Version two'),preview=await(await admin('backups/'+deleted.id)).json();assert.equal(preview.currentETag,null);
assert.equal((await admin('backups/'+deleted.id+'/restore','POST',{expectedETag:'stale'})).status,409);
assert.equal((await admin('backups/'+deleted.id+'/restore','POST',{expectedETag:preview.currentETag})).status,200);
const restored=await(await admin('projects')).json();assert.equal(restored.items[0].title,'Version two');assert.notEqual(restored.items[0].revision,project.revision);
const original=backups.items.find(x=>x.title==='Version one'),oldPreview=await(await admin('backups/'+original.id)).json();assert.equal((await admin('backups/'+original.id+'/restore','POST',{expectedETag:oldPreview.currentETag})).status,200);assert.equal((await admin('backups/'+original.id+'/restore','POST',{expectedETag:oldPreview.currentETag})).status,409);
const mediaID=crypto.randomUUID(),image=Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3]);
await BUCKET.put('uploads-meta/'+mediaID+'.json',JSON.stringify({id:mediaID,name:'original.png',type:'image/png',size:image.length}));await BUCKET.put('uploads-data/'+mediaID,image);
assert.equal((await admin('media/'+mediaID,'DELETE')).status,200);assert.ok(!BUCKET.data.has('uploads-data/'+mediaID));
backups=await(await admin('backups')).json();const mediaBackup=backups.items.find(x=>x.kind==='media');assert.ok(mediaBackup);
assert.equal((await admin('backups/'+mediaBackup.id+'/restore','POST',{expectedETag:null})).status,200);assert.deepEqual(BUCKET.data.get('uploads-data/'+mediaID).bytes,image);
const expiredBackup=crypto.randomUUID();await BUCKET.put('backups/versions/'+expiredBackup+'.json',JSON.stringify({id:expiredBackup,kind:'record',expiresAt:'2000-01-01'}));await admin('backups');assert.ok(!BUCKET.data.has('backups/versions/'+expiredBackup+'.json'));
await BUCKET.put('auth/private.json','private-password-test');await BUCKET.put('integrations/private.json','private-API-key-test');
const activeID=crypto.randomUUID(),expiredID=crypto.randomUUID();await BUCKET.put('enquiries/'+activeID,JSON.stringify({id:activeID,name:'Private active applicant',expiresAt:new Date(Date.now()+86400000).toISOString()}));await BUCKET.put('enquiries/'+expiredID,JSON.stringify({id:expiredID,name:'Expired applicant must not export',expiresAt:'2000-01-01'}));
const archive=await admin('backups/export');assert.equal(archive.headers.get('Content-Type'),'application/zip');assert.ok(archive.headers.get('Content-Disposition').includes('attachment'));const zip=Buffer.from(await archive.arrayBuffer());
execFileSync('python',['-c',`import sys,io,zipfile,json
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None
assert all(i.date_time[:3] == (1980,1,1) for i in z.infolist())
names=z.namelist();assert 'manifest.json' in names and 'site-baseline.json' in names
assert not any('/auth/' in n or '/integrations/' in n for n in names)
assert 'data/enquiries/${activeID}' in names and 'data/enquiries/${expiredID}' not in names
assert z.read('data/uploads-data/${mediaID}') == bytes([137,80,78,71,13,10,26,10,1,2,3])
manifest=json.loads(z.read('manifest.json'));assert set(manifest['files']) == set(n[5:] for n in names if n.startswith('data/'))
`],{input:zip});
console.log('PASS: nonce CSP, protected error responses, canonical www redirect, bounded JSON, private version history, conflict-safe record/media restoration, expiry and independently validated ZIP export with exact bytes and no secrets.');
// All mail delivery below uses a local stub. No provider or real recipient is contacted.
const realFetch=globalThis.fetch,captured=[];let fail=false;
globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');captured.push({headers:options.headers,body:JSON.parse(options.body)});return new Response('{}',{status:fail?503:200})};
try{
 let settings=await(await admin('notifications')).json();assert.equal(settings.enabled,false);
 const key='re_test_only_1234567890123456';
 response=await admin('notifications/configure','POST',{revision:settings.revision,from:'notifications@iacainvest.com',to:'owner@example.invalid',apiKey:key,enabled:true});assert.equal(response.status,400);
 response=await admin('notifications/configure','POST',{revision:settings.revision,from:'notifications@iacainvest.com',to:'owner@example.invalid',apiKey:key,enabled:false});assert.equal(response.status,200);settings=await response.json();assert.ok(settings.hasKey);assert.ok(!JSON.stringify(settings).includes(key));
 assert.ok(!new TextDecoder().decode(BUCKET.data.get('integrations/email.json').bytes).includes(key));
 response=await admin('notifications/test','POST',{revision:settings.revision});assert.equal(response.status,200);settings=await response.json();assert.equal(settings.enabled,true);assert.equal(captured.length,1);assert.equal(captured[0].headers.Authorization,'Bearer '+key);
 fail=true;response=await call('/api/enquiries','POST',{name:'Private applicant name',email:'private@applicant.invalid',message:'Private investment proposal',consent:true,lang:'ru'},false);assert.equal(response.status,201);const accepted=await response.json();assert.ok(BUCKET.data.has('enquiries/'+accepted.id));
 const pending=JSON.parse(new TextDecoder().decode(BUCKET.data.get('notification-outbox/'+accepted.id+'.json').bytes));assert.equal(pending.status,'pending');assert.equal(pending.attempts,1);
 const message=captured.at(-1).body.text;assert.ok(message.includes(accepted.id));for(const secret of ['Private applicant name','private@applicant.invalid','Private investment proposal'])assert.ok(!message.includes(secret));
 fail=false;assert.equal((await admin('notifications/retry','POST',{})).status,200);const sent=JSON.parse(new TextDecoder().decode(BUCKET.data.get('notification-outbox/'+accepted.id+'.json').bytes));assert.equal(sent.status,'sent');const count=captured.length;await admin('notifications/retry','POST',{});assert.equal(captured.length,count);
 const status=await(await admin('notifications')).json();assert.ok(!JSON.stringify(status).includes(key));assert.ok(status.last.ok);
 response=await app.fetch(new Request(origin+'/api/admin/notifications/configure',{method:'POST',headers:{'oai-authenticated-user-id':'owner',Origin:'https://evil.invalid','Content-Type':'application/json'},body:'{}'}),env);assert.equal(response.status,403);
}finally{globalThis.fetch=realFetch}
console.log('PASS: owner-only mail configuration, encrypted API key, tested opt-in, notification privacy, accepted enquiries surviving provider failures, private retries and no duplicate sent-message retries.');
// Execute the delivered CMS handlers against controlled form/DOM fixtures.
const vm=await import('node:vm'),client=fs.readFileSync(new URL('../admin-client.js',import.meta.url),'utf8'),operationsUI=client.slice(client.indexOf('async function backupsPanel(){'),client.indexOf('async function render(){'));
const nodes=new Map(),contentNode={innerHTML:''},uiState={dirty:false},calls=[],messages=[];let enabled=false;
const node=selector=>{if(selector==='#cms-content')return contentNode;const id=selector.slice(1);if(!contentNode.innerHTML.includes('id="'+id+'"'))return null;if(!nodes.has(selector))nodes.set(selector,{disabled:false});return nodes.get(selector)};
const uiApi=async(path,method='GET',data)=>{calls.push({path,method,data});if(path==='notifications/configure')return {};if(path==='notifications/test'){enabled=true;return {}}if(path==='notifications')return {revision:'fixture-revision',enabled,hasKey:true,from:'notifications@iacainvest.com',to:'owner@example.invalid',last:null};if(path==='backups')return {items:[],cursor:null};throw Error('Unexpected UI request '+path)};
class FixtureFormData{constructor(form){this.values=form.values}get(key){return this.values[key]??''}has(key){return key in this.values}}
const context=vm.createContext({state:uiState,$:node,$$:()=>[],api:uiApi,escape:String,status:(...args)=>messages.push(args),button:(text,attrs)=>'<button '+attrs+'>'+text+'</button>',field:(label,name,value,kind)=>'<input name="'+name+'" type="'+kind+'" value="'+value+'">',FormData:FixtureFormData,confirm:()=>true});new vm.Script(operationsUI).runInContext(context);
await context.notificationsPanel();assert.ok(contentNode.innerHTML.includes('type="password"'));const submit={disabled:false},form={values:{from:'notifications@iacainvest.com',to:'owner@example.invalid',apiKey:'re_private_fixture_key_123456'},querySelector:()=>submit};await node('#cms-notifications-form').onsubmit({preventDefault(){},target:form});assert.equal(calls.find(x=>x.path==='notifications/configure').method,'POST');assert.equal(calls.find(x=>x.path==='notifications/configure').data.apiKey,form.values.apiKey);assert.equal(uiState.dirty,false);assert.equal(submit.disabled,false);
await node('#cms-notifications-test').onclick({currentTarget:node('#cms-notifications-test')});assert.equal(enabled,true);assert.ok(contentNode.innerHTML.includes('Уведомления включены'));assert.ok(!contentNode.innerHTML.includes(form.values.apiKey));
await context.backupsPanel();assert.ok(contentNode.innerHTML.includes('href="/api/admin/backups/export" download'));assert.ok(contentNode.innerHTML.includes('История появится'));
console.log('PASS: actual CMS notification form posts the private key, test action enables notifications, no key is rendered back, and the backup panel uses an authenticated archive download.');
