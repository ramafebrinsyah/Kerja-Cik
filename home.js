const $=s=>document.querySelector(s);
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const COLORS=[['#FFD600','#18181B','rgba(0,0,0,.62)'],['#4B8BFF','#fff','rgba(255,255,255,.82)'],['#FF9F1C','#18181B','rgba(0,0,0,.62)'],['#D7B5F8','#18181B','rgba(0,0,0,.62)'],['#FF6B6B','#18181B','rgba(0,0,0,.62)'],['#56D68B','#14240A','rgba(0,0,0,.62)']];
const JOBS=['Galian','Penyambungan pipa','Urugan'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let C,D,list=[],items=[],cph=[],dph=[];
const urls={};
const url=f=>urls[f.id]||(urls[f.id]=URL.createObjectURL(f.blob));

/* skema harus sama dengan halaman Ceklist dan Dokumentasi */
const openDb=(name,stores)=>new Promise((ok,no)=>{
  const r=indexedDB.open(name,1);
  r.onupgradeneeded=()=>stores.forEach(s=>{ if(!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s,{keyPath:'id'}); });
  r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error);
});
const run=(db,s,m,fn)=>new Promise((ok,no)=>{ const t=db.transaction(s,m), q=fn(t.objectStore(s)); t.oncomplete=()=>ok(q&&q.result); t.onerror=()=>no(t.error); });
const all=(db,s)=>run(db,s,'readonly',o=>o.getAll());
const put=(db,s,v)=>{ v.updatedAt=Date.now(); return run(db,s,'readwrite',o=>o.put(v)); }; /* penanda waktu untuk Sinkron */
const del=(db,s,k)=>run(db,s,'readwrite',o=>o.delete(k));

