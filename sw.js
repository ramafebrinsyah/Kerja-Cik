const CACHE='lapangan-v4';
const ASSETS=['./','index.html','ceklist.html','home.js','sync.js','peerjs.min.js','laptop.css','proyek.js','dokumentasi.html','peta.html','app.css','theme.css','folder.css','geo.js','peta.js','menu.js','manifest.webmanifest','icon.svg'];
const LIBS=[
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://unpkg.com/exifr@7.1.3/dist/full.umd.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all([...ASSETS,...LIBS].map(u=>c.add(u).catch(()=>{})))));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('lapangan-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET') return;
  const own=new URL(r.url).origin===location.origin;
  if(!own && !LIBS.includes(r.url)) return;
  const net=()=>fetch(r).then(res=>{ if(res.ok||res.type==='opaque'){ const c=res.clone(); caches.open(CACHE).then(x=>x.put(r,c)); } return res; });
  e.respondWith(own ? net().catch(()=>caches.match(r,{ignoreSearch:true})) : caches.match(r).then(m=>m||net()));
});
