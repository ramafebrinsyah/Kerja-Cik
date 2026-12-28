/* Sinkron antarperangkat: data dan foto dikirim langsung lewat WebRTC.
   Server PeerJS hanya dipakai untuk mempertemukan dua perangkat lewat kode.
   Data digabung per id, versi terbaru yang dipakai, tidak ada yang dihapus. */
(()=>{
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PRE='kerjacik-', CHUNK=16000, HIGH=1<<20;
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
const okId=x=>typeof x==='string'&&/^[\w-]{1,64}$/.test(x);
const stamp=r=>r?(r.updatedAt||r.ts||r.createdAt||0):-1;
const devName=()=>/iPhone/.test(navigator.userAgent)?'iPhone':/iPad/.test(navigator.userAgent)?'iPad':/Android/.test(navigator.userAgent)?'HP Android':/Windows/.test(navigator.userAgent)?'Laptop Windows':/Mac/.test(navigator.userAgent)?'Mac':'Perangkat lain';
const enc=new TextEncoder(), dec=new TextDecoder();
const getOne=(db,s,k)=>run(db,s,'readonly',o=>o.get(k));
let ses=null;   /* sesi yang sedang berjalan */

/* ---------- Tampilan ---------- */
const head=t=>`<h2>${t}</h2>`;
const para=t=>`<p class="sync-p">${t}</p>`;
const btn=(id,t,c='')=>`<button class="btn ${c}" id="${id}">${t}</button>`;
function openSync(){
  if(ses) stop();
  show(head('Sinkron perangkat')+para('Buka Kerja-Cik di kedua perangkat, di WiFi yang sama. Pilih peran perangkat ini.')
    +btn('sy-host','Pilih proyek dan tampilkan kode','primary')+btn('sy-join','Masukkan kode')+btn('sy-x','Batal'));
  $('#sy-host').onclick=pickProjects; $('#sy-join').onclick=askCode; $('#sy-x').onclick=shut;
}
function pickProjects(){
  if(!list.length){ show(head('Belum ada proyek')+para('Tampilkan kode dari perangkat yang sudah punya proyek, lalu masukkan kodenya di sini.')+btn('sy-b','Kembali')); $('#sy-b').onclick=openSync; return; }
  show(head('Pilih proyek')+`<div class="sync-list">${list.map((g,i)=>{ const x=info(g); return `<label class="sync-row"><input type="checkbox" value="${i}"><span><b>${E(x.name)}</b><small>${x.its.length} item · ${x.photos.length} foto</small></span></label>`; }).join('')}</div>`
    +btn('sy-go','Tampilkan kode','primary')+btn('sy-b','Kembali'));
  const boxes=[...document.querySelectorAll('.sync-list input')];
  if(boxes.length===1) boxes[0].checked=true;
  const upd=()=>$('#sy-go').disabled=!boxes.some(b=>b.checked);
  boxes.forEach(b=>b.onchange=upd); upd();
  $('#sy-b').onclick=openSync;
  $('#sy-go').onclick=()=>host(boxes.filter(b=>b.checked).map(b=>{ const {c,d}=list[+b.value]; return {c:(c||d).id,d:(d||c).id}; }));
}
function askCode(){
  show(head('Masukkan kode')+para('Ketik 6 huruf/angka yang tampil di perangkat satunya.')
    +'<input id="sy-code" class="sync-in" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234">'
    +'<p class="sync-p" id="sy-err"></p>'+btn('sy-go','Sambungkan','primary')+btn('sy-b','Kembali'));
  const go=()=>{ const c=$('#sy-code').value.toUpperCase().replace(/[^A-Z0-9]/g,''); if(c.length!==6){ $('#sy-err').textContent='Kodenya harus 6 huruf/angka.'; return; } join(c); };
  $('#sy-go').onclick=go; $('#sy-b').onclick=openSync;
  $('#sy-code').onkeydown=e=>{ if(e.key==='Enter') go(); }; $('#sy-code').focus();
}
function wait(title,text){ show(head(title)+para(text)+btn('sy-x','Batal')); $('#sy-x').onclick=stopAndShut; }
function fail(text){
  if(!ses||ses.over) return;
  const got=ses.got; stop();
  show(head('Sinkron terhenti')+para(E(text))+(got?para(`${got} foto sudah tersimpan. Sinkron lagi untuk melanjutkan sisanya.`):'')+btn('sy-b','Coba lagi','primary')+btn('sy-x','Tutup'));
  $('#sy-b').onclick=openSync; $('#sy-x').onclick=shut; load();
}
function progress(){
  const s=ses; if(!s||s.over) return;
  if(!$('#sy-bar')){
    show(head('Menyinkronkan')+para(`Terhubung ke ${E(s.other)}. Jangan tutup aplikasi di kedua perangkat.`)
      +'<div class="progress"><div id="sy-bar" style="width:0"></div></div><p class="sync-p" id="sy-txt"></p>'+btn('sy-x','Hentikan'));
    $('#sy-x').onclick=stopAndShut;
  }
  const tot=s.toSend+s.toGet, n=s.sent+s.got;
  $('#sy-bar').style.width=(tot?n/tot*100:0)+'%';
  $('#sy-txt').textContent=tot?`Terkirim ${s.sent}/${s.toSend} · Diterima ${s.got}/${s.toGet} foto`:'Membandingkan data...';
}
function finish(){
  const s=ses; stop();
  const n=s.got+s.sent+s.recs;
  show(head(n?'Sinkron selesai':'Sudah sama')+para(n?`${s.got} foto diterima, ${s.sent} foto dikirim${s.recs?`, ${s.recs} data diperbarui`:''}.`:'Tidak ada data baru di kedua perangkat.')
    +(s.lost?para(`${s.lost} foto tidak bisa dibaca dari perangkat asalnya dan dilewati.`):'')+btn('sy-x','Selesai','primary'));
  $('#sy-x').onclick=shut; load();
}

/* ---------- Sambungan ---------- */
function newSession(role){
  ses={role,over:false,got:0,sent:0,toSend:0,toGet:0,recs:0,lost:0,last:Date.now(),other:'perangkat lain'};
  if(navigator.wakeLock) navigator.wakeLock.request('screen').then(l=>{ if(ses&&!ses.over) ses.lock=l; else l.release(); }).catch(()=>{});
  return ses;
}
function stop(){
  const s=ses; if(!s) return; s.over=true; ses=null;
  clearInterval(s.beat); clearTimeout(s.timer);
  if(s.lock) s.lock.release().catch(()=>{});
  /* beri waktu agar pesan terakhir sempat terkirim */
  setTimeout(()=>{ try{ s.peer&&s.peer.destroy(); }catch(e){} },600);
}
function stopAndShut(){ stop(); shut(); load(); }
const mkPeer=id=>{ const o={config:ICE,...(window.PEER_OPTS||{})}; return id?new Peer(id,o):new Peer(o); };
function peerErrors(s,peer){
  peer.on('disconnected',()=>{ if(ses===s&&!s.conn) setTimeout(()=>{ if(ses===s&&!peer.destroyed&&peer.disconnected) peer.reconnect(); },1000); });
  peer.on('error',e=>{
    if(ses!==s) return;
    if(e.type==='peer-unavailable') return fail('Kode tidak ditemukan. Pastikan kodenya masih tampil di perangkat satunya.');
    if(s.conn&&s.conn.open) return;
    if(['network','server-error','socket-error','socket-closed'].includes(e.type)) return fail('Tidak bisa menghubungi server kode. Periksa internetmu.');
    fail('Gagal tersambung. Pastikan kedua perangkat di WiFi yang sama. WiFi kantor atau hotel kadang memblokir sambungan ini.');
  });
}
const noPeer=()=>{ if(window.Peer) return false; alert('File peerjs.min.js belum ada di repo.'); return true; };

function host(pairs){
  if(noPeer()) return;
  const s=newSession('host'); s.pairs=pairs;
  const code=[...crypto.getRandomValues(new Uint8Array(6))].map(x=>ABC[x%ABC.length]).join('');
  wait('Menyiapkan kode','Sebentar...');
  const peer=s.peer=mkPeer(PRE+code); peerErrors(s,peer);
  peer.on('open',()=>{ if(ses!==s||s.conn) return;
    wait('Kode sinkron',`<span class="sync-code">${code.slice(0,3)} ${code.slice(3)}</span>Di perangkat satunya buka Kerja-Cik, ketuk tombol Sinkron, lalu Masukkan kode.`); });
  peer.on('connection',conn=>{
    if(ses!==s||s.conn){ conn.on('open',()=>conn.close()); return; }
    s.conn=conn; wire(s);
  });
}
function join(code){
  if(noPeer()) return;
  const s=newSession('join'); wait('Menyambungkan','Sebentar...');
  const peer=s.peer=mkPeer(); peerErrors(s,peer);
  s.timer=setTimeout(()=>{ if(ses===s&&!(s.conn&&s.conn.open)) fail('Tidak tersambung. Pastikan kedua perangkat di WiFi yang sama. WiFi kantor atau hotel kadang memblokir sambungan ini.'); },30000);
  peer.on('open',()=>{ if(ses!==s||s.conn) return; s.conn=peer.connect(PRE+code,{reliable:true,serialization:'raw'}); wire(s); });
}
function wire(s){
  const c=s.conn;
  c.on('open',()=>{
    if(ses!==s) return;
    clearTimeout(s.timer); s.last=Date.now();
    s.beat=setInterval(()=>{ if(ses!==s) return; if(Date.now()-s.last>30000) return fail('Sambungan terputus. Pastikan aplikasi tetap terbuka dan layar tidak terkunci.'); if(c.open&&!s.busy) c.send('{"t":"ping"}'); },4000);
    send(s,{t:'hello',name:devName()});
  });
  c.on('data',d=>{ if(ses!==s) return; s.last=Date.now(); feed(s,d); });
  c.on('close',()=>{ if(ses===s) fail('Perangkat satunya terputus atau menghentikan sinkron.'); });
  c.on('error',()=>{ if(ses===s) fail('Sambungan terputus.'); });
}

/* Satu pesan = kepala JSON + isi biner (opsional) yang dipecah kecil-kecil. Antrean menjaga urutan. */
function send(s,msg,body){
  s.q=(s.q||Promise.resolve()).then(async()=>{
    if(ses!==s) return;
    s.busy=true;
    try{
      s.conn.send(JSON.stringify({...msg,size:body?body.byteLength:0}));
      if(body) for(let o=0;o<body.byteLength;o+=CHUNK){
        while(ses===s&&s.conn.dataChannel&&s.conn.dataChannel.bufferedAmount>HIGH) await new Promise(r=>setTimeout(r,15));
        if(ses!==s) return;
        s.conn.send(body.slice(o,o+CHUNK));
      }
    }finally{ s.busy=false; }
  }).catch(e=>{ if(ses===s) fail('Gagal mengirim: '+e.message); });
  return s.q;
}
const sendJson=(s,t,obj)=>send(s,{t},enc.encode(JSON.stringify(obj)).buffer);
function feed(s,d){
  if(typeof d==='string'){
    let m; try{ m=JSON.parse(d); }catch(e){ return; }
    if(m.t==='ping') return;
    if(m.size>0){ if(m.size>300e6) return fail('Data tidak dikenali.'); s.rx={m,parts:[],n:0}; } else take(s,m,null);
    return;
  }
  const r=s.rx; if(!r) return;
  r.parts.push(d); r.n+=d.byteLength;
  if(r.n>=r.m.size){ s.rx=null; take(s,r.m,new Blob(r.parts)); }
}
function take(s,m,body){
  s.rq=(s.rq||Promise.resolve()).then(()=>ses===s&&handle(s,m,body)).catch(e=>{ if(ses===s) fail(e&&e.name==='QuotaExceededError'?'Penyimpanan perangkat ini penuh.':'Gagal menyimpan: '+(e&&e.message||e)); });
}

/* ---------- Penggabungan ---------- */
async function manifest(pairs){
  const cs=new Set(pairs.map(p=>p.c)), ds=new Set(pairs.map(p=>p.d));
  const its=(await all(C,'items')).filter(x=>cs.has(x.pid)), ids=new Set(its.map(x=>x.id));
  const meta=(s,f)=>{ const {blob,...r}=f; return {s,...r}; };
  return {pairs,
    projects:(await all(C,'projects')).filter(p=>cs.has(p.id)), p:(await all(D,'p')).filter(p=>ds.has(p.id)), items:its,
    photos:[...(await all(C,'photos')).filter(f=>ids.has(f.tid)).map(f=>meta('photos',f)),...(await all(D,'f')).filter(f=>ds.has(f.pid)).map(f=>meta('f',f))]};
}
const dbOf=s=>s==='f'?D:C;
async function mergeRec(s,db,store,r){
  if(!r||!okId(r.id)) return;
  const l=await getOne(db,store,r.id);
  let out=!l||stamp(r)>stamp(l)?r:l;
  if(l&&store==='p'){ const jobs=[...new Set([...(out.jobs||[]),...(l.jobs||[]),...(r.jobs||[])])]; if(jobs.length!==(out.jobs||[]).length) out={...out,jobs}; }
  if(out!==l){ await run(db,store,'readwrite',o=>o.put(out)); s.recs++; }
}
async function merge(s,m){
  const cs=new Set(s.pairs.map(p=>p.c)), ds=new Set(s.pairs.map(p=>p.d));
  for(const r of m.projects) if(cs.has(r.id)) await mergeRec(s,C,'projects',r);
  for(const r of m.p) if(ds.has(r.id)) await mergeRec(s,D,'p',r);
  for(const r of m.items) if(cs.has(r.pid)) await mergeRec(s,C,'items',r);
  const its=new Set((await all(C,'items')).filter(x=>cs.has(x.pid)).map(x=>x.id));
  const mine={photos:await all(C,'photos'),f:await all(D,'f')}, have={}, hash={};
  for(const k of ['photos','f']){ have[k]=new Map(mine[k].map(f=>[f.id,f])); hash[k]=new Set(mine[k].filter(f=>f.hash).map(f=>(f.pid||f.tid)+'|'+f.hash)); }
  const need=[]; s.want=new Map();
  for(const r of m.photos){
    if((r.s!=='f'&&r.s!=='photos')||!okId(r.id)) continue;
    if(r.s==='f'?!ds.has(r.pid):!its.has(r.tid)) continue;
    const {s:st,...rec}=r, l=have[st].get(r.id);
    if(l){ if(stamp(rec)>stamp(l)){ await run(dbOf(st),st,'readwrite',o=>o.put({...rec,blob:l.blob})); s.recs++; } continue; }
    if(r.hash&&hash[st].has((r.pid||r.tid)+'|'+r.hash)) continue;   /* foto yang sama sudah ada */
    need.push([st,r.id]); s.want.set(st+r.id,rec);
  }
  s.toGet=need.length; progress();
  await sendJson(s,'need',need);
  if(!need.length) gotAll(s);
}
async function gotAll(s){ if(s.rxDone) return; s.rxDone=true; await send(s,{t:'ok'}); ends(s); }
function ends(s){ if(s.rxDone&&s.peerOk&&ses===s) finish(); }
async function sendPhotos(s,need){
  s.toSend=need.length; progress();
  for(const [st,id] of need){
    if(ses!==s) return;
    const allowed=s.offer.has(st+id), f=allowed?await getOne(dbOf(st),st,id):null;
    let buf=null; try{ buf=f&&f.blob?await f.blob.arrayBuffer():null; }catch(e){}
    if(buf&&buf.byteLength) await send(s,{t:'photo',s:st,id,type:f.blob.type||'image/jpeg'},buf); else { s.lost++; await send(s,{t:'photo',s:st,id}); }
    s.sent++; progress();
  }
}
async function handle(s,m,body){
  const json=async()=>JSON.parse(await body.text());
  if(m.t==='hello'){
    s.other=String(m.name||'').slice(0,40)||s.other;
    if(s.role==='join') return wait('Tersambung',`Sekarang ketuk Izinkan di ${E(s.other)}.`);
    show(head('Izinkan sinkron?')+para(`${E(s.other)} ingin menyinkronkan proyek yang kamu pilih.`)+btn('sy-ok','Izinkan','primary')+btn('sy-no','Tolak'));
    $('#sy-no').onclick=stopAndShut;
    $('#sy-ok').onclick=async()=>{ if(ses!==s) return; s.allowed=true; progress(); await offer(s); };
    return;
  }
  if(s.role==='host'&&!s.allowed) return;
  if(m.t==='manifest'){
    const d=await json(); s.gotManifest=true;
    if(s.role==='join'){
      s.pairs=(d.pairs||[]).filter(p=>okId(p.c)&&okId(p.d)); progress(); await offer(s);
    }
    return merge(s,d);
  }
  if(m.t==='need'){ const n=(await json()).filter(x=>Array.isArray(x)&&(x[0]==='f'||x[0]==='photos')&&okId(x[1])); sendPhotos(s,n); return; }
  if(m.t==='photo'){
    const k=m.s+m.id, rec=s.want&&s.want.get(k); if(!rec) return;
    if(body) await run(dbOf(m.s),m.s,'readwrite',o=>o.put({...rec,blob:new Blob([body],{type:/^image\/[\w.+-]+$/.test(m.type)?m.type:'image/jpeg'})})); else s.lost++;
    s.want.delete(k); if(body) s.got++; else s.toGet--;
    progress(); if(!s.want.size) gotAll(s);
    return;
  }
  if(m.t==='ok'){ s.peerOk=true; ends(s); }
}
async function offer(s){ const m=await manifest(s.pairs); s.offer=new Set(m.photos.map(f=>f.s+f.id)); await sendJson(s,'manifest',m); }

window.openSync=openSync;
/* mengetuk area luar tidak boleh menutup sinkron yang sedang berjalan */
window.syncActive=()=>!!ses;
})();