/* satu folder = proyek ceklist + proyek dokumentasi (id sama, atau nama sama) */
function pair(cp,dp){
  const left=new Map(dp.map(p=>[p.id,p])), out=[];
  const key=s=>String(s||'').trim().toLowerCase();
  const rest=[];
  for(const c of cp){ const d=left.get(c.id); if(d){ left.delete(c.id); out.push({c,d}); } else rest.push(c); }
  for(const c of rest){ const d=[...left.values()].find(x=>key(x.name)===key(c.name)); if(d) left.delete(d.id); out.push({c,d}); }
  left.forEach(d=>out.push({d}));
  return out;
}
async function load(){
  const [cp,dp]=[await all(C,'projects'),await all(D,'p')];
  items=await all(C,'items'); cph=await all(C,'photos'); dph=await all(D,'f');
  list=pair(cp,dp); draw();
}
const info=g=>{
  const its=items.filter(x=>g.c&&x.pid===g.c.id), ids=new Set(its.map(x=>x.id));
  return { name:(g.c||g.d).name, its, photos:cph.filter(f=>ids.has(f.tid)).concat(dph.filter(f=>g.d&&f.pid===g.d.id)) };
};
function draw(){
  const q=$('#q').value.toLowerCase();
  const done=items.filter(x=>x.done).length;
  $('#stats').innerHTML=`<div class="bento glass card">Proyek<b>${list.length}</b>${cph.length+dph.length} foto</div><div class="bento yellow">Belum<b>${items.length-done}</b>item</div><div class="bento lime">Selesai<b>${done}</b>item</div>`;
  $('#grid').innerHTML=list.map((g,i)=>({g,i,...info(g)})).filter(x=>x.name.toLowerCase().includes(q)).map(x=>{
    const c=COLORS[x.i%COLORS.length];
    const peeks=[0,1,2].map(k=>x.photos[k]?`<img class="peek" src="${url(x.photos[k])}">`:`<div class="peek">${k===1?E(x.name.slice(0,1).toUpperCase()):''}</div>`).join('');
    return `<div class="folder-card" style="--col:${c[0]};--fg:${c[1]};--sub:${c[2]}" onclick="openProject(${x.i})"><div class="folder-shell"><div class="peeks">${peeks}</div>
      <div class="folder-front"><div class="folder-title">${E(x.name)}</div><div class="folder-bottom"><span class="folder-sub">${x.its.length} item · ${x.photos.length} foto</span>
      <button class="folder-badge" onclick="event.stopPropagation();folderMenu(${x.i})">⋯</button></div></div></div></div>`;
  }).join('')+`<button class="folder-add" onclick="projForm()"><span style="font-size:26px">+</span><span>Proyek Baru</span></button>`;
}
/* lengkapi sisi yang belum ada, lalu masuk ke proyek */
async function openProject(i){
  let {c,d}=list[i];
  if(!c){ c={id:d.id,name:d.name,satuan:'M3',createdAt:Date.now()}; await put(C,'projects',c); }
  if(!d){ d={id:c.id,name:c.name,jobs:[...JOBS]}; await put(D,'p',d); }
  location.href=`ceklist.html?c=${encodeURIComponent(c.id)}&d=${encodeURIComponent(d.id)}`;
}
function show(html){ $('#mc').innerHTML=html; $('#bg').classList.add('show'); }
function shut(){ $('#bg').classList.remove('show'); }
function projForm(i){
  const g=i==null?null:list[i], p=g?(g.c||g.d):{};
  const f=(id,label,v)=>`<input id="${id}" placeholder="${label}" value="${E(v||'')}" autocomplete="off">`;
  show(`<h2>${g?'Edit Proyek':'Proyek Baru'}</h2>${f('f-name','Nama proyek *',p.name)}${f('f-lokasi','Lokasi',p.lokasi)}${f('f-sub','Sub pekerjaan',p.sub)}${f('f-satuan','Satuan',p.satuan||'M3')}
    <textarea id="f-info" placeholder="Info proyek">${E(p.info||'')}</textarea>
    <button class="btn primary" onclick="projSave(${i==null?'null':i})">${g?'Simpan':'Buat Proyek'}</button><button class="btn" onclick="shut()">Batal</button>`);
}
async function projSave(i){
  const name=$('#f-name').value.trim(); if(!name){ alert('Nama proyek wajib diisi'); return; }
  const data={name,lokasi:$('#f-lokasi').value.trim(),sub:$('#f-sub').value.trim(),satuan:$('#f-satuan').value.trim()||'M3',info:$('#f-info').value.trim(),updatedAt:Date.now()};
  const g=i==null?{}:list[i], id=g.c?.id||g.d?.id||uid();
  await put(C,'projects',{createdAt:Date.now(),...(g.c||{id}),...data});
  await put(D,'p',{...(g.d||{id,jobs:[...JOBS]}),name});
  shut(); await load();
}
function folderMenu(i){
  show(`<h2>${E(info(list[i]).name)}</h2><button class="btn" onclick="projForm(${i})">Edit</button>
    <button class="btn" onclick="projCopy(${i})">Duplikat daftar ceklist</button>
    <button class="btn danger" onclick="projDelete(${i})">Hapus proyek</button><button class="btn" onclick="shut()">Batal</button>`);
}
async function projCopy(i){
  const g=list[i], x=info(g), id=uid(), name=x.name+' (Copy)';
  await put(C,'projects',{...(g.c||{satuan:'M3'}),id,name,createdAt:Date.now()});
  await put(D,'p',{id,name,jobs:[...(g.d?.jobs||JOBS)]});
  for(const it of x.its) await put(C,'items',{...it,id:uid(),pid:id});
  shut(); await load();
}
async function projDelete(i){
  const g=list[i], x=info(g);
  if(!confirm(`Hapus "${x.name}" beserta ${x.its.length} item ceklist dan ${x.photos.length} foto?`)) return;
  const ids=new Set(x.its.map(t=>t.id));
  for(const f of cph.filter(f=>ids.has(f.tid))) await del(C,'photos',f.id);
  for(const t of x.its) await del(C,'items',t.id);
  for(const f of dph.filter(f=>g.d&&f.pid===g.d.id)) await del(D,'f',f.id);
  if(g.c) await del(C,'projects',g.c.id);
  if(g.d) await del(D,'p',g.d.id);
  shut(); await load();
}
/* ZIP dari Ceklist (data.json) maupun Dokumentasi (project.json) */
async function importZip(input){
  const files=[...input.files]; input.value=''; if(!files.length) return;
  $('#busy').textContent='Mengimport...';
  try{
    if(!window.JSZip) await new Promise((ok,no)=>{ const s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload=ok; s.onerror=()=>no(new Error('JSZip gagal dimuat')); document.head.appendChild(s); });
    const dokIds={};
    for(const file of files){
      const z=await JSZip.loadAsync(file);
      if(z.file('data.json')){
        const data=JSON.parse(await z.file('data.json').async('string')), old=data.project||{}, pid=uid();
        await put(C,'projects',{...old,id:pid,name:(old.name||'Import')+' (Import)',createdAt:Date.now()});
        for(const it of data.items||[]){
          const tid=uid(), row={...it,id:tid,pid}; delete row.photos; await put(C,'items',row);
          for(const m of it.photos||[]){
            const e=z.file(new RegExp(`(^|/)${String(m.id).replace(/\W/g,'')}\\.jpg$`))[0];
            if(e) await put(C,'photos',{...m,id:uid(),tid,blob:new Blob([await e.async('arraybuffer')],{type:'image/jpeg'}),ts:m.ts||Date.now()});
          }
        }
      } else if(z.file('project.json')){
        const data=JSON.parse(await z.file('project.json').async('string')), old=data.project;
        const key=old.id||old.name;
        if(!dokIds[key]){ dokIds[key]=uid(); await put(D,'p',{...old,id:dokIds[key],name:old.name+' (Import)',jobs:old.jobs||[...JOBS]}); }
        for(const m of data.photos||[]){
          const e=z.file(`photos/${m.id}.jpg`);
          if(e) await put(D,'f',{...m,id:uid(),pid:dokIds[key],blob:new Blob([await e.async('arraybuffer')],{type:'image/jpeg'})});
        }
      } else throw new Error(file.name+' bukan ZIP backup aplikasi ini');
    }
    $('#busy').textContent='';
  }catch(e){ $('#busy').textContent=''; alert('Gagal import: '+e.message); }
  await load();
}
(async()=>{
  try{
    C=await openDb('checklist_multi_v1',['projects','items','photos']);
    D=await openDb('dokfoto',['p','f']);
    if(navigator.storage?.persist) navigator.storage.persist();
    await load();
  }catch(e){ $('#busy').textContent='Penyimpanan gagal dimuat.'; }
})();
