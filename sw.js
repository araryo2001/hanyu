/* 多言語学習：オフラインでも起動できるように、ページ一式を端末に保存する。
   VER は、公開するたびに index.html と同じ版にする（ブラウザーは、このファイルが変わったことで新しい版に気づく）。
   ・開いたとき … 新しい版が出ていないかを先に短い時間だけ確かめ、出ていれば新しい版を、なければ保存済みのものを表示する
   ・通信できないとき・遅いとき … 保存済みのものを表示する */
var VER='2027.01.02-55';
var CACHE='hanyu-2';
var PAGE=new URL('./',self.location.href).href;
var FILES=['icon-180.png','icon-192.png','manifest.webmanifest'];
var BORN=Date.now();
function num(v){var m=/-(\d+)$/.exec(v||'');return m?+m[1]:0}
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}
function ver(res){return res&&res.headers.get('X-Hanyu')||''}
/* ページを取り、最後まで届いていることを確かめる */
function get(u,mode){
  return fetch(u,{cache:mode}).then(function(r){if(!r.ok)throw new Error('http');return r.text()}).then(function(t){
    var m=/name="hanyu-version" content="([^"]+)"/.exec(t);
    return {t:t,v:m&&/<\/html>\s*$/.test(t)?m[1]:''};
  });
}
/* 学んでいる言語のデータ（en-….txt など）を先に取っておく。
   ページだけが新しくなって、データが無いまま通信できない所で開かれることがないようにする。
   端末に前のデータが残っている言語＝学んでいる言語 とみなす */
var DATA=/^(zh|en|ko)-[0-9a-f]+\.txt$/;
function last(u){return new URL(u).pathname.split('/').pop()}
function ahead(c,t){
  var m=/<script[^>]* id="d-files">([^<]*)</.exec(t),n;
  try{n=m?JSON.parse(m[1]):{}}catch(e){n={}}
  return c.keys().then(function(ks){
    var have=ks.map(function(k){return last(k.url)}).filter(function(f){return DATA.test(f)});
    return Promise.all(Object.keys(n).map(function(l){
      var f=n[l].f;
      if(!f||have.indexOf(f)>=0||!have.some(function(x){return x.indexOf(l+'-')===0}))return;
      return fetch(PAGE+f).then(function(r){if(!r.ok)throw new Error('http');return r.text()}).then(function(x){
        if(!/\nend\s*$/.test(x))throw new Error('cut');
        return c.put(PAGE+f,new Response(x,{headers:{'Content-Type':'text/plain; charset=utf-8'}}));
      });
    }));
  });
}
/* 版 v 以上のページを保存する。near のときは、ブラウザーに残っているものが使えるかを先に見る */
function save(c,v,near){
  var far=function(){return get(PAGE+'?v='+encodeURIComponent(v),'no-store')};
  return (near?get(PAGE,'force-cache').then(function(p){return num(p.v)>=num(v)?p:far()},far):far()).then(function(p){
    if(!p.v||num(p.v)<num(v))throw new Error('page');
    var res=new Response(p.t,{headers:{'Content-Type':'text/html; charset=utf-8','X-Hanyu':p.v}});
    return ahead(c,p.t).then(function(){return c.put(PAGE,res.clone())}).then(function(){return res});
  });
}
/* いま公開されている版（このファイルの VER を読むだけなので、通信はわずか） */
function latest(){
  return fetch(self.location.href,{cache:'no-store'}).then(function(r){return r.ok?r.text():''}).then(function(t){
    var m=/VER='([^']+)'/.exec(t);return m?m[1]:'';
  }).catch(function(){return ''});
}
function page(e){
  return caches.open(CACHE).then(function(c){
    return c.match(PAGE).then(function(hit){
      if(!hit){
        e.waitUntil(save(c,VER,true).catch(function(){}));
        return fetch(e.request);
      }
      if(self.navigator&&self.navigator.onLine===false)return hit;
      return Promise.race([latest(),wait(1500)]).then(function(v){
        if(!v||num(v)<=num(ver(hit)))return hit;
        var job=save(c,v);
        e.waitUntil(job.catch(function(){}));
        return Promise.race([job,wait(3000)]).then(function(r){return r||hit},function(){return hit});
      });
    });
  }).catch(function(){return fetch(e.request)});
}
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.match(PAGE).then(function(hit){return num(ver(hit))>=num(VER)?0:save(c,VER,true)}).then(function(){
      return Promise.all(FILES.map(function(f){
        return fetch(f,{cache:'no-cache'}).then(function(r){if(r.ok)return c.put(PAGE+f,r)}).catch(function(){});
      }).concat(old(c)));
    });
  }));
});
/* 版 -23 までの仕組み（hanyu-v1）が動き続けている間も新しい版が出るように、そちらの保存分も入れ替えておく。
   アドレスに ?… が付いた古い保存分が残っていると、それが先に使われてしまうので消す */
function old(c){
  return caches.has('hanyu-v1').then(function(has){
    if(!has)return;
    return caches.open('hanyu-v1').then(function(o){
      return o.keys().then(function(ks){
        return Promise.all(ks.filter(function(k){return new URL(k.url).search}).map(function(k){return o.delete(k)}));
      }).then(function(){return c.match(PAGE)}).then(function(r){
        if(r)return o.put(PAGE+'index.html',r.clone()).then(function(){return o.put(PAGE,r)});
      });
    });
  }).catch(function(){});
}
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k.indexOf('hanyu-')===0&&k!==CACHE}).map(function(k){return caches.delete(k)}));
  }).then(function(){return self.clients.claim()}).then(function(){tell()}));
});
/* 開いたままの画面に、新しくなったことを知らせる。
   版 -23 までの画面は返事をしない（自分では切り替えられない）ので、ここで読み込み直す。
   開いてから時間がたっているときは、学習の途中かもしれないので触らない（次に開いたときに新しくなる）。
   画面が見えているか（visibilityState）は、事実と違う値が来ることがあるので、条件にしない。
   読み込み直しは、この sw.js の起動（activate）が終わるまで始まらない。起動のほうで終わりを待つと、待ち合って止まるので、待たない */
function tell(){
  self.clients.matchAll({type:'window'}).then(function(cs){
    cs.forEach(function(cl){
      new Promise(function(res){
        var ch=new MessageChannel();
        ch.port1.onmessage=function(){res(true)};
        cl.postMessage({hanyu:VER},[ch.port2]);
        setTimeout(function(){res(false)},1200);
      }).then(function(ok){
        if(!ok&&cl.navigate&&Date.now()-BORN<20000)return cl.navigate(PAGE);
      }).catch(function(){});
    });
  }).catch(function(){});
}
self.addEventListener('fetch',function(e){
  var req=e.request,url;
  if(req.method!=='GET')return;
  try{url=new URL(req.url)}catch(err){return}
  if((url.origin+url.pathname).indexOf(PAGE)!==0)return;
  var p=(url.origin+url.pathname).slice(PAGE.length);
  if(p===''||p==='index.html'){
    /* アドレスに ?… が付いていても、同じページとして扱う。アプリの中からの取り込み（navigate 以外）は、そのまま通信させる */
    if(req.mode==='navigate')e.respondWith(page(e));
    return;
  }
  if(FILES.indexOf(p)<0)return;
  e.respondWith(caches.open(CACHE).then(function(c){return c.match(PAGE+p)}).then(function(hit){return hit||fetch(req)},function(){return fetch(req)}));
});
