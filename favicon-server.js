// Public, build-versioned icons. No authentication or storage access is required by crawlers.
function faviconResponse(request,pathname){
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 const asset=FAVICONS[pathname];
 if(!asset)return new Response('Not found',{status:404});
 const headers={'Content-Type':asset.type,'Cache-Control':'public, max-age=86400','ETag':asset.etag,'X-Content-Type-Options':'nosniff'};
 if(request.headers.get('If-None-Match')===asset.etag)return new Response(null,{status:304,headers});
 const bytes=Uint8Array.from(atob(asset.base64),character=>character.charCodeAt(0));
 return new Response(bytes,{headers:{...headers,'Content-Length':String(bytes.length)}})
}
