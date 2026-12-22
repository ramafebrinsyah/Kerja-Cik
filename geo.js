/* Koordinat foto: baca dari EXIF / GPS HP, dan tanam kembali ke file JPEG */
const validGps=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&!(a===0&&b===0);

async function readPhotoMeta(file, fromCamera){
  let lat=null,lng=null,date=null;
  if(window.exifr){
    try{ const g=await exifr.gps(file); if(g&&validGps(g.latitude,g.longitude)){ lat=g.latitude; lng=g.longitude; } }catch(e){}
    try{ const x=await exifr.parse(file,['DateTimeOriginal']); if(x&&x.DateTimeOriginal instanceof Date) date=x.DateTimeOriginal; }catch(e){}
  }
  if(lat==null && fromCamera && navigator.geolocation){
    await new Promise(r=>navigator.geolocation.getCurrentPosition(
      p=>{ lat=p.coords.latitude; lng=p.coords.longitude; r(); }, ()=>r(),
      {enableHighAccuracy:true,timeout:8000,maximumAge:30000}));
  }
  return {lat,lng,date:date||new Date(file.lastModified||Date.now())};
}

/* tulis EXIF (GPS + tanggal) ke JPEG; foto tanpa koordinat dikembalikan apa adanya */
async function withGps(blob, lat, lng, date){
  if(!blob || !validGps(lat,lng)) return blob;
  const src=new Uint8Array(await blob.arrayBuffer());
  if(src[0]!==0xFF||src[1]!==0xD8) return blob;

  const d=date?new Date(typeof date==='string'&&date.length===10?date+'T12:00:00':date):null;
  const p2=n=>String(n).padStart(2,'0');
  const dt=d&&!isNaN(d)?`${d.getFullYear()}:${p2(d.getMonth()+1)}:${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`:null;

  const t=new Uint8Array(256), v=new DataView(t.buffer);
  const u16=(o,x)=>v.setUint16(o,x,true), u32=(o,x)=>v.setUint32(o,x>>>0,true);
  const ascii=(o,s)=>{ for(let i=0;i<s.length;i++) t[o+i]=s.charCodeAt(i); };
  const tag=(o,id,type,count,val)=>{ u16(o,id); u16(o+2,type); u32(o+4,count); if(typeof val==='string') ascii(o+8,val); else u32(o+8,val); };
  ascii(0,'II'); u16(2,42); u32(4,8);

  const n0=dt?2:1, ifd0=8, exifAt=ifd0+2+n0*12+4;
  const exifLen=dt?2+12+4+20:0, gpsAt=exifAt+exifLen, dataAt=gpsAt+2+5*12+4;
  u16(ifd0,n0);
  let o=ifd0+2;
  if(dt){ tag(o,0x8769,4,1,exifAt); o+=12; }
  tag(o,0x8825,4,1,gpsAt);
  if(dt){
    u16(exifAt,1);
    tag(exifAt+2,0x9003,2,20,exifAt+18);
    ascii(exifAt+18,dt);
  }
  const dms=(x,at)=>{
    x=Math.abs(x); const deg=Math.floor(x), min=Math.floor((x-deg)*60), sec=Math.round(((x-deg)*60-min)*60*10000);
    [[deg,1],[min,1],[sec,10000]].forEach(([a,b],i)=>{ u32(at+i*8,a); u32(at+i*8+4,b); });
  };
  u16(gpsAt,5);
  tag(gpsAt+2,0,1,4,0x00000302);
  tag(gpsAt+14,1,2,2,lat<0?'S':'N');
  tag(gpsAt+26,2,5,3,dataAt);
  tag(gpsAt+38,3,2,2,lng<0?'W':'E');
  tag(gpsAt+50,4,5,3,dataAt+24);
  dms(lat,dataAt); dms(lng,dataAt+24);
  const tiff=t.subarray(0,dataAt+48);

  const len=2+6+tiff.length;
  const app1=new Uint8Array([0xFF,0xE1,len>>8,len&255,69,120,105,102,0,0]);

  /* buang blok EXIF lama agar tidak dobel */
  const parts=[src.subarray(0,2),app1,tiff];
  let i=2;
  while(i+4<=src.length && src[i]===0xFF && src[i+1]>=0xE0 && src[i+1]<=0xEF){
    const size=(src[i+2]<<8)|src[i+3];
    const isExif=src[i+1]===0xE1 && src[i+4]===69 && src[i+5]===120 && src[i+6]===105 && src[i+7]===102;
    if(!isExif) parts.push(src.subarray(i,i+2+size));
    i+=2+size;
  }
  parts.push(src.subarray(i));
  return new Blob(parts,{type:'image/jpeg'});
}

/* simpan / bagikan satu foto lengkap dengan koordinatnya */
async function savePhotoFile(f, name){
  const blob=await withGps(f.blob,f.lat,f.lng,f.date||f.ts);
  const file=new File([blob],name||`foto_${f.id}.jpg`,{type:'image/jpeg'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file]}); return; }catch(e){ if(e.name==='AbortError') return; }
  }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=file.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
