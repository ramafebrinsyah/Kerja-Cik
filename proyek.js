/* konteks proyek: ?c=<id ceklist>&d=<id dokumentasi> */
const PQ=new URLSearchParams(location.search);
const PROJ={c:PQ.get('c'),d:PQ.get('d')};
const projLink=page=>`${page}?c=${encodeURIComponent(PROJ.c||'')}&d=${encodeURIComponent(PROJ.d||'')}`;
function projMenu(active,style){
  return `<nav class="app-switch" style="${style||''}">${[['ceklist','Ceklist'],['dokumentasi','Dokumentasi'],['peta','Peta']]
    .map(([k,t])=>`<a class="${k===active?'on':''}" href="${projLink(k+'.html')}">${t}</a>`).join('')}</nav>`;
}
