/* 汉语文法：オフラインでも起動できるように、ページ一式を端末に保存する。
   保存済みのものをすぐ表示し、裏で新しい版を取りに行く（次回の起動から反映）。 */
var CACHE='hanyu-v1';
var FILES=['./','index.html','icon-180.png','icon-192.png','manifest.webmanifest'];
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(FILES.map(function(f){
      return fetch(f,{cache:'no-cache'}).then(function(r){if(r&&r.ok&&!r.redirected)return c.put(f,r)}).catch(function(){});
    }));
  }));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k.indexOf('hanyu-')===0&&k!==CACHE}).map(function(k){return caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url;try{url=new URL(req.url)}catch(err){return}
  if(url.origin!==self.location.origin)return;
  /* ページ側が「取り直し」を指定したとき（更新ボタン・再読み込み）は、先に通信を試す */
  var fresh=req.cache==='reload'||req.cache==='no-cache'||req.cache==='no-store';
  e.respondWith(caches.open(CACHE).then(function(c){
    var net=fetch(req).then(function(res){
      if(res&&res.ok&&res.type==='basic'&&!res.redirected)c.put(req,res.clone());
      return res;
    });
    var cached=function(){return c.match(req,{ignoreSearch:true})};
    if(fresh)return net.catch(function(err){return cached().then(function(hit){if(hit)return hit;throw err})});
    return cached().then(function(hit){
      if(hit){e.waitUntil(net.catch(function(){}));return hit}
      return net;
    });
  }));
});
