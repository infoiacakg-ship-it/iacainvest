import fs from 'node:fs';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const settings={revision:'test',data:{contacts:{email:'qa@example.test',phone:'',whatsapp:'+996 555 123 456',telegram:'',wechat:''}}};let writes=0;
const BUCKET={get:async key=>key==='cms/site.json'?{json:async()=>settings}:null,list:async()=>({objects:[]}),put:async()=>{writes++;return {etag:'test'}}};
const env={BUCKET,ADMIN_USER_IDS:'owner'},origin='https://example.test';
for(const lang of ['ru','ky','en','zh','tr','ar'])for(const route of ['investors','entrepreneurs','contacts']){const r=await app.fetch(new Request(origin+'/'+lang+'/'+route),env);assert.equal(r.status,200);const html=await r.text();assert.ok(html.includes('launch-contact-panel'));assert.ok(!/<form\b[^>]*id="enquiry"/.test(html));assert.ok(html.includes('https://wa.me/996555123456'));assert.ok(html.includes('mailto:qa@example.test'))}
for(const endpoint of ['settings','content/ru','projects','news','pages','enquiries']){const r=await app.fetch(new Request(origin+'/api/admin/'+endpoint),env);assert.equal(r.status,403)}
let r=await app.fetch(new Request(origin+'/api/enquiries',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'QA',message:'QA',email:'qa@example.test',consent:true})}),env);assert.equal(r.status,503);assert.equal(writes,0);
r=await app.fetch(new Request(origin+'/ru/contacts'),{...env,INTAKE_ENABLED:'true'});let html=await r.text();assert.ok(/<form\b[^>]*id="enquiry"/.test(html));assert.ok(!html.includes('<section class="form-panel launch-contact-panel">'));
r=await app.fetch(new Request(origin+'/ru/contacts'),{BUCKET,INTAKE_ENABLED:'true'});html=await r.text();assert.ok(html.includes('launch-contact-panel'));assert.ok(!/<form\b[^>]*id="enquiry"/.test(html));
r=await app.fetch(new Request(origin+'/ru/admin'),env);html=await r.text();assert.ok(!html.includes('id="admin-app"'));assert.ok(html.includes('/signin-with-chatgpt'));
console.log('PASS: initial launch shows working contact links across six languages, hides disabled forms, performs no intake writes and protects administrator endpoints from anonymous visitors.');
