/* Sembunyikan / tampilkan menu, seperti di SIM-PIPA */
(()=>{
  const KEY='menu-hidden';
  const icon=h=>h
    ?'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
    :'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  let hidden=false;
  try{ hidden=localStorage.getItem(KEY)==='1'; }catch(e){}
  const b=document.createElement('button');
  b.type='button'; b.className='menu-toggle';
  const apply=()=>{
    document.body.classList.toggle(KEY,hidden);
    b.innerHTML=icon(hidden);
    b.setAttribute('aria-label',hidden?'Tampilkan menu':'Sembunyikan menu');
  };
  b.onclick=()=>{ hidden=!hidden; try{ localStorage.setItem(KEY,hidden?'1':'0'); }catch(e){} apply(); };
  document.body.appendChild(b); apply();
})();
