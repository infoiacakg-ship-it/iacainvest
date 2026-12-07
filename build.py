import pathlib,json,base64,hashlib
p=pathlib.Path(__file__).parent
styles='\n'.join((p/'styles'/name).read_text() for name in ['site.css','admin.css','auth.css'])
icons={}
for name,content_type in [('favicon.png','image/png'),('favicon.ico','image/vnd.microsoft.icon'),('logo-emblem.png','image/png'),('logo-text-navy.png','image/png'),('logo-text-white.png','image/png')]:
 data=(p/'assets'/name).read_bytes()
 icons['/'+name]={'base64':base64.b64encode(data).decode(),'type':content_type,'etag':'\"'+hashlib.sha256(data).hexdigest()+'\"'}
favicon_version=hashlib.sha256((p/'assets/favicon.png').read_bytes()).hexdigest()[:12]
template=(p/'page.html').read_text().replace('__STYLES__',styles).replace('__FAVICON_VERSION__',favicon_version)
out='const FAVICONS='+json.dumps(icons)+';\nconst D='+ (p/'translations.json').read_text()+';\nconst FLAGS='+ (p/'flags.json').read_text()+';\nconst TEMPLATE='+json.dumps(template)+';\nconst CLIENT_PUBLIC='+json.dumps((p/'client.js').read_text())+';\nconst CLIENT='+json.dumps((p/'client.js').read_text()+';\n'+(p/'auth-client.js').read_text()+';\n'+(p/'admin-client.js').read_text())+';\n'+(p/'project-lists.js').read_text()+';\n'+(p/'seo-server.js').read_text()+';\n'+(p/'drive-sync-server.js').read_text()+';\n'+(p/'news-sync-server.js').read_text()+';\n'+(p/'intake-security.js').read_text()+';\n'+(p/'favicon-server.js').read_text()+';\n'+(p/'media-server.js').read_text()+';\n'+(p/'admin-auth.js').read_text()+';\n'+(p/'backup-server.js').read_text()+';\n'+(p/'notifications-server.js').read_text()+';\n'+(p/'whatsapp-server.js').read_text()+';\n'+(p/'maksat-server.js').read_text()+';\n'+(p/'cms-server.js').read_text()+';\n'+(p/'server.js').read_text()
(p/'dist/server/index.js').write_text(out)
(p/'dist/.openai').mkdir(exist_ok=True)
(p/'dist/.openai/hosting.json').write_text((p/'.openai/hosting.json').read_text())
# Self-hosted Cloudflare Worker build (own account, no OpenAI Sites ingress).
# Same application, wrapped by selfhost-auth.js which strips forgeable platform headers.
marker='\nexport default {'
assert out.count(marker)==1, 'server.js export marker not found'
selfhost=out.replace(marker,'\nconst iacaApp={')+';\n'+(p/'selfhost-auth.js').read_text()
(p/'dist/selfhost').mkdir(parents=True,exist_ok=True)
(p/'dist/selfhost/index.js').write_text(selfhost)
