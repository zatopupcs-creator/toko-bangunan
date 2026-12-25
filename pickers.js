// Menjalankan dropdown (suplier, kategori, dll) dan kalender
(() => {
  const D=ApotekDates,{icon}=ApotekIcons;
  const dp=document.getElementById('datepick');
  const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fire=el=>el.dispatchEvent(new Event('change',{bubbles:true}));

  /* ---------- Dropdown ---------- */
  let menu=null,owner=null;
  function closeMenu(){
   if(!menu)return;
   menu.remove();owner.classList.remove('open');owner.setAttribute('aria-expanded','false');menu=owner=null;
  }
  function openMenu(btn){
   const input=btn.parentElement.querySelector('input[data-options]');if(!input)return;
   owner=btn;btn.classList.add('open');btn.setAttribute('aria-expanded','true');
   menu=document.createElement('div');menu.className='selmenu';menu.setAttribute('role','listbox');
   for(const [value,text] of JSON.parse(input.dataset.options)){
    const sel=value===input.value,o=document.createElement('div');
    o.className='selopt'+(sel?' sel act':'');o.setAttribute('role','option');o.setAttribute('aria-selected',String(sel));o.tabIndex=0;
    o.innerHTML='<span>'+h(text)+'</span>'+(sel?icon('check',17):'');
    const pick=e=>{
     e.preventDefault();e.stopPropagation();
     input.value=value;btn.querySelector('span').textContent=text;closeMenu();btn.focus();fire(input);
    };
    o.addEventListener('click',pick);
    o.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')pick(e)});
    menu.append(o);
   }
   // di dalam dialog, menu harus ikut di dalam dialog supaya bisa dipencet
   (btn.closest('dialog')||document.body).append(menu);
   const r=btn.getBoundingClientRect(),below=innerHeight-r.bottom-14,above=r.top-14;
   const up=below<220&&above>below;
   menu.style.width=r.width<150?'150px':r.width+'px';
   menu.style.maxHeight=Math.min(320,up?above:below)+'px';
   menu.style.left='0px';menu.style.top='0px';
   const base=menu.getBoundingClientRect();
   const left=Math.max(8,Math.min(r.left,innerWidth-base.width-8));
   const top=up?r.top-6-base.height:r.bottom+6;
   menu.style.left=(left-base.left)+'px';menu.style.top=(top-base.top)+'px';
   menu.querySelector('.sel')?.scrollIntoView({block:'nearest'});
  }

  /* ---------- Kalender ---------- */
  let s=null;
  const ymd=v=>v?v.slice(0,10):'';
  function show(btn){
   const range=btn.dataset.dp==='range';
   const input=range?null:btn.parentElement.querySelector('input[type=hidden]');
   const today=D.nowWall().slice(0,10);
   let from=range?'':input.value,to='',t1='00:00',t2='23:59',preset='';
   const view=D.parse(from||today);
   s={btn,input,range,from,to,t1,t2,preset,y:view.y,m:view.m,today};
   dp.classList.toggle('single',!range);
   draw();dp.showModal();
  }
  function draw(){
   const {y,m,range,from,to,today}=s;
   const first=new Date(Date.UTC(y,m,1)).getUTCDay();
   let days='<span></span>'.repeat(first);
   for(let d=1;d<=D.monthDays(y,m);d++){
    const v=D.iso(y,m,d);
    const cls=v===from||v===to?' sel':range&&from&&to&&v>from&&v<to?' mid':'';
    days+='<button type="button" class="dp-day'+cls+(v===today?' today':'')+'" data-d="'+v+'" aria-label="'+D.longDate(v)+'">'+d+'</button>';
   }
   const arrow=(n,label,deg)=>'<button type="button" class="dp-arrow" data-move="'+n+'" aria-label="'+label+'"><span style="display:flex;transform:rotate('+deg+'deg)">'+icon('down',18)+'</span></button>';
   const presets=range?'<div class="dp-presets">'+D.PRESETS.map(([k,l])=>'<button type="button" class="dp-preset'+(s.preset===k?' on':'')+'" data-preset="'+k+'">'+l+'</button>').join('')+'</div>':'';
   const times=range?'<div class="dp-times"><label>Jam mulai<input type="time" class="control" name="t1" value="'+s.t1+'"></label><label>Jam selesai<input type="time" class="control" name="t2" value="'+s.t2+'"></label></div><div class="dp-summary">'+(s.preset==='semua'?'Semua tanggal':from?D.longDate(from)+' sampai '+D.longDate(to||from):'Pilih tanggal mulai')+'</div>':'';
   dp.innerHTML='<div class="dp">'+presets+'<div class="dp-main"><div class="dp-nav">'+arrow(-1,'Bulan sebelumnya',90)+'<h2>'+D.MONTHS[m]+' '+y+'</h2>'+arrow(1,'Bulan berikutnya',-90)+'</div><div class="dp-week">'+['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="dp-grid">'+days+'</div>'+times+
    '<div class="dp-actions"><button type="button" class="btn" data-cal="cancel">Batal</button><button type="button" class="btn dp-apply" data-cal="apply">Terapkan</button></div></div></div>';
   if(dp.open)dp.querySelector('.dp-preset.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function apply(){
   if(s.range){
    let detail=null;
    if(s.preset==='semua')detail={preset:'semua',from:null,to:null};
    else if(s.from){
     const end=s.to||s.from;
     let from=s.from+'T'+(s.t1||'00:00'),to=end+'T'+(s.t2||'23:59');
     if(from>to)[from,to]=[to,from];
     detail={preset:s.preset||'custom',from,to};
    }
    dp.close();
    if(detail)document.dispatchEvent(new CustomEvent('dp-range',{detail}));
   }else{
    const {input,btn,from}=s;dp.close();
    if(!from)return;
    input.value=from;
    const span=btn.querySelector('span');span.textContent=D.label(from);span.classList.remove('ph');
    fire(input);
   }
  }
  dp.addEventListener('click',e=>{
   if(e.target===dp){dp.close();return}
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.move){
    const t=new Date(Date.UTC(s.y,s.m+Number(b.dataset.move),1));s.y=t.getUTCFullYear();s.m=t.getUTCMonth();draw();
   }else if(b.dataset.d){
    const v=b.dataset.d;s.preset='';
    if(!s.range||!s.from||s.to){s.from=v;s.to=''}
    else if(v<s.from){s.to=s.from;s.from=v}
    else s.to=v;
    draw();
   }else if(b.dataset.preset){
    const k=b.dataset.preset,r=D.presetRange(k);
    s.preset=k;s.from=ymd(r.from);s.to=ymd(r.to);
    s.t1=r.from?r.from.slice(11,16):'00:00';s.t2=r.to?r.to.slice(11,16):'23:59';
    if(s.from){const v=D.parse(s.from);s.y=v.y;s.m=v.m}
    draw();
   }else if(b.dataset.cal==='apply')apply();
   else if(b.dataset.cal==='cancel')dp.close();
  });
  dp.addEventListener('input',e=>{if(e.target.name==='t1'||e.target.name==='t2'){s[e.target.name]=e.target.value;s.preset=''}});

  /* ---------- Event umum ---------- */
  document.addEventListener('click',e=>{
   const btn=e.target.closest('.selbtn');
   if(btn){
    e.preventDefault();
    if(btn.dataset.dp){closeMenu();show(btn);return}
    const same=owner===btn;closeMenu();if(!same)openMenu(btn);
   }else if(menu&&!menu.contains(e.target))closeMenu();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu){e.preventDefault();closeMenu()}},true);
  document.addEventListener('scroll',e=>{if(menu&&!menu.contains(e.target))closeMenu()},true);
  addEventListener('resize',closeMenu);
  addEventListener('popstate',closeMenu);
  addEventListener('hashchange',()=>{closeMenu();if(dp.open)dp.close()});
})();
