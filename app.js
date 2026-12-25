(() => {
  const db = ApotekData;
  const {h,rp,date,nomor,head,btn,ib,field,icon,line,ticket,photo,search,empty,formEnd,logoUrl} = ApotekUI;
  const {management,managementRows,stockInForm,batchList,batchForm,productForm,supplierForm,employeeForm,contact,exportCsv,exportPdf,exportChooser,mg,goPage,reminders,stockLevel,expiryNotice,expiryInner,today} = ApotekManagement;
  const {connectionView,loginView,updateLoginBrand,ownerForm,passwordForm,settingsView,receiptValues,receiptPreview,resizeLogo,updateLogoTile} = ApotekSettings;
  const {renderNavigation,selectMenu,toggleMenu,closeMenu,preload} = ApotekNavigation;
  const $=s=>document.querySelector(s),dlg=$('#dialog');
  const brandKey='figiha.brand';
  function loadBrand(){
   try{const v=JSON.parse(localStorage.getItem(brandKey)||'null');if(v&&typeof v.name==='string'&&v.name)return {name:v.name,logo:typeof v.logo==='string'?v.logo:''}}catch{}
   return {name:'Toko Bangunan',logo:''};
  }
  const navKey='figiha.nav';
  function saveNav(){try{const m=data.me;localStorage.setItem(navKey,JSON.stringify({name:m.name,owner:Boolean(m.owner),employee_code:m.employee_code||'',menus:m.menus||[]}))}catch{}}
  function loadNav(){try{const v=JSON.parse(localStorage.getItem(navKey)||'null');if(v&&typeof v.name==='string'&&Array.isArray(v.menus))return v}catch{}return null}
  function saveBrand(){try{localStorage.setItem(brandKey,JSON.stringify(brand))}catch{}}
  const NAVORDER=['kasir','stok','laporan','riwayat','suplier','pegawai','pengaturan'],mobileUI=()=>matchMedia('(max-width:999px)').matches;
  let navDir='r',settingsOpen=false,subPushed=false,navSlide=false;
  const isTab=m=>(document.querySelector('#bottomnav')?.dataset.ids||'').split(',').includes(m);
  const SUBMENUS=['suplier','riwayat','pegawai'];
  let data,page=location.hash.slice(1).split('/')[0]||'kasir',query='',category='Semua',sort='default',available=false,cart={},discount=0,cartKey='',orderId='',settingsTab='bisnis',editing=null,currentSale=null,authError='',pending=false,timer,busy=false;
  {const sb=location.hash.slice(1).split('/')[1];if(page==='pengaturan'&&(sb==='bisnis'||sb==='akun')){settingsTab=sb;settingsOpen=true}}
  let rootIsKasir=page==='kasir';
  const histDepth=()=>history.state?.d||0;
  const isSubPage=()=>Boolean(data&&mobileUI()&&((page==='pengaturan'&&settingsOpen)||(SUBMENUS.includes(page)&&!isTab(page))));
  let brand=loadBrand(),draftLogo='',refreshId=0,employeeDraftId='',logoTask=null;
  if(page==='keranjang')page='kasir';
  const mq=matchMedia('(max-width:720px)');let cartPushed=false;
  const cartPageOpen=()=>Boolean(data&&page==='kasir'&&mq.matches&&location.hash==='#keranjang');
  const syncCartPage=()=>document.body.classList.toggle('cartpage',cartPageOpen());
  function openCartPage(){if(!mq.matches){$('#cart')?.scrollIntoView({behavior:'smooth'});return}cartPushed=true;location.hash='keranjang';syncCartPage();$('#cart')?.scrollTo?.(0,0)}
  function leaveCart(){if(!cartPageOpen())return;if(cartPushed){cartPushed=false;history.back()}else{history.replaceState(null,'',location.pathname+location.search+'#kasir');syncCartPage()}}
  const backArrow='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  let dbUnlocked=false,afterUnlock=null,unlockKind='db';
  const owner=()=>Boolean(data?.me?.owner);
  function askUnlock(next,kind='db'){
   afterUnlock=next;unlockKind=kind;
   const text=kind==='owner'?'untuk mengedit akun pemilik.':'untuk membuka pengaturan database.';
   modal('Konfirmasi kata sandi','<form id="unlockform"><p class="note">Masukkan kata sandi akun <b>'+h(data.me.name)+'</b> '+text+'</p>'+field('Kata sandi','password','',{type:'password',required:true,extra:'autocomplete="current-password"',placeholder:'Kata sandi akun Anda'})+formEnd(kind==='owner'?'Lanjutkan':'Buka database')+'</form>');
  }
  const allowed=m=>Boolean(data&&Object.hasOwn(db.menus,m)&&(owner()||m!=='pegawai'&&data.me.menus.includes(m)));
  const product=id=>data.products.find(p=>p.id===id);
  const avail=p=>p.sellable??p.stock;
  const asForm=form=>Object.fromEntries(new FormData(form));
  const feedback=(msg,kind='ok')=>{const t=$('#toast');t.className=kind==='error'?'error':'';t.innerHTML=(kind==='error'?'<span class="okwrap err"><svg class="okmark" viewBox="0 0 52 52" aria-hidden="true"><circle class="okc" cx="26" cy="26" r="23"/><path class="xp1" d="M18 18l16 16"/><path class="xp2" d="M34 18L18 34"/></svg></span>':'<span class="okwrap"><svg class="okmark" viewBox="0 0 52 52" aria-hidden="true"><circle class="okc" cx="26" cy="26" r="23"/><path class="okp" d="M15 27l8 8 15-17"/></svg></span>')+'<span>'+h(msg)+'</span>';clearTimeout(timer);timer=setTimeout(()=>{t.className='';t.innerHTML=''},3300)};
  function skeletonize(html,keepIds=false){
   const t=document.createElement('template');t.innerHTML=html;
   const CTRL='input,select,textarea,button,img,svg,canvas';
   const hasText=el=>[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   const mark=c=>{
    c.classList.add('skm');
    if(c.tagName==='INPUT'||c.tagName==='TEXTAREA'){c.value='';c.removeAttribute('value');c.removeAttribute('placeholder')}
    if(c.tagName==='IMG'){c.removeAttribute('src');c.removeAttribute('srcset');c.alt=''}
   };
   const walk=el=>{
    for(const c of [...el.children]){
     if(['STYLE','SCRIPT','TEMPLATE'].includes(c.tagName)||c.matches('.sr,[hidden]')||(c.tagName==='INPUT'&&c.type==='hidden')){c.remove();continue}
     for(const at of [...(keepIds?[]:['id']),'name','for','data-a','data-id','data-dp','autofocus','required','href','onclick'])c.removeAttribute(at);
     c.setAttribute('tabindex','-1');c.setAttribute('aria-hidden','true');
     if(c.matches(CTRL)||c.matches('.photo,.thumb,.avatar')){mark(c);continue}
     if(hasText(c)){
      if(!c.querySelector(CTRL)){mark(c);continue}
      for(const n of [...c.childNodes])if(n.nodeType===3&&n.textContent.trim()){const sp=document.createElement('span');sp.className='skm';sp.textContent=n.textContent;n.replaceWith(sp)}
     }
     walk(c)
    }
   };
   walk(t.content);
   return t.innerHTML;
  }
  let modalSeq=0;
  // Tumpukan layar dialog: satu entri riwayat per layar, supaya Batal dan tombol back HP mundur satu langkah.
  let stack=[],pushNext=false,returning=false,historyDone=null;
  function modal(title,body,cls=''){
   const entry={title,body,cls};
   if(!returning){
    if(pushNext||!stack.length){stack.push(entry);history.pushState({...history.state,dlg:stack.length},'')}
    else stack[stack.length-1]=entry;
    pushNext=false;
   }
   const fullPage=cls==='page';
   dlg.classList.toggle('page',fullPage);dlg.classList.toggle('sheet',cls==='sheet');
   const seq=++modalSeq,wasOpen=dlg.open;let sk;
   try{sk=returning?'':skeletonize(body)}catch{sk=''}
   const head='<div class="modalhead">'+(fullPage?'<button type="button" class="pageback" data-a="close" aria-label="Kembali">'+backArrow+'</button>':'')+'<h2>'+h(title)+'</h2>'+ib('close','Tutup','close')+'</div>';
   if(!sk){dlg.innerHTML=head+'<div class="modalbody">'+body+'</div>';if(!dlg.open)dlg.showModal();return}
   dlg.innerHTML=head+'<div class="modalbody sk-mode" aria-busy="true" inert><span class="sr" role="status">Memuat…</span>'+sk+'</div>';
   if(!dlg.open)dlg.showModal();
   setTimeout(()=>{if(seq!==modalSeq||!dlg.open)return;const mb=dlg.querySelector('.modalbody');if(!mb)return;mb.className='modalbody in';mb.removeAttribute('aria-busy');mb.removeAttribute('inert');mb.innerHTML=body},wasOpen?260:420);
  }
  function hideDialog(){modalSeq++;afterUnlock=null;dlg.classList.remove('page','sheet');if(dlg.open)dlg.close();dlg.replaceChildren();editing=null}
  // layar yang bisa digambar ulang dengan data terbaru saat kembali
  function view(draw){draw();const top=stack[stack.length-1];if(top)top.draw=draw}
  function showEntry(entry){
   returning=true;
   try{if(entry.draw)entry.draw();else modal(entry.title,entry.body,entry.cls)}finally{returning=false}
  }
  function goHistory(n){return new Promise(resolve=>{historyDone=resolve;history.go(-n)})}
  function back(){if(!stack.length){hideDialog();return Promise.resolve()}return goHistory(1)}
  function close(){const n=stack.length;stack=[];pushNext=false;hideDialog();return n?goHistory(n):Promise.resolve()}
  window.addEventListener('popstate',()=>{
   const depth=history.state?.dlg||0,done=historyDone;historyDone=null;
   if(depth>stack.length){history.go(stack.length-depth);done?.();return}
   if(depth<stack.length){
    const overlay=document.querySelector('.askdlg, #datepick[open]');
    if(!done&&(overlay||busy)){
     history.pushState({...history.state,dlg:stack.length},'');
     if(overlay?.id==='datepick')overlay.close();else overlay?.dispatchEvent(new Event('cancel',{cancelable:true}));
     return;
    }
    stack.length=depth;
    const top=stack[depth-1];
    if(top)showEntry(top);else hideDialog();
   }
   done?.();
  });
  if(history.state?.dlg)history.go(-history.state.dlg);
  function loadDraft(){
   const key='figiha.cart.'+(db.config()?.url||'demo')+'.'+data.me.id;
   if(key===cartKey)return;cartKey=key;const draft=JSON.parse(sessionStorage.getItem(key)||'{}');cart=draft.cart||{};discount=draft.discount||0;orderId=draft.id||db.uuid();pending=Boolean(draft.pending);
  }
  function saveDraft(){sessionStorage.setItem(cartKey,JSON.stringify({cart,discount,id:orderId,pending}))}
  function resetDraft(){cart={};discount=0;orderId=db.uuid();pending=false;saveDraft()}
  function cartLines(){return Object.entries(cart).map(([id,qty])=>({p:product(id),qty})).filter(x=>x.p&&x.qty>0)}
  function totals(){let lines=cartLines(),sub=lines.reduce((n,{p,qty})=>n+p.price*qty,0),qty=lines.reduce((n,x)=>n+x.qty,0);return {sub,qty,total:Math.max(0,sub-discount),lines}}
  const loaderText={stok:'Mengambil stok & batch dari server',suplier:'Mengambil data suplier dari server',pegawai:'Mengambil data pegawai dari server',riwayat:'Mengambil riwayat transaksi dari server',laporan:'Mengambil data penjualan dari server',kasir:'Mengambil katalog produk dari server'};
  const loadingBlock=()=>'<div class="tableloading"><svg class="spinner" viewBox="0 0 50 50" aria-hidden="true"><circle class="track" cx="25" cy="25" r="20"/><circle class="arc" cx="25" cy="25" r="20"/></svg><b>Memuat data...</b><span>'+(loaderText[page]||'Mengambil data dari server')+'</span></div>';
  function mobileSkeleton(){
   const b=(cls)=>'<i class="sk '+cls+'"></i>',status='<span class="sr" role="status">Memuat data…</span>';
   const head=(n)=>'<div class="pagehead"><div>'+b('sk-title')+'</div>'+Array.from({length:n},()=>b('sk-circle')).join('')+'</div>';
   const pcard=()=>'<div class="sk-pcard"><div class="sk-ptop">'+b('sk-pthumb')+'<div class="sk-grow">'+b('sk-line w60')+b('sk-line w40')+'</div>'+b('sk-pico')+b('sk-pico')+'</div><div class="sk-pgrid">'+Array.from({length:6},(_,i)=>'<div>'+b('sk-pl')+(i===5?b('sk-chipbtn'):b('sk-pv'))+'</div>').join('')+'</div></div>';
   if(page==='kasir')return status+'<div class="pagehead"><div>'+b('sk-title')+'</div>'+b('sk-date')+b('sk-circle')+'</div><div class="pos"><section class="catalog"><div class="sk-searchrow">'+b('sk-search')+b('sk-filter')+'</div><div class="sk-chips">'+[70,52,66,60,80].map(w=>'<i class="sk sk-chip" style="width:'+w+'px"></i>').join('')+'</div><div class="sk-sec">'+b('sk-sech')+b('sk-secn')+'</div><div class="products">'+Array.from({length:4},()=>'<div class="card sk-card"><i class="sk sk-photo"></i><div class="cardbody">'+b('sk-line w40')+b('sk-line w80')+b('sk-line w60')+'<div class="sk-pricerow">'+b('sk-line w40')+b('sk-add')+'</div></div></div>').join('')+'</div></section></div>';
   if(page==='laporan')return status+'<div class="pagehead"><div>'+b('sk-title')+'</div>'+b('sk-btnx')+b('sk-circle')+'</div><section class="sk-panel">'+b('sk-line w40')+b('sk-field')+'</section><div class="sk-tiles">'+Array.from({length:4},()=>'<div class="sk-tile">'+b('sk-line w60')+b('sk-line w40')+'</div>').join('')+'</div><section class="sk-panel sk-chart">'+b('sk-line w60')+b('sk-block')+'</section>';
   return status+head(page==='stok'?2:1)+Array.from({length:3},pcard).join('');
  }
  function skeleton(){
   if(mobileUI())return mobileSkeleton();
   const bar=(cls)=>'<i class="sk '+cls+'"></i>';
   const head='<div class="pagehead"><div>'+bar('sk-title')+'</div></div>';
   const status='<span class="sr" role="status">Memuat data…</span>';
   if(page==='kasir')return status+head+'<div class="pos"><section class="catalog">'+bar('sk-search')+'<div class="sk-chips">'+bar('sk-chip')+bar('sk-chip')+bar('sk-chip')+bar('sk-chip')+'</div><div class="products">'+Array.from({length:6},()=>'<div class="card"><i class="sk sk-photo"></i><div class="cardbody">'+bar('sk-line w60')+bar('sk-line w80')+bar('sk-line w40')+'</div></div>').join('')+'</div></section><aside class="cartpanel sk-cart">'+bar('sk-line w60')+bar('sk-block')+bar('sk-line w80')+bar('sk-line w80')+bar('sk-btn')+'</aside></div>';
   return status+head+'<section class="panel">'+bar('sk-search')+Array.from({length:6},()=>'<div class="sk-row">'+bar('sk-thumb')+'<div class="sk-grow">'+bar('sk-line w40')+bar('sk-line w20')+'</div>'+bar('sk-line w15')+bar('sk-line w15')+'</div>').join('')+'</section>';
  }
  async function refresh(){
   const id=++refreshId;
   if(!db.session()){
    data=null;currentSale=null;$('#print').innerHTML='';close();render();
    try{const publicBrand=await db.branding();if(id===refreshId&&publicBrand&&!data){const changed=publicBrand.name!==brand.name||publicBrand.logo!==brand.logo;brand=publicBrand;saveBrand();if(changed&&!document.querySelector('#loginform input:not(:placeholder-shown)'))render();else{renderNavigation(null,page,brand,allowed);updateLoginBrand(brand.name,brand.logo)}}}
    catch{}
    return;
   }
   try{
    const first=!data;
    const skel=first&&page!=='pengaturan';
    if(skel)$('#main').innerHTML=skeleton();
    const [fresh]=await Promise.all([db.state(),new Promise(r=>setTimeout(r,skel?skeletonMs:0))]);if(id!==refreshId)return;
    data=fresh;brand={name:data.settings.name,logo:data.settings.logo||''};saveBrand();saveNav();authError='';loadDraft();
    draftLogo=brand.logo;
    if(!owner()&&settingsTab!=='bisnis')settingsTab='bisnis';
    if(allowed('stok')){await syncDismissed();if(id!==refreshId)return;pruneDismissed()}render();if(first)showTableLoading();checkExpiry();
   }catch(e){
    if(id!==refreshId)return;data=null;close();currentSale=null;$('#print').innerHTML='';authError=e.message;render();
   }
  }
  const loadMs=1000,skeletonMs=700;
  let swapTimer;
  function renderSwap(){
   if(mobileUI()&&navSlide){
    navSlide=false;
    render();
    const m=$('#main');if(!data||!m)return;
    scrollTo(0,0);const f=$('#sitefoot'),cls=navDir==='l'?'pgl':'pgr';[m,f].forEach(e=>e&&e.classList.remove('pgr','pgl'));void m.offsetWidth;[m,f].forEach(e=>e&&e.classList.add(cls));navDir='r';
    return;
   }
   navSlide=false;
   render();
   const main=$('#main');if(!data||!main)return;
   if(page==='pengaturan'){scrollTo(0,0);return}
   [main,$('#sitefoot')].forEach(e=>e&&e.classList.remove('pgr','pgl'));
   const real=main.innerHTML;
   let sk;try{sk=skeletonize(real,true)}catch{sk=''}
   main.innerHTML=sk?'<span class="sr" role="status">Memuat data…</span>'+sk:skeleton();main.setAttribute('aria-busy','true');scrollTo(0,0);
   swapTimer=setTimeout(()=>{if(!data)return;main.innerHTML=real;main.removeAttribute('aria-busy');updateBell();showTableLoading()},skeletonMs);
  }
  let expSelecting=false,expSelected=new Set(),swipe=null;
  const expKey=()=>'figiha.expdismiss.'+(data?.me?.id||'');
  function dismissedSet(){try{return new Set(JSON.parse(localStorage.getItem(expKey())||'[]'))}catch{return new Set()}}
  function saveDismissed(set){try{localStorage.setItem(expKey(),JSON.stringify([...set]))}catch{}}
  const activeExpiring=()=>reminders(data,dismissedSet());
  // pengingat stok yang sudah dihapus muncul lagi bila stoknya pulih lalu menipis lagi
  function pruneDismissed(){const now=new Set(reminders(data).map(x=>x.key)),gone=[...dismissedSet()].filter(k=>k.includes('|low|')&&!now.has(k));if(gone.length)syncDismissed([],gone)}
  // Simpan perubahan di perangkat dulu (antrean), lalu cocokkan dengan server.
  async function syncDismissed(add=[],remove=[]){
   if(!data?.me)return;
   const id=data.me.id,queueKey='figiha.expqueue.'+id,listKey=expKey();
   const read=()=>{try{return JSON.parse(localStorage.getItem(queueKey)||'null')}catch{return null}};
   const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
   // pertama kali: kirim juga yang sudah pernah dihapus di perangkat ini
   const q=read()||{add:[...dismissedSet()],remove:[]};
   q.add=[...new Set([...q.add.filter(k=>!remove.includes(k)),...add])];
   q.remove=[...new Set([...q.remove.filter(k=>!add.includes(k)),...remove])];
   write(queueKey,q);
   const local=dismissedSet();add.forEach(k=>local.add(k));remove.forEach(k=>local.delete(k));saveDismissed(local);
   try{
    const server=await db.notif(q.add,q.remove);
    if(!server||data?.me?.id!==id)return;
    const now=read()||{add:[],remove:[]};
    now.add=now.add.filter(k=>!q.add.includes(k));now.remove=now.remove.filter(k=>!q.remove.includes(k));write(queueKey,now);
    const set=new Set([...server,...now.add]);now.remove.forEach(k=>set.delete(k));write(listKey,[...set]);
   }catch{} // offline atau SQL belum dijalankan: antrean dikirim lagi nanti
  }
  // Ambil data terbaru dari perangkat lain tanpa mengganggu yang sedang diketik.
  let syncing=false;
  async function quietSync(){
   if(syncing||busy||!data||!db.session()||document.hidden)return;
   syncing=true;
   try{
    await syncDismissed();
    const id=refreshId,fresh=await db.state();
    const typing=document.activeElement?.matches('input,textarea,select');
    if(id===refreshId&&data&&!busy&&!dlg.open&&!typing&&JSON.stringify(fresh)!==JSON.stringify(data)){
     data=fresh;brand={name:data.settings.name,logo:data.settings.logo||''};saveBrand();saveNav();draftLogo=brand.logo;
     const y=scrollY;render();scrollTo(0,y);
    }
    if($('#expbox'))renderExpiry();else updateBell();
   }catch{}finally{syncing=false}
  }
  document.addEventListener('visibilitychange',quietSync);
  setInterval(quietSync,30000);
  function expState(){
   const dis=dismissedSet();
   return {selecting:expSelecting,selected:expSelected,restorable:reminders(data).filter(x=>dis.has(x.key)).length};
  }
  function openExpiry(){
   expSelecting=false;expSelected=new Set();
   modal('Pengingat',expiryNotice(activeExpiring(),expState()));
  }
  function renderExpiry(){
   const box=$('#expbox');
   if(box)box.innerHTML=expiryInner(activeExpiring(),expState());
   updateBell();
  }
  function removeExpiry(keys){
   syncDismissed(keys);
   expSelected=new Set([...expSelected].filter(k=>!keys.includes(k)));
   if(!activeExpiring().length)expSelecting=false;
   renderExpiry();
  }
  function updateBell(){
   const show=Boolean(data&&allowed('stok')),items=show?activeExpiring():[];
   document.querySelectorAll('.bellbtn').forEach(b=>{
    b.hidden=!show;
    const badge=b.querySelector('.bellbadge');
    badge.hidden=!items.length;badge.textContent=items.length>9?'9+':items.length;
    badge.classList.toggle('danger',items.some(x=>x.urgent));
   });
  }
  function checkExpiry(){
   if(!data||!allowed('stok')||dlg.open)return;
   const items=activeExpiring();if(!items.length)return;
   const key='figiha.expiry.'+data.me.id,now=today();
   let last=null;try{last=localStorage.getItem(key)}catch{}
   if(last){
    const a=ApotekDates.parse(last),b=ApotekDates.parse(now),gap=Math.round((Date.UTC(b.y,b.m,b.d)-Date.UTC(a.y,a.m,a.d))/864e5);
    if(gap<(items[0].urgent?1:7))return;
   }
   try{localStorage.setItem(key,now)}catch{}
   openExpiry();
  }
  document.addEventListener('pointerdown',e=>{
   const item=e.target.closest('.expitem:not(.selecting)');
   if(!item||e.target.closest('button'))return;
   swipe={item,x:e.clientX,y:e.clientY,dx:0,locked:false,id:e.pointerId};
  });
  document.addEventListener('pointermove',e=>{
   if(!swipe||e.pointerId!==swipe.id)return;
   const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
   if(!swipe.locked){
    if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
    if(Math.abs(dy)>Math.abs(dx)){swipe=null;return}
    swipe.locked=true;swipe.item.setPointerCapture?.(e.pointerId);swipe.item.classList.add('dragging');
   }
   swipe.dx=Math.max(0,dx);swipe.item.style.transform='translateX('+swipe.dx+'px)';
  });
  function endSwipe(e){
   if(!swipe||e.pointerId!==swipe.id)return;
   const s=swipe;swipe=null;
   if(!s.locked)return;
   s.item.classList.remove('dragging');
   if(s.dx>s.item.offsetWidth*.35){
    s.item.style.transform='translateX(110%)';s.item.parentElement.classList.add('removing');
    setTimeout(()=>removeExpiry([s.item.dataset.key]),200);
   }else s.item.style.transform='';
  }
  document.addEventListener('pointerup',endSwipe);
  document.addEventListener('pointercancel',endSwipe);
  document.addEventListener('keydown',e=>{
   if((e.key===' '||e.key==='Enter')&&e.target.matches?.('.expitem.selecting')){e.preventDefault();e.target.click()}
  });
  function nav(m){
   if(!allowed(m))return;
   if(mobileUI()&&m==='kasir'&&rootIsKasir&&histDepth()>0&&!isSubPage()){selectMenu();cartPushed=false;dbUnlocked=false;navDir='l';history.go(-histDepth());return}
   selectMenu();cartPushed=false;dbUnlocked=false;const prevPage=page,fromList=page==='pengaturan'&&!settingsOpen;settingsOpen=false;navDir=NAVORDER.indexOf(m)<NAVORDER.indexOf(page)?'l':'r';page=m;mg.search='';mg.pg={};draftLogo=data.settings.logo||'';
   if(mobileUI()){if(fromList&&!isTab(m)){navDir='r';navSlide=true}const d=histDepth();if(m!==prevPage)history.pushState({d:d+1},'','#'+m);else history.replaceState({d},'','#'+m)}else if(location.hash!=='#'+m)location.hash=m;
   renderSwap();
  }
  function render(){
   clearTimeout(swapTimer);clearTimeout(pageTimer);$('#main')?.removeAttribute('aria-busy');
   if(data&&!allowed(page))page=Object.keys(db.menus).find(allowed)||'noaccess';
   document.title=(data?db.menus[page]||'Akun':'Masuk')+' · '+(brand.name||'Toko Bangunan');
   if(page!=='pengaturan')dbUnlocked=false;
   if(settingsTab==='koneksi'&&!dbUnlocked)settingsTab='bisnis';
   $('#header').className='sitehead';
   renderNavigation(data?.me,page,brand,allowed);
   syncCartPage();
   document.body.classList.toggle('subpage',isSubPage());
   if(!data){$('#main').innerHTML=loginView('',brand.name,brand.logo);if(authError){feedback(authError,'error');authError=''}return}
   $('#main').innerHTML=page==='kasir'?pos():page==='pengaturan'?settingsView(data,settingsTab,draftLogo,mobileUI()?(settingsOpen?'detail':'list'):''):page==='noaccess'?empty('Belum ada menu yang diizinkan','Hubungi pemilik untuk mengatur akses akun Anda.'):asSub(management(page,data));
   updateBell();
  }
  function asSub(html){
   if(!isSubPage())return html;
   return html.replace(/^<div class="pagehead"><div><h1>([^<]*)<\/h1><\/div>([\s\S]*?)<button type="button" class="bellbtn"[\s\S]*?<\/button><\/div>/,(_,t,act)=>'<div class="subhead"><button type="button" class="subback" data-a="setback" aria-label="Kembali">'+icon('back',22)+'</button><h1>'+t+'</h1>'+(act?'<span class="subact">'+act+'</span>':'')+'</div>');
  }
  function closeSub(){
   navSlide=true;
   if(histDepth()>0){history.back();return}
   history.replaceState({d:0},'',location.pathname+location.search+'#pengaturan');
   navDir='l';page='pengaturan';settingsOpen=false;dbUnlocked=false;renderSwap();
  }
  function signOut(){
   db.logout();try{localStorage.removeItem(navKey)}catch{}const closed=close();dbUnlocked=false;data=null;authError='';cartKey='';currentSale=null;cart={};pending=false;settingsTab='bisnis';settingsOpen=false;
   page='kasir';rootIsKasir=true;
   return closed.then(()=>{history.replaceState({d:0},'',location.pathname+location.search);return refresh()});
  }
  function pos(){
   const dt='<div class="date">'+icon('calendar',18)+'<span class="dlong">'+date(Date.now(),{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</span><span class="dshort">'+date(Date.now(),{day:'numeric',month:'short',year:'numeric'})+'</span></div>';
   return head('Kasir',dt)+'<div class="pos"><section class="catalog"><div class="toolsrow">'+search('catalogsearch',query,'Cari produk atau SKU…')+btn('filter','Filter','filter',sort!=='default'||available?'dark':'')+'</div><div class="chips" aria-label="Kategori produk">'+['Semua',...new Set([...db.categories,...data.products.map(p=>p.category)])].map(c=>'<button class="chip '+(category===c?'on':'')+'" data-a="category" data-id="'+h(c)+'" aria-pressed="'+(c===category)+'">'+(c==='Semua'?icon('grid',15):'')+h(c)+'</button>').join('')+'</div><div id="cataloglist">'+catalogList()+'</div></section><aside id="cart" class="cartpanel">'+cartView()+'</aside></div><div id="mobilecart">'+mobileCart()+'</div>';
  }
  let pageTimer;
  function showTableLoading(){
   clearTimeout(pageTimer);
   const wrap=document.querySelector('#mgrows>.tablewrap,#mgrows>.empty,.tablewrap.nums,#cataloglist>.products');
   if(!wrap)return;
   const node=document.createElement('div');node.className='pgskel';node.setAttribute('aria-busy','true');
   let shell='';
   if(wrap.classList.contains('tablewrap')){const copy=wrap.cloneNode(true);copy.querySelectorAll('tbody').forEach(t=>t.remove());shell=copy.outerHTML}
   node.innerHTML=shell+loadingBlock();
   wrap.replaceWith(node);
   if(node.getBoundingClientRect().top<0)node.scrollIntoView({block:'start'});
   pageTimer=setTimeout(()=>{if(node.isConnected)node.replaceWith(wrap)},loadMs);
  }
  function repage(){
   const y=scrollY;
   if(page==='laporan')render();
   else{const box=$('#mgrows');if(!box)return;box.innerHTML=managementRows(page==='pengaturan'?'pegawai':page,data)}
   if(page==='laporan')scrollTo(0,y);
   showTableLoading();
  }
  function catalogSwap(){
   const box=$('#cataloglist');if(!box||!data)return;
   box.innerHTML=catalogList();
   showTableLoading();
  }
  function catalogList(){
   let q=query.toLowerCase().trim(),products=data.products.filter(p=>(category==='Semua'||category===p.category)&&(!available||avail(p)>0)&&[p.name,p.sku,p.detail].join(' ').toLowerCase().includes(q));
   if(sort==='low')products.sort((a,b)=>a.price-b.price);if(sort==='high')products.sort((a,b)=>b.price-a.price);if(sort==='name')products.sort((a,b)=>a.name.localeCompare(b.name,'id'));
   return '<div class="sectionline"><h2>Katalog produk</h2><span>'+products.length+' produk</span></div><div class="products">'+(products.map(p=>'<article class="card"><button class="photo" data-a="add" data-id="'+h(p.id)+'" aria-label="Tambah '+h(p.name)+'" '+(!avail(p)?'disabled':'')+'>'+photo(p)+'</button><div class="cardbody"><span class="tag">'+h(p.category)+'</span><h3>'+h(p.name)+'</h3><span class="productdesc">'+h(p.detail||p.sku)+'</span><div class="cardbottom"><div><span class="price">'+rp(p.price)+'</span> <span class="unit">/ '+h(p.unit.toLowerCase())+'</span></div><div class="addcol"><span class="stocktag '+(avail(p)===0?'zero':avail(p)<=p.minimum?'low':'')+'" data-sid="'+h(p.id)+'">Stok <span class="stocknum">'+avail(p)+'</span></span><button class="square" type="button" data-a="add" data-id="'+h(p.id)+'" aria-label="Tambahkan '+h(p.name)+' ke keranjang" '+(!avail(p)?'disabled':'')+'>'+icon('plus',17)+'</button></div></div></div></article>').join('')||empty('Produk tidak ditemukan',data.products.length?'Coba kata kunci atau kategori lain.':'Tambahkan produk melalui menu Stok.'))+'</div>';
  }
  function cartView(){const {qty,sub,total,lines}=totals();
   return '<div class="boxhead"><div class="boxname"><button type="button" class="cartback" data-a="cartback" aria-label="Kembali ke katalog">'+backArrow+'</button><span class="boxicon logo"><img alt="" src="'+h(logoUrl(brand.logo)||'icon.svg')+'"></span><h2>Keranjang</h2></div><span class="count">'+qty+' item</span></div>'+(qty?'<div class="cartitems">'+lines.map(({p,qty})=>'<div class="cartitem" data-pid="'+h(p.id)+'"><span class="thumb">'+photo(p)+'</span><div class="carttext"><b>'+h(p.name)+'</b><small>'+rp(p.price)+' / '+h(p.unit.toLowerCase())+'</small><div class="qty">'+ib('minus','Kurangi '+p.name,'minus',p.id,'')+'<input class="qtyinput qtyval" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="4" aria-label="Jumlah '+h(p.name)+'" data-pid="'+h(p.id)+'" value="'+qty+'">'+ib('add','Tambah '+p.name,'plus',p.id,'')+'</div></div>'+ib('remove','Hapus '+p.name,'trash',p.id)+'</div>').join('')+'</div>':'<div class="emptycart"><div class="receipt-art" aria-hidden="true"><span class="paper"><i></i><i></i><i></i></span><b>+</b></div><strong>Keranjang masih kosong</strong><p>Pilih produk dari katalog untuk menambahkannya ke sini.</p><button type="button" class="btn cartback-btn" data-a="cartback">Kembali ke katalog</button></div>')+'<div class="summary">'+line('Subtotal',rp(sub))+'<div class="line"><span>Diskon</span><button class="linkbtn" data-a="discount" '+(!qty?'disabled':'')+' aria-label="Atur diskon">'+(discount?'− '+rp(discount):rp(0))+(qty?' '+icon('edit',12):'')+'</button></div><div class="line total"><span>Total pembayaran</span><strong>'+rp(total)+'</strong></div><button class="btn primary full" data-a="pay" '+(!qty?'disabled':'')+'>'+icon('wallet',18)+' Bayar'+(qty?' '+rp(total):'')+'</button>'+(qty?btn('cancelsale','Batalkan transaksi','trash','full cancelsale'):'')+'</div>';
  }
  const mobileCart=()=>totals().qty?btn('jumpcart','Keranjang · '+rp(totals().total),'bag','primary floatcart'):'';
  function updateCart(){saveDraft();$('#cart').innerHTML=cartView();$('#mobilecart').innerHTML=mobileCart()}
  function cartFx(button,id,isNew){
   const card=button.closest('.card'),sq=card?.querySelector('.square'),img=card?.querySelector('.photo img');
   if(sq){const old=sq.innerHTML;sq.innerHTML=icon('check',17);sq.classList.add('ok');setTimeout(()=>{if(sq.isConnected){sq.innerHTML=old;sq.classList.remove('ok')}},800)}
   const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const row=[...document.querySelectorAll('#cart .cartitem')].find(r=>r.dataset.pid===id);
   const list=$('#cart .cartitems');
   if(isNew&&list)list.scrollTop=list.scrollHeight;
   const inView=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.bottom>0&&r.top<innerHeight};
   const mobile=$('#mobilecart .floatcart');
   const rowTarget=row&&inView(row)?row:null;
   const target=rowTarget?(row.querySelector('.thumb')||row):(mobile&&mobile.getClientRects().length?mobile:null);
   const reveal=()=>{
    if(!row||reduce)return;
    if(isNew)row.animate([{opacity:0,transform:'translateY(-14px) scale(.9)',clipPath:'inset(0 0 100% 0)',backgroundColor:'#fff2e9'},{opacity:1,transform:'translateY(0) scale(1.03)',clipPath:'inset(0 0 0 0)',backgroundColor:'#fff2e9',offset:.6},{opacity:1,transform:'scale(1)',clipPath:'inset(0 0 0 0)',backgroundColor:'rgba(255,242,233,0)'}],{duration:520,easing:'cubic-bezier(.2,.8,.2,1)'});
    else row.animate([{backgroundColor:'#fff2e9'},{backgroundColor:'rgba(255,242,233,0)'}],{duration:600,easing:'ease-out'});
    const q=row.querySelector('.qty .qtyval');q?.animate([{transform:'scale(1)'},{transform:'scale(1.5)'},{transform:'scale(1)'}],{duration:340,easing:'ease-out'});
   };
   if(!target||reduce){reveal();return}
   if(isNew&&row&&rowTarget)row.style.opacity='0';
   const from=(sq||button).getBoundingClientRect(),to=target.getBoundingClientRect(),size=rowTarget?42:30,dot=document.createElement('span');
   dot.className='flydot';dot.style.width=dot.style.height=size+'px';if(img)dot.style.backgroundImage='url("'+img.src+'")';
   dot.style.left=from.left+from.width/2-size/2+'px';dot.style.top=from.top+from.height/2-size/2+'px';
   document.body.append(dot);
   const dx=to.left+to.width/2-(from.left+from.width/2),dy=to.top+to.height/2-(from.top+from.height/2);
   const end=rowTarget?.9:.35;
   const anim=dot.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+dx*.45+'px,'+(dy*.45-70)+'px) scale(1)',opacity:1,offset:.45},{transform:'translate('+dx+'px,'+dy+'px) scale('+end+')',opacity:rowTarget?1:.55}],{duration:700,easing:'cubic-bezier(.45,.05,.4,1)'});
   anim.onfinish=()=>{dot.remove();if(row)row.style.opacity='';reveal();if(!rowTarget)for(const el of [mobile,$('#cart .count')])el?.animate([{transform:'scale(1)'},{transform:'scale(1.28)'},{transform:'scale(1)'}],{duration:320,easing:'ease-out'})};
  }
  function trashFx(row){
   return new Promise(resolve=>{
    const bin=row?.querySelector('[data-a="remove"],[data-a="deleteproduct"]'),thumb=row?.querySelector('.thumb');
    if(!row||!bin||!thumb||matchMedia('(prefers-reduced-motion: reduce)').matches||!row.getClientRects().length){resolve();return}
    const img=thumb.querySelector('img'),from=thumb.getBoundingClientRect(),to=bin.getBoundingClientRect(),size=Math.min(42,Math.max(28,from.width));
    const dot=document.createElement('span');dot.className='flydot';dot.style.width=dot.style.height=size+'px';dot.style.borderRadius='10px';
    dot.style.background=img?'#fff center/cover no-repeat':'#eeece9';if(img)dot.style.backgroundImage='url("'+img.src+'")';
    dot.style.left=from.left+from.width/2-size/2+'px';dot.style.top=from.top+from.height/2-size/2+'px';
    document.body.append(dot);thumb.style.visibility='hidden';
    row.animate([{opacity:1},{opacity:.45}],{duration:300,fill:'forwards'});
    const dx=to.left+to.width/2-(from.left+from.width/2),dy=to.top+to.height/2-(from.top+from.height/2);
    bin.animate([{transform:'rotate(0)'},{transform:'rotate(-16deg) scale(1.25)',offset:.35},{transform:'rotate(12deg) scale(1.25)',offset:.6},{transform:'rotate(0) scale(1)'}],{duration:640,delay:240,easing:'ease-in-out'});
    bin.animate([{color:'inherit'},{color:'#d64545',offset:.4},{color:'inherit'}],{duration:760,delay:200});
    const fly=dot.animate([{transform:'translate(0,0) scale(1) rotate(0)',opacity:1},{transform:'translate('+dx*.5+'px,'+(dy*.5-34)+'px) scale(.8) rotate(100deg)',opacity:1,offset:.5},{transform:'translate('+dx+'px,'+dy+'px) scale(.12) rotate(300deg)',opacity:.2}],{duration:560,easing:'cubic-bezier(.5,0,.75,.4)'});
    fly.onfinish=()=>{
     dot.remove();
     const h0=row.offsetHeight;row.style.overflow='hidden';
     const out=row.tagName==='TR'?row.animate([{opacity:.45,transform:'translateX(0)'},{opacity:0,transform:'translateX(-24px)'}],{duration:260,fill:'forwards'}):row.animate([{height:h0+'px',opacity:.45},{height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px'}],{duration:280,easing:'ease-in',fill:'forwards'});
     out.onfinish=resolve;
    };
   });
  }
  function changeQty(id,mode){const p=product(id);if(pending){feedback('Selesaikan pemeriksaan pembayaran sebelumnya.','error');return}let n=mode==='remove'?0:(cart[id]||0)+(mode==='add'?1:-1);if(n>avail(p)){feedback('Jumlah melebihi stok yang belum kedaluwarsa.','error');return}if(n<=0)delete cart[id];else cart[id]=n;discount=Math.min(discount,totals().sub);updateCart()}
  function setQty(id,raw){
   const p=product(id);if(!p)return;
   if(pending){feedback('Selesaikan pemeriksaan pembayaran sebelumnya.','error');updateCart();return}
   const txt=String(raw).trim(),cur=cart[id]||0;
   let n=parseInt(txt,10);
   const box=[...document.querySelectorAll('#cart .qtyinput')].find(i=>i.dataset.pid===id);
   if(!txt||!Number.isFinite(n)){if(box)box.value=cur;return}
   if(n<=0){if(box)box.value=cur;askRemove(id);return}
   if(n>avail(p)){feedback('Jumlah melebihi stok yang belum kedaluwarsa.','error');n=avail(p)}
   if(n<=0){askRemove(id);return}
   if(n===cur){if(box)box.value=cur;return}
   cart[id]=n;discount=Math.min(discount,totals().sub);updateCart();
  }
  function payment(){const {sub,total,qty}=totals();if(!qty)return;
   if(pending){const prev=JSON.parse(sessionStorage.getItem(cartKey+'.payment')||'null');if(prev){modal('Periksa pembayaran','<p class="note">Pembayaran sebelumnya belum terkonfirmasi. Tekan periksa untuk mengambil struk atau menyelesaikan transaksi dengan nomor yang sama.</p>'+btn('retry','Periksa transaksi','receipt','primary')+'<p class="error"></p>');return}}
   modal('Pembayaran','<form id="paymentform">'+line('Jumlah produk',qty+' item')+line('Subtotal',rp(sub))+line('Diskon',rp(discount))+'<div class="line total"><span>Total pembayaran</span><strong>'+rp(total)+'</strong></div><div class="formgrid">'+field('Metode pembayaran','method','Tunai',{items:['Tunai','QRIS','Debit','Transfer'],wide:true})+field('Uang diterima (Rp)','paid',total,{type:'number',required:true,min:total,wide:true,extra:'step="1"'})+'</div><div class="sectiongap" id="change">'+line('Kembalian',rp(0))+'</div>'+formEnd('Selesaikan pembayaran')+'</form>');
  }
  function showReceipt(s){currentSale=s;modal('Struk penjualan',ticket(s)+'<div class="actions">'+btn('close','Tutup')+btn('print','Cetak struk','print','primary')+'</div>')}
  async function doPrint(){
   document.documentElement.style.setProperty('--paper',currentSale.business.width==='58'?'58mm':'80mm');
   const printArea=$('#print');printArea.innerHTML=ticket(currentSale);
   await Promise.allSettled(Array.from(printArea.querySelectorAll('img'),img=>img.decode()));
   window.print();
  }
  function account(){const m=data.me;modal('Akun pengguna',line('Nama',m.name)+line('Peran',m.owner?'Pemilik':'Pegawai')+line('Penyimpanan',db.config()?'Database online':'Hanya di perangkat ini')+'<div class="actions">'+(allowed('pengaturan')?btn('opensettings','Pengaturan','pengaturan'):'')+btn('logout','Keluar akun','logout')+'</div>')}
  function edit(kind,id){
   const [key,label,form]={product:['products','produk',productForm],supplier:['suppliers','suplier',supplierForm],employee:['staff','pegawai',employeeForm]}[kind];
   if(kind==='employee'&&!owner())return;
   const draftId=id||db.uuid();
   view(()=>{
    editing=id?data[key].find(x=>x.id===id):null;
    if(kind==='employee')employeeDraftId=draftId;
    modal(editing?'Edit '+(kind==='product'?'Produk '+editing.name:label):'Tambah '+label,form(editing||undefined,data),'page');
   });
  }
  async function readPhoto(file){if(!file?.size)return editing?.image||'';if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Pilih JPG, PNG, atau WebP maksimal 12 MB.');
   const bitmap=await createImageBitmap(file),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));let canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();return canvas.toDataURL('image/jpeg',.82);
  }
  const confirmForms={
   businessform:['Simpan perubahan?','Identitas toko dan isi struk akan diperbarui.','Simpan','check'],
   configform:['Simpan koneksi database?','Koneksi baru akan dipakai dan Anda perlu masuk kembali.','Simpan','database'],
   employeeform:['Simpan akun?','Data akun login ini akan disimpan.','Simpan','check'],
   passwordform:['Simpan kata sandi?','Kata sandi akun ini akan diganti.','Simpan','lock'],
   stockinform:['Tambah stok?','Barang masuk akan dicatat di stok dan laporan.','Tambah','plus'],
   batchform:['Simpan perubahan?','Perubahan jumlah akan dicatat di laporan keluar masuk.','Simpan','check'],
   productform:()=>editing?['Simpan perubahan produk?','Nama, harga, dan stok produk ini akan diperbarui.','Simpan','check']:['Tambah produk baru?','Produk baru akan ditambahkan ke daftar stok.','Tambah','plus'],
   supplierform:()=>editing?['Simpan perubahan suplier?','Data suplier ini akan diperbarui.','Simpan','check']:['Tambah suplier baru?','Suplier baru akan ditambahkan ke daftar.','Tambah','plus'],
   discountform:['Terapkan diskon?','Potongan harga akan dikurangkan dari total pembayaran.','Terapkan','check'],
   ownerform:['Buat akun pemilik?','Akun ini akan dipakai untuk masuk dan mengelola data apotek.','Buat akun','user']
  };
  let askOpen=null;
  function askConfirm(title,text,okLabel='Ya',iconName='check'){
   if(askOpen)return askOpen;
   askOpen=new Promise(resolve=>{
    const d=document.createElement('dialog');d.className='askdlg';
    d.innerHTML='<span class="askicon">'+icon(iconName,26)+'</span><h2>'+h(title)+'</h2><p>'+h(text)+'</p><div class="actions"><button type="button" class="btn" data-ask="no">Batal</button><button type="button" class="btn dark" data-ask="yes">'+h(okLabel)+'</button></div>';
    let done=false;
    const finish=v=>{if(done)return;done=true;d.classList.add('closing');setTimeout(()=>{d.close();d.remove();askOpen=null;resolve(v)},170)};
    d.addEventListener('click',e=>{const b=e.target.closest('[data-ask]');if(b)finish(b.dataset.ask==='yes');else if(e.target===d)finish(false)});
    d.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
    document.body.append(d);d.showModal();d.querySelector('[data-ask="yes"]').focus();
   });
   return askOpen;
  }
  function askPassword(text){
   return new Promise(resolve=>{
    const d=document.createElement('dialog');d.className='askdlg';
    d.innerHTML='<span class="askicon">'+icon('lock',26)+'</span><h2>Konfirmasi kata sandi</h2><p>Masukkan kata sandi akun <b>'+h(data.me.name)+'</b> '+text+'</p><div class="askpw">'+field('Kata sandi','password','',{type:'password',placeholder:'Kata sandi akun Anda',extra:'autocomplete="current-password"'})+'<p class="error" role="alert"></p></div><div class="actions"><button type="button" class="btn" data-ask="no">Batal</button><button type="button" class="btn dark" data-ask="yes">Lanjutkan</button></div>';
    let done=false,checking=false;
    const input=()=>d.querySelector('input'),say=m=>{d.querySelector('.error').textContent=m};
    const finish=v=>{if(done)return;done=true;d.classList.add('closing');setTimeout(()=>{d.close();d.remove();resolve(v)},170)};
    const verify=async()=>{
     if(checking)return;const pw=input().value;if(!pw){say('Isi kata sandi.');return}
     checking=true;const yes=d.querySelector('[data-ask="yes"]');yes.classList.add('loading');yes.disabled=true;say('');
     try{await db.login(data.me.username||data.me.employee_code,pw);finish(true)}
     catch(e){say(/jaringan|fetch|network|timeout|50\d/i.test(e.message)?e.message:'Kata sandi salah.');input().select()}
     finally{checking=false;yes.classList.remove('loading');yes.disabled=false}
    };
    d.addEventListener('click',e=>{const b=e.target.closest('[data-ask]');if(!b){if(e.target===d)finish(false);return}if(b.dataset.ask==='yes')verify();else finish(false)});
    d.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();verify()}});
    d.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
    document.body.append(d);d.showModal();input().focus();
   });
  }
  let clearing=false;
  function clearCart(){
   if(clearing)return;
   clearing=true;
   const items=[...document.querySelectorAll('#cart .cartitem')],reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
   items.forEach((el,i)=>{el.style.setProperty('--i',i);el.classList.add('leaving')});
   document.querySelectorAll('#cart button').forEach(b=>{b.disabled=true});
   setTimeout(()=>{clearing=false;resetDraft();updateCart();feedback('Transaksi dibatalkan.')},reduce?0:items.length*70+450);
  }
  function runSearch(id){
   const el=$('#'+id);if(!el)return;
   if(id==='catalogsearch'){query=el.value;catalogSwap()}
   else{mg.search=el.value;mg.pg={};repage()}
   if(document.activeElement===el&&matchMedia('(pointer:coarse)').matches)el.blur();
  }
  function askRemove(id){const p=product(id);modal('Hapus dari keranjang','<p class="note">Hapus <b>'+h(p.name)+'</b> dari keranjang?</p><div class="actions">'+btn('close','Batal')+btn('confirmremove','Hapus','trash','dark',id)+'</div>')}
  let pendingPay=null;
  function doneFx(total){
   return new Promise(resolve=>{
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,o=document.createElement('div');
    o.className='donefx';o.setAttribute('role','status');
    o.innerHTML='<div class="donebox"><div class="donering"><svg viewBox="0 0 52 52" aria-hidden="true"><circle class="dc" cx="26" cy="26" r="23"/><path class="dp" d="M15 27l8 8 15-17"/></svg>'+Array.from({length:12},(_,n)=>'<i style="--a:'+n*30+'deg"></i>').join('')+'</div><strong>Pembayaran selesai</strong><span>'+rp(total)+'</span></div>';
    document.body.append(o);
    setTimeout(()=>{o.classList.add('out');setTimeout(()=>{o.remove();resolve()},300)},reduce?700:2000);
   });
  }
  function stockFx(before,delay=0){
   const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
   document.querySelectorAll('[data-sid]').forEach(el=>{
    const num=el.querySelector('.stocknum'),from=before[el.dataset.sid],to=Number(num.textContent);
    if(from===undefined||from<=to||reduce)return;
    const badge=document.createElement('span');badge.className='stockminus';badge.textContent='−'+(from-to);setTimeout(()=>{el.append(badge);setTimeout(()=>badge.remove(),1300)},delay);
    el.classList.add('dec');num.textContent=from;
    const start=performance.now()+delay,dur=Math.min(1100,450+(from-to)*60);
    const step=t=>{const k=Math.max(0,Math.min(1,(t-start)/dur));num.textContent=Math.round(from-(from-to)*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(step);else{num.textContent=to;setTimeout(()=>el.classList.remove('dec'),350)}};
    requestAnimationFrame(step);
   });
  }
  async function finishPayment(payload){
   pending=true;sessionStorage.setItem(cartKey+'.payment',JSON.stringify(payload));saveDraft();
   const before=Object.fromEntries((data?.products||[]).map(p=>[p.id,avail(p)]));
   try{const s=await db.checkout(payload.id,payload.items,payload.discount,payload.paid,payload.method);resetDraft();sessionStorage.removeItem(cartKey+'.payment');await refresh();await close();leaveCart();stockFx(before,1700);await doneFx(s.total);const low=payload.items.map(i=>product(i.id)).filter(p=>p&&stockLevel(p));feedback(low.length?'Pembayaran berhasil. Stok menipis: '+low.map(p=>p.name+' (sisa '+avail(p)+')').join(', '):'Pembayaran berhasil.');showReceipt(s)}
   catch(e){if(!/jaringan|fetch|network|timeout|502|503|504/i.test(e.message)){pending=false;saveDraft();sessionStorage.removeItem(cartKey+'.payment')}throw e}
  }
  function err(e,form){if(form?.id==='loginform'){feedback(e.message,'error');return}let el=form?.querySelector('.error')||(dlg.open?dlg.querySelector('.error'):null);if(el)el.textContent=e.message;else feedback(e.message,'error')}
  document.addEventListener('click',e=>{
   const t=e.target.closest('.pwtoggle');if(!t)return;
   const input=t.parentElement.querySelector('input'),show=input.type==='password';
   input.type=show?'text':'password';t.classList.toggle('on',show);t.setAttribute('aria-label',show?'Sembunyikan kata sandi':'Tampilkan kata sandi');
  });
  document.addEventListener('click',async e=>{
   const button=e.target.closest('[data-a]');if(!button||button.disabled||busy)return;const a=button.dataset.a,id=button.dataset.id;
   if(['confirmdelete','test','retry','confirmpay'].includes(a))button.classList.add('loading');
   if(dlg.open&&(['stockin','batches','batchedit','password'].includes(a)||a==='supplier'&&id||a==='stockpick'))pushNext=true;
   try{switch(a){
   case 'togglemenu':toggleMenu();break;case 'closemenu':closeMenu();break;case 'togglegroup':button.closest('.snav-group').classList.toggle('collapsed');button.setAttribute('aria-expanded',String(!button.closest('.snav-group').classList.contains('collapsed')));break;
   case 'setup-owner':if(!data&&db.needsOwner())modal('Siapkan akun pemilik demo',ownerForm());break;
   case 'password':if(owner()){
    view(()=>{editing=data.staff.find(s=>s.id===id);if(editing)modal('Atur kata sandi',passwordForm(editing))});
   }break;
   case 'clearlogo':{if(!await askConfirm('Hapus logo?','Logo akan dilepas dari website dan struk setelah pengaturan disimpan.','Hapus','trash'))break;const f=$('#businessform');if(f){draftLogo='';f.elements.logoFile.value='';updateLogoTile('');$('#receipt-preview').innerHTML=receiptPreview(receiptValues(f,''))}break}
   case 'nav':nav(id);break;case 'notif':openExpiry();break;case 'expdel':removeExpiry([id]);break;case 'expselect':expSelecting=!expSelecting;expSelected=new Set();renderExpiry();break;case 'expcheck':if(expSelected.has(id))expSelected.delete(id);else expSelected.add(id);renderExpiry();break;case 'expall':{const keys=activeExpiring().map(x=>x.key);expSelected=keys.every(k=>expSelected.has(k))?new Set():new Set(keys);renderExpiry();break}case 'expdelsel':removeExpiry([...expSelected]);break;case 'expclear':removeExpiry(activeExpiring().map(x=>x.key));break;case 'expreset':saveDismissed(new Set());renderExpiry();break;case 'expgo':await close();nav('stok');break;case 'home':if(data)nav(Object.keys(db.menus).find(allowed));break;
   case 'account':selectMenu();account();break;case 'close':await back();break;
   case 'category':category=id;render();catalogSwap();break;case 'add':case 'minus':{if(a==='minus'&&cart[id]===1&&!pending&&product(id)){askRemove(id);break}const before=totals().qty,had=(cart[id]||0)>0;changeQty(id,a);if(a==='add'&&button.closest('.card')&&totals().qty>before)cartFx(button,id,!had);break}
   case 'cancelsale':{if(pending){feedback('Selesaikan pemeriksaan pembayaran sebelumnya.','error');break}if(!totals().qty||clearing)break;if(await askConfirm('Batalkan transaksi?','Semua produk di keranjang akan dihapus dan diskon direset.','Batalkan','trash'))clearCart();break}
   case 'searchgo':runSearch(id);break;
   case 'searchtoggle':{const row=document.querySelector('.msearch');if(!row)break;const on=!row.classList.contains('open');row.classList.toggle('open',on);button.classList.toggle('on',on);button.setAttribute('aria-expanded',String(on));mg.searchOpen=on;if(on){const i=row.querySelector('input');if(i)i.focus()}break}
   case 'remove':{if(pending||!product(id)){changeQty(id,a);break}askRemove(id);break}
   case 'confirmpay':busy=true;await finishPayment(pendingPay);break;
   case 'confirmremove':{await close();if(!pending){busy=true;await trashFx([...document.querySelectorAll('#cart .cartitem')].find(r=>r.dataset.pid===id))}changeQty(id,'remove');if(!cart[id])feedback('Produk dihapus dari keranjang.');break}
   case 'jumpcart':openCartPage();break;case 'cartback':leaveCart();break;
   case 'filter':{
    const chip=(name,val,label,on)=>'<label class="fchip"><input type="radio" name="'+name+'" value="'+val+'" '+(on?'checked':'')+'><span>'+label+'</span></label>';
    modal('Filter produk','<form id="filterform" class="filtersheet"><div class="fsec"><h3>Urutkan</h3><div class="fchips">'+
     [['default','Urutan katalog'],['name','Nama A–Z'],['low','Harga terendah'],['high','Harga tertinggi']].map(([v,l])=>chip('sort',v,l,sort===v)).join('')+
     '</div></div><div class="fsec"><h3>Ketersediaan</h3><div class="fchips">'+chip('stockmode','all','Semua produk',!available)+chip('stockmode','available','Stok tersedia',available)+
     '</div></div><div class="fsheetfoot"><button type="button" class="btn" data-a="filterreset">Hapus</button><button type="submit" class="btn dark">Terapkan</button></div></form>','sheet');break}
   case 'filterreset':sort='default';available=false;close();render();if(page==='kasir')catalogSwap();break;
   case 'pgto':{const [key,n]=id.split(':');goPage(key,Number(n));repage();break}

   case 'discount':if(!pending)modal('Diskon transaksi','<form id="discountform">'+field('Potongan harga (Rp)','discount',discount,{type:'number',required:true,min:0,extra:'step="1" max="'+totals().sub+'"'})+formEnd('Terapkan diskon')+'</form>');break;
   case 'pay':payment();break;case 'retry':busy=true;await finishPayment(JSON.parse(sessionStorage.getItem(cartKey+'.payment')));break;
   case 'receipt':showReceipt(data.sales.find(s=>s.id===id));break;case 'print':if(await askConfirm('Cetak struk?','Struk akan dikirim ke dialog cetak browser.','Cetak','print')){busy=true;await doPrint()}break;
   case 'deleteproduct':{const p=data.products.find(x=>x.id===id);if(p)modal('Hapus produk','<p class="note">Produk <b>'+h(p.name)+'</b> akan dihapus permanen dari daftar stok. Riwayat transaksi yang sudah ada tidak berubah.</p><p class="error" role="alert"></p><div class="actions">'+btn('close','Batal')+btn('confirmdelete','Hapus','trash','dark',p.id)+'</div>');break}
   case 'confirmdelete':{const p=data.products.find(x=>x.id===id);if(!p)break;busy=true;await db.remove('products',p.id,p.rev);await close();await trashFx([...document.querySelectorAll('#mgrows tr')].find(r=>r.querySelector('[data-a="deleteproduct"]')?.dataset.id===p.id));await refresh();feedback('Produk dihapus.');break}
   case 'employee':if(id&&data.staff.find(x=>x.id===id)?.owner){askUnlock(()=>edit('employee',id),'owner');break}edit(a,id);break;
   case 'product':case 'supplier':edit(a,id);break;
   case 'stockin':view(()=>{const p=product(id);if(p){editing=p;modal('Tambah stok '+p.name,stockInForm(p,data),'page')}});break;
   case 'batches':view(()=>{const p=product(id);if(p){editing=p;modal('Tambah stok '+p.name,batchList(p,data),'page')}});break;
   case 'batchedit':view(()=>{const [pid,bid]=id.split('|'),p=product(pid),b=p?.batches.find(x=>x.id===bid);if(b){editing=p;modal('Edit stok '+p.name,batchForm(p,b),'page')}});break;
   case 'quickadd':{
    const opt=(act,ico,t,sub)=>'<button type="button" class="exportopt" data-a="'+act+'" data-id=""><span class="exporticon">'+icon(ico,22)+'</span><span><b>'+t+'</b><small>'+sub+'</small></span></button>';
    modal('Tambah','<div class="exportopts quickopts">'+(allowed('stok')?opt('stockpick','stok','Tambah stok','Barang masuk untuk produk yang sudah ada')+opt('product','plus','Tambah produk','Daftarkan produk baru'):'')+(allowed('suplier')?opt('supplier','suplier','Tambah suplier','Daftarkan suplier baru'):'')+'</div>','sheet');break}
   case 'stockpick':view(()=>modal('Pilih produk','<input type="search" id="picksearch" class="control" placeholder="Cari nama produk atau SKU…" aria-label="Cari produk"><div class="picklist">'+data.products.map(p=>'<button type="button" class="pickitem" data-a="stockin" data-id="'+h(p.id)+'"><span><b>'+h(p.name)+'</b><small>'+h(p.sku)+'</small></span><small>Stok '+h(p.stock)+'</small></button>').join('')+'</div>','page'));break;
   case 'reptab':mg.rep=id;mg.search='';render();break;
   case 'contact':view(()=>{const s=data.suppliers.find(s=>s.id===id);modal(s.name,contact(s,data.products)+(allowed('suplier')?'<div class="actions">'+btn('supplier','Edit suplier','edit','',s.id)+'</div>':''))});break;
   case 'export':modal('Ekspor laporan',exportChooser());break;case 'export-csv':if(await askConfirm('Ekspor laporan CSV?','File CSV akan diunduh sesuai periode yang dipilih.','Ekspor','download')){exportCsv(data);close()}break;case 'export-pdf':if(await askConfirm('Ekspor laporan PDF?','File PDF akan diunduh sesuai periode yang dipilih.','Ekspor','download')){exportPdf(data);close()}break;case 'setback':closeSub();break;case 'setopen':case 'tab':{const go=()=>{settingsTab=id;if(a==='setopen'){settingsOpen=true;navSlide=true;history.pushState({d:histDepth()+1},'','#pengaturan/'+id)}draftLogo=data.settings.logo||'';mg.search='';mg.pg={};renderSwap()};if(id==='koneksi'&&!dbUnlocked){askUnlock(go);break}if(id!=='koneksi')dbUnlocked=false;go();break}case 'opensettings':await close();nav('pengaturan');break;
   case 'connection':if(owner()&&!dbUnlocked)askUnlock(()=>modal('Pengaturan database',connectionView()));else if(owner()||!db.config())modal('Pengaturan database',connectionView());break;
   case 'test':{let f=button.closest('form');if(!f.reportValidity())return;busy=true;button.disabled=true;let v=asForm(f);await db.testConfig(db.parseConfig(v.url,v.key));f.querySelector('.error').textContent='';feedback('Koneksi, skema database, dan fungsi login siap.');break}
   case 'copycfg':{const t=$('#cfgcode');if(t){try{await navigator.clipboard.writeText(t.value)}catch{t.select();document.execCommand('copy')}feedback('Kode disalin.')}break}
   case 'logout':if(await askConfirm('Keluar dari akun?','Anda perlu masuk lagi untuk memakai aplikasi.','Keluar','logout'))await signOut();break;
   case 'disconnect':if(owner()&&await askConfirm('Putuskan database?','Aplikasi akan kembali ke mode demo dan Anda keluar dari akun.','Putuskan','database')){db.disconnect();brand={name:'Toko Bangunan',logo:''};try{localStorage.removeItem(brandKey)}catch{}await signOut()}break;
   }}catch(ex){err(ex,button.closest('form'))}finally{busy=false;button.classList.remove('loading');if(a==='test')button.disabled=false}
  });
  document.addEventListener('submit',async e=>{
   e.preventDefault();if(busy)return;const form=e.target,v=asForm(form),fd=new FormData(form),submit=e.submitter,b=form.id;if(confirmForms[b]){busy=true;const cf=typeof confirmForms[b]==='function'?confirmForms[b]():confirmForms[b];let ok=await askConfirm(...cf);if(ok&&((b==='employeeform'&&editing)||b==='passwordform'))ok=await askPassword(b==='passwordform'?'untuk mengganti kata sandi akun ini.':'untuk menyimpan perubahan akun ini.');busy=false;if(!ok)return}busy=true;if(submit){submit.disabled=true;submit.classList.add('loading')}let error=form.querySelector('.error');if(error)error.textContent='';
   try{
   if(b==='filterform'){sort=v.sort||'default';available=v.stockmode==='available';close();render();if(page==='kasir')catalogSwap();return}
   if(b==='discountform'){discount=Number(v.discount);close();updateCart();return}
   if(b==='paymentform'){const {total}=totals(),paid=Number(v.paid);pendingPay={id:orderId,items:totals().lines.map(({p,qty})=>({id:p.id,qty,price:p.price})),discount,paid,method:v.method};modal('Selesaikan pembayaran?','<p class="note">Pastikan pesanan dan nominal sudah benar sebelum menyelesaikan pembayaran.</p>'+line('Metode',v.method)+line('Total pembayaran',rp(total))+line('Uang diterima',rp(paid))+line('Kembalian',rp(paid-total))+'<p class="error" role="alert"></p><div class="actions">'+btn('pay','Kembali')+btn('confirmpay','Selesaikan','check','dark')+'</div>');return}
   if(b==='unlockform'){try{await db.login(data.me.username||data.me.employee_code,v.password)}catch(e){throw /jaringan|fetch|network|timeout|50\d/i.test(e.message)?e:Error('Kata sandi salah.')}if(unlockKind==='db')dbUnlocked=true;const go=afterUnlock;afterUnlock=null;await close();go?.();return}
   if(b==='ownerform'){await db.setupDemoOwner(v,v.password);await close();cartKey='';await refresh();return}
   if(b==='loginform'){await db.login(v.identifier,v.password);cartKey='';authError='';await refresh();feedback('Berhasil masuk.');return}
   if(b==='passwordform'){await db.setPassword(editing.id,v.password);await refresh();await back();feedback('Kata sandi disimpan.');return}
   if(b==='configform'){await db.connect(db.parseConfig(v.url,v.key));authError='';cartKey='';await close();await refresh();feedback('Database terhubung. Masuk dengan akun pemilik database.');return}
   if(b==='stockinform'||b==='batchform'){
    await db.stock(form.dataset.pid,editing.rev,b==='stockinform'?'in':'adjust',v);await refresh();await back();feedback(b==='stockinform'?'Stok ditambahkan.':'Perubahan disimpan.');return;
   }
   if(b==='businessform'){
    if(logoTask)await logoTask;
    const values=receiptValues(form,draftLogo);if(!values.name)throw Error('Isi nama apotek.');
    await db.save('settings',data.settings.id,data.settings.rev,values);
   }
   else{let kind={productform:'products',supplierform:'suppliers',employeeform:'staff'}[b];if(!kind)return;
   if(b==='productform'){v.image=await readPhoto(fd.get('upload'));delete v.upload;for(let n of ['stock','minimum','cost','price'])v[n]=Number(v[n]);if(editing)v.stock=editing.stock;v.sku=v.sku.trim();if(!v.sku||!v.unit.trim())throw Error('Isi SKU dan satuan penjualan.')}
   if(!v.name.trim())throw Error('Nama wajib diisi.');
   if(b==='employeeform'){
    if(!owner())throw Error('Hanya pemilik yang dapat mengatur akun.');
    const {password,...profile}=v;
    if(password&&new TextEncoder().encode(password).length>72)throw Error('Kata sandi maksimal 72 byte.');
    profile.menus=fd.getAll('menus');profile.active=fd.has('active');
    await db.save(kind,employeeDraftId,editing?.rev||0,profile);
    if(password){
     try{await db.setPassword(employeeDraftId,password)}
     catch(e){await refresh();editing=data?.staff.find(s=>s.id===employeeDraftId);
      if(editing)modal('Selesaikan aktivasi akun',passwordForm(editing,'Profil sudah tersimpan. '+e.message));
      else feedback(e.message,'error');return;
     }
    }
   }else await db.save(kind,editing?.id||db.uuid(),editing?.rev||0,v);
   }
   await refresh();await back();feedback('Perubahan disimpan.');
   }catch(ex){err(ex,form)}finally{busy=false;if(submit){submit.disabled=false;submit.classList.remove('loading')}}
  });
  document.addEventListener('input',e=>{let t=e.target;if(t.id==='picksearch'){const q=t.value.toLowerCase().trim();dlg.querySelectorAll('.pickitem').forEach(b=>{b.hidden=!b.textContent.toLowerCase().includes(q)});return}if(t.classList?.contains('qtyinput'))t.value=t.value.replace(/\D/g,'');if((t.id==='catalogsearch'||t.id==='mgsearch')&&t.value===''){runSearch(t.id)}
   if(t.form?.id==='businessform'&&t.name!=='logoFile')$('#receipt-preview').innerHTML=receiptPreview(receiptValues(t.form,draftLogo));
   if(t.name==='paid'&&$('#change'))$('#change').innerHTML=line('Kembalian',rp(Math.max(0,t.value-totals().total)));});
  document.addEventListener('change',async e=>{let t=e.target;if(t.classList?.contains('qtyinput')){setQty(t.dataset.pid,t.value);return}
   if(t.name==='logoFile'&&t.files[0]){
    const form=t.form,file=t.files[0];const task=resizeLogo(file);logoTask=task;
    try{const next=await task;if(logoTask===task&&form.isConnected&&t.files[0]===file){
     draftLogo=next;updateLogoTile(next);$('#receipt-preview').innerHTML=receiptPreview(receiptValues(form,next));form.querySelector('.error').textContent='';
    }}catch(error){t.value='';err(error,form)}finally{if(logoTask===task)logoTask=null}return;
   }
   if(t.name==='pgsize'){mg.size=Number(t.value);mg.pg={};repage()}
   if(t.name==='mvtype'||t.name==='mvsupplier'){mg[t.name]=t.value;render()}
   if(t.name==='period'){mg.period=t.value;render()}
   if(t.name==='method'){let paid=t.form.elements.paid;paid.value=totals().total;paid.readOnly=t.value!=='Tunai';$('#change').innerHTML=line('Kembalian',rp(0))}});
  document.addEventListener('dp-range',e=>{if(page==='riwayat'){Object.assign(mg.rw,e.detail);mg.pg={};if(data)render();return}Object.assign(mg,e.detail);mg.pg={};if(data&&page==='laporan')render()});
  setInterval(checkExpiry,3600000);
  window.addEventListener('hashchange',()=>{
   const raw=location.hash.slice(1),[m,sb]=(raw||'kasir').split('/');
   if(raw==='keranjang'||!allowed(m)){syncCartPage();return}
   if(mobileUI()){
    const wasSub=isSubPage();
    let open=false;
    if(m==='pengaturan'&&sb){
     const ok=sb==='bisnis'||(data.me.owner&&sb==='akun')||(data.me.owner&&sb==='koneksi'&&dbUnlocked);
     if(ok){open=true;settingsTab=sb}else history.replaceState(null,'',location.pathname+location.search+'#pengaturan');
    }
    if(m===page&&open===settingsOpen){syncCartPage();return}
    navDir='l';navSlide=wasSub||open||(SUBMENUS.includes(m)&&!isTab(m));page=m;settingsOpen=open;
    if(!(open&&settingsTab==='koneksi'))dbUnlocked=false;
    subPushed=open||(SUBMENUS.includes(m)&&!isTab(m));
    renderSwap();return;
   }
   if(m===page){syncCartPage();return}
   page=m;renderSwap();
  });
  mq.addEventListener?.('change',syncCartPage);
  window.addEventListener('storage',e=>{
   if(e.key==='figiha.supabase'){db.logout();cartKey='';authError='';refresh();return}
   if(!db.config()&&e.key==='figiha.demo.v1'){if(!data||!dlg.open)refresh();else db.state().then(s=>{if(!s.me.owner&&(!s.me.menus.includes(page)||page==='pegawai')){close();refresh()}}).catch(()=>refresh())}
  });
  document.addEventListener('focusin',e=>{if(e.target.classList?.contains('qtyinput'))e.target.select()});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList?.contains('qtyinput')){e.preventDefault();e.target.blur()}});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='catalogsearch'||e.target.id==='mgsearch')){e.preventDefault();runSearch(e.target.id)}});
  document.addEventListener('keydown',e=>{if(dlg.open||document.body.classList.contains('side-modal')||page!=='kasir'||!data)return;if(e.key==='F2'){e.preventDefault();$('#catalogsearch').focus()}if(e.key==='F8'){e.preventDefault();payment()}});
  matchMedia('(max-width:999px)').addEventListener('change',()=>{if(data&&page==='pengaturan')render()});
  dlg.addEventListener('cancel',e=>{e.preventDefault();if(!busy)back()});
  dlg.addEventListener('close',()=>{if(dlg.open)return;if(stack.length)back();else{dlg.replaceChildren();editing=null}});
  if(db.session()){
   preload();
   const cached=loadNav();
   if(cached)renderNavigation(cached,page,brand,m=>Object.hasOwn(db.menus,m)&&(cached.owner||m!=='pegawai'&&cached.menus.includes(m)));
  }
  refresh();
})();
