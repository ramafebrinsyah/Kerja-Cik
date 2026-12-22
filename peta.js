/* Peta foto ala Galeri: foto mengelompok, angka = jumlah foto */
const PhotoMap=(()=>{
  const thumbs=new Map();
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let map=null, pts=[], layer=null, me=null, urls=[];

  function thumb(p){
    if(!thumbs.has(p.id)) thumbs.set(p.id,(async()=>{
      try{
        const b=await createImageBitmap(p.f.blob,{imageOrientation:'from-image',resizeWidth:220,resizeQuality:'medium'});
        const c=document.createElement('canvas'); c.width=b.width; c.height=b.height;
        c.getContext('2d').drawImage(b,0,0); b.close&&b.close();
        return c.toDataURL('image/jpeg',0.75);
      }catch(e){ const u=URL.createObjectURL(p.f.blob); urls.push(u); return u; }
    })());
    return thumbs.get(p.id);
  }
  const fill=(img,p)=>thumb(p).then(u=>{ img.src=u; });

  function overlay(cls,html){
    const d=document.createElement('div'); d.className=cls; d.innerHTML=html; document.body.appendChild(d); return d;
  }
  function viewer(p){
    const u=URL.createObjectURL(p.f.blob);
    const c=`${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;
    const v=overlay('pm-view',`<div class="pm-bar"><div><b>${esc(p.title)}</b><span>${esc(p.sub)}</span></div><button class="pm-round" data-x>✕</button></div>
      <img src="${u}"><div class="pm-foot"><span>${c}</span><a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">Google Maps</a><button data-s>Simpan foto</button></div>`);
    v.querySelector('[data-x]').onclick=()=>{ URL.revokeObjectURL(u); v.remove(); };
    v.querySelector('[data-s]').onclick=()=>savePhotoFile(p.f);
  }
  function sheet(group){
    const s=overlay('pm-sheet',`<div class="pm-bar"><div><b>${group.length} foto</b><span>di lokasi ini</span></div><button class="pm-pill" data-z>Perbesar</button><button class="pm-round" data-x>✕</button></div><div class="pm-grid"></div>`);
    const g=s.querySelector('.pm-grid');
    const io=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ io.unobserve(e.target); fill(e.target.firstChild,group[+e.target.dataset.i]); } }),{rootMargin:'300px'});
    group.forEach((p,i)=>{ const b=document.createElement('button'); b.dataset.i=i; b.innerHTML='<img alt="">'; b.onclick=()=>viewer(p); g.appendChild(b); io.observe(b); });
    s.querySelector('[data-x]').onclick=()=>s.remove();
    s.querySelector('[data-z]').onclick=()=>{ s.remove(); map.fitBounds(L.latLngBounds(group.map(p=>[p.lat,p.lng])),{padding:[60,60],maxZoom:19}); };
  }

  function draw(){
    if(!map) return;
    layer.clearLayers();
    const z=map.getZoom(), groups=[];
    for(const p of pts){
      const xy=map.project([p.lat,p.lng],z);
      const g=groups.find(g=>Math.abs(g.xy.x-xy.x)<74&&Math.abs(g.xy.y-xy.y)<82);
      if(g) g.list.push(p); else groups.push({xy,list:[p]});
    }
    const view=map.getBounds().pad(0.4);
    for(const g of groups){
      const top=g.list[0];
      if(!view.contains([top.lat,top.lng])) continue;
      const el=document.createElement('div'); el.className='pm-pin';
      el.innerHTML=`<img alt="">${g.list.length>1?`<b>${g.list.length}</b>`:''}`;
      fill(el.firstChild,top);
      L.marker([top.lat,top.lng],{icon:L.divIcon({className:'pm-icon',html:el,iconSize:[68,76],iconAnchor:[34,76]})})
        .on('click',()=>g.list.length>1?sheet(g.list):viewer(top)).addTo(layer);
    }
  }

  /* photos: [{id,f,lat,lng,title,sub,time}] */
  function mount(el,photos){
    destroy();
    if(!window.L){ el.innerHTML='<p style="padding:40px 20px;text-align:center">Peta butuh koneksi internet.</p>'; return; }
    pts=photos.slice().sort((a,b)=>b.time-a.time);
    map=L.map(el,{zoomControl:false});
    const esri=n=>L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`,{attribution:'Tiles &copy; Esri',maxZoom:20,maxNativeZoom:19});
    const street=esri('World_Street_Map'), sat=esri('World_Imagery');
    sat.addTo(map);
    layer=L.layerGroup().addTo(map);
    if(pts.length) map.fitBounds(L.latLngBounds(pts.map(p=>[p.lat,p.lng])),{padding:[60,60],maxZoom:17});
    else map.setView([-0.5022,117.1536],13);
    map.on('zoomend moveend',draw);

    const ctl=L.DomUtil.create('div','pm-ctl',el);
    ctl.innerHTML='<button title="Lokasi saya">◎</button>';
    L.DomEvent.disableClickPropagation(ctl);
    const bm=ctl.firstChild;
    const seg=L.DomUtil.create('div','pm-base',el);
    seg.innerHTML='<button>Peta</button><button class="on">Citra</button>';
    L.DomEvent.disableClickPropagation(seg);
    [...seg.children].forEach((btn,i)=>btn.onclick=()=>{
      map.removeLayer(i?street:sat); (i?sat:street).addTo(map);
      [...seg.children].forEach(x=>x.classList.toggle('on',x===btn));
    });
    bm.onclick=()=>navigator.geolocation&&navigator.geolocation.getCurrentPosition(x=>{
      const ll=[x.coords.latitude,x.coords.longitude];
      if(me) me.remove();
      me=L.circleMarker(ll,{radius:8,color:'#fff',weight:3,fillColor:'#007AFF',fillOpacity:1}).addTo(map);
      map.setView(ll,17);
    },()=>alert('Lokasi tidak tersedia. Izinkan akses lokasi.'),{enableHighAccuracy:true,timeout:10000});
    draw();
    setTimeout(()=>map&&map.invalidateSize(),200);
  }
  function destroy(){ if(map){ map.remove(); map=null; } me=null; }
  return {mount,destroy};
})();
