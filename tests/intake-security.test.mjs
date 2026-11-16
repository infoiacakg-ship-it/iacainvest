import fs from 'node:fs';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
class Bucket{data=new Map();n=0;async get(k){const o=this.data.get(k);return o?{etag:o.etag,json:async()=>JSON.parse(o.value)}:null}async put(k,value,options={}){const old=this.data.get(k),c=options.onlyIf;if(c?.etagMatches&&old?.etag!==c.etagMatches)return null;if(c?.etagDoesNotMatch==='*'&&old)return null;const etag=String(++this.n);this.data.set(k,{value,etag});return {etag}}async delete(k){this.data.delete(k)}async list({prefix,limit=1000}){const keys=[...this.data.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit);return {objects:keys.map(key=>({key}))}}}
const BUCKET=new Bucket(),env={BUCKET,ADMIN_USER_IDS:'owner',INTAKE_ENABLED:'true',INTAKE_HMAC_SECRET:'qa-only-secret-not-for-production'},origin='https://example.test',ip='198.51.100.23';
const send=(data,network=ip)=>app.fetch(new Request(origin+'/api/enquiries',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':network},body:JSON.stringify(data)}),env);
await BUCKET.put('intake-limits/000000000001-test',JSON.stringify({count:10}));
assert.equal((await send(null)).status,400);assert.ok(!BUCKET.data.has('intake-limits/000000000001-test'));
assert.equal((await send({website:'spam'})).status,200);assert.equal([...BUCKET.data.keys()].filter(k=>k.startsWith('enquiries/')).length,0);
const data={name:'QA security test',email:'qa@example.invalid',message:'QA',consent:true,lang:'ru',type:'contact'};
assert.equal((await send({...data,consent:'true'})).status,400);assert.equal((await send({...data,message:{x:1}})).status,400);
for(let i=0;i<10;i++)assert.equal((await send({...data,message:'QA '+i})).status,201);
assert.equal((await send({...data,message:'Over the limit'})).status,429);
assert.equal((await send({...data,message:'Different visitor'},'198.51.100.24')).status,201);
const records=[...BUCKET.data.entries()].filter(([key])=>key.startsWith('enquiries/')).map(([,o])=>JSON.parse(o.value));assert.equal(records.length,11);
for(const record of records){assert.ok(Date.parse(record.expiresAt)>Date.now()+364*24*60*60*1000);assert.ok(Math.abs(Date.parse(record.consentAt)-Date.parse(record.createdAt))<500)}
assert.ok(!JSON.stringify([...BUCKET.data.entries()]).includes(ip));
const expiredId=crypto.randomUUID();await BUCKET.put('enquiries/'+expiredId,JSON.stringify({id:expiredId,createdAt:'2020-01-01T00:00:00Z',expiresAt:'2021-01-01T00:00:00Z'}));
const r=await app.fetch(new Request(origin+'/api/admin/enquiries',{headers:{'oai-authenticated-user-id':'owner'}}),env);assert.equal(r.status,200);const rows=await r.json();assert.ok(!rows.items.some(x=>x.id===expiredId));assert.ok(!BUCKET.data.has('enquiries/'+expiredId));
assert.equal((await app.fetch(new Request(origin+'/api/admin/enquiries'),env)).status,403);
console.log('PASS: strict consent and payload checks, anonymous honeypot, per-visitor request limits, no stored raw IPs, retention timestamps, expired-record cleanup and administrator-only enquiry access.');
