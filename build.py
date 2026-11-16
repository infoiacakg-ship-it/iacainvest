import pathlib,json
p=pathlib.Path(__file__).parent
styles='\n'.join((p/'styles'/name).read_text() for name in ['site.css','budgets.css','contacts.css','investors.css','admin.css','auth.css'])
template=(p/'page.html').read_text().replace('__STYLES__',styles)
out='const D='+ (p/'translations.json').read_text()+';\nconst FLAGS='+ (p/'flags.json').read_text()+';\nconst TEMPLATE='+json.dumps(template)+';\nconst CLIENT='+json.dumps((p/'client.js').read_text()+';\n'+(p/'auth-client.js').read_text()+';\n'+(p/'admin-client.js').read_text())+';\n'+(p/'intake-security.js').read_text()+';\n'+(p/'media-server.js').read_text()+';\n'+(p/'admin-auth.js').read_text()+';\n'+(p/'backup-server.js').read_text()+';\n'+(p/'notifications-server.js').read_text()+';\n'+(p/'cms-server.js').read_text()+';\n'+(p/'server.js').read_text()
(p/'dist/server/index.js').write_text(out)
(p/'dist/.openai').mkdir(exist_ok=True)
(p/'dist/.openai/hosting.json').write_text((p/'.openai/hosting.json').read_text())
