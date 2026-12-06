// 页面与脚本使用同一版本的缓存。修改应用资源时同步提升 CACHE 版本号。
const CACHE='bread-notes-v20';
const ASSETS=['./','./index.html','./css/style.css','./js/calc.js','./js/app.js','./js/store.js','./js/library.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png'];
ASSETS.push('./js/stories.js','./js/story-subject-worker.js','./assets/fonts/MaShanZheng-Regular.ttf','./assets/fonts/LongCang-Regular.ttf');
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bread-notes-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  if(req.mode==='navigate'){
    e.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(response=>response||fetch(req)));
    return;
  }
  e.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(response=>response||fetch(req)));
});
