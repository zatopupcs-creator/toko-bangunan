const ApotekManagement = (() => {
  const {h,rp,date,nomor,head,empty,table,row,btn,ib,photo,line,field,search,icon,formEnd} = ApotekUI;
  const {categories,menus} = ApotekData;
  const atDate=s=>new Date(new Date(s).getTime()+7*3600000).toISOString();
  const today=()=>atDate(Date.now()).slice(0,10);
  const mg={rep:'jual',mvtype:'',mvsupplier:'',rw:{preset:'semua',from:null,to:null},search:'',period:'hari',preset:'bulan',size:10,pg:{},...ApotekDates.presetRange('bulan')};
  const find=(array,id)=>array.find(x=>x.id===id);
  const matches=(...values)=>values.join(' ').toLowerCase().includes(mg.search.toLowerCase());
  const pic=p=>'<span class="thumb">'+photo(p)+'</span>';
  const item=p=>'<div class="tableproduct">'+pic(p)+'<div><b>'+h(p.name)+'</b><small>'+h(p.sku)+' · '+h(p.unit)+'</small></div></div>';
  const daysLeft=v=>{if(!v)return null;const a=ApotekDates.parse(v),b=ApotekDates.parse(today());return Math.round((Date.UTC(a.y,a.m,a.d)-Date.UTC(b.y,b.m,b.d))/864e5)};
  const shortDate=v=>{const {y,m,d}=ApotekDates.parse(v);return d+' '+ApotekDates.SHORT[m]+' '+y};
  const expiryState=days=>days<0?['expired','Kedaluwarsa']:days===0?['danger','Hari ini']:days<=7?['danger',days+' hari lagi']:days<=30?['warn',days+' hari lagi']:null;
  const expiryCell=p=>{
   if(!p.expiry)return '—';
   const state=expiryState(daysLeft(p.expiry));
   return '<div class="expcell"><span>'+shortDate(p.expiry)+'</span>'+(state?'<small class="expbadge '+state[0]+'">'+state[1]+'</small>':'')+'</div>';
  };
  // 'hampir' = tinggal 20% (minimal 2) di atas batas minimum
  const stockLevel=p=>{const n=p.sellable??p.stock,m=Number(p.minimum)||0;return n<=0?'habis':m&&n<=m?'minimum':m&&n<=m+Math.max(2,Math.ceil(m*.2))?'hampir':''};
  const lowStock=(d,skip)=>d.products.map(p=>({p,low:stockLevel(p)})).filter(x=>x.low).map(x=>({...x,key:x.p.id+'|low|'+x.low,urgent:x.low!=='hampir'})).filter(x=>!(skip&&skip.has(x.key)));
  const reminders=(d,skip)=>[...lowStock(d,skip),...expiring(d,skip).map(x=>({...x,urgent:x.days<=7}))].sort((a,b)=>b.urgent-a.urgent);
  const expiring=(d,skip)=>d.products.flatMap(p=>(p.batches||[]).filter(b=>b.expiry&&b.qty>0).map(b=>({p,b,days:daysLeft(b.expiry),key:p.id+'|'+b.id+'|'+b.expiry}))).filter(x=>x.days<=30&&!(skip&&skip.has(x.key))).sort((a,b)=>a.days-b.days);
  function expiryRows(items,st){
   return items.map(({p,b,days,key,low,urgent})=>{
    const state=low?[urgent?'danger':'warn',{habis:'Stok habis',minimum:'Stok minimum',hampir:'Hampir minimum'}[low]]:expiryState(days);
    const cell='<div class="expcell"><span>'+(low?'Sisa '+h(p.sellable??p.stock):shortDate(b.expiry))+'</span><small class="expbadge '+state[0]+'">'+state[1]+'</small></div>';
    const info='<div class="expinfo"><b>'+h(p.name)+'</b><small>'+(low?'Batas minimum '+h(p.minimum):(b.no?'Batch '+h(b.no)+' · ':'')+'Stok '+h(b.qty))+'</small></div>';
    if(st.selecting){
     const on=st.selected.has(key);
     return '<div class="expwrap"><div class="expitem selecting'+(on?' on':'')+'" role="checkbox" aria-checked="'+on+'" tabindex="0" data-a="expcheck" data-id="'+h(key)+'"><span class="expbox">'+(on?icon('check',14):'')+'</span>'+info+cell+'</div></div>';
    }
    return '<div class="expwrap"><div class="expbg" aria-hidden="true">'+icon('trash',18)+'<span>Hapus</span></div><div class="expitem" data-key="'+h(key)+'">'+info+cell+ib('expdel','Hapus pengingat '+p.name,'trash',key)+'</div></div>';
   }).join('');
  }
  function expiryInner(items,st){
   const restore=st.restorable?'<button type="button" class="btn" data-a="expreset">Pulihkan ('+st.restorable+')</button>':'';
   if(!items.length)return empty('Tidak ada pengingat','Stok yang menipis dan produk yang kedaluwarsa dalam 30 hari akan muncul di sini.')+(restore?'<div class="exptools center">'+restore+'</div>':'')+'<div class="actions"><button type="button" class="btn" data-a="close">Tutup</button></div>';
   const all=items.every(x=>st.selected.has(x.key));
   const tools=st.selecting
    ?'<div class="exptools"><span class="expcount">'+st.selected.size+' dipilih</span><div class="expbtns"><button type="button" class="btn" data-a="expall">'+(all?'Batal pilih semua':'Pilih semua')+'</button><button type="button" class="btn danger" data-a="expdelsel"'+(st.selected.size?'':' disabled')+'>Hapus</button><button type="button" class="btn" data-a="expselect">Batal</button></div></div>'
    :'<div class="exptools"><span class="expcount">'+items.length+' pengingat</span><div class="expbtns"><button type="button" class="btn" data-a="expselect">Pilih</button><button type="button" class="btn danger" data-a="expclear">Hapus semua</button>'+restore+'</div></div>';
   return tools+'<div class="explist">'+expiryRows(items,st)+'</div><div class="actions"><button type="button" class="btn" data-a="close">Tutup</button><button type="button" class="btn dark" data-a="expgo">Lihat stok</button></div>';
  }
  const expiryNotice=(items,st)=>'<div id="expbox">'+expiryInner(items,st)+'</div>';
  const sizes=[10,25,50,100];
  function pageList(cur,total){
   if(total<=5)return Array.from({length:total},(_,i)=>i+1);
   const set=new Set([1,total,cur-1,cur,cur+1]),out=[];
   [...set].filter(n=>n>=1&&n<=total).sort((a,b)=>a-b).forEach((n,i,a)=>{if(i&&n-a[i-1]>1)out.push('…');out.push(n)});
   return out;
  }
  function pager(key,cur,pages,total,from,count,noun){
   const arrow=(to,off,label,deg)=>'<button type="button" class="pgarrow" data-a="pgto" data-id="'+key+':'+to+'" aria-label="'+label+'"'+(off?' disabled':'')+'>'+icon('down',16).replace('<svg','<svg style="transform:rotate('+deg+'deg)"')+'</button>';
   const nums=pageList(cur,pages).map(n=>n==='…'?'<span class="pgdots" aria-hidden="true">…</span>':'<button type="button" class="pgnum'+(n===cur?' on':'')+'" data-a="pgto" data-id="'+key+':'+n+'" aria-label="Halaman '+n+'"'+(n===cur?' aria-current="page"':'')+'>'+n+'</button>').join('');
   const opts=sizes.map(n=>[String(n),String(n)]);
   const size='<div class="selectbox pgsel"><input type="hidden" name="pgsize" value="'+mg.size+'" data-options="'+h(JSON.stringify(opts))+'"><button type="button" class="control selbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="Baris per halaman"><span>'+mg.size+'</span>'+icon('down',16)+'</button></div>';
   return '<div class="pager"><span class="pgtext">Menampilkan '+(from+1)+'–'+(from+count)+' dari '+total+' '+noun+'</span><div class="pgctrl"><span class="pglabel">Baris per halaman</span>'+size+'<div class="pgnav'+(pages<=1?' single':'')+'">'+arrow(cur-1,cur<=1,'Halaman sebelumnya',90)+nums+arrow(cur+1,cur>=pages,'Halaman berikutnya',-90)+'</div></div></div>';
  }
  function paginate(key,noun,items){return {items,html:''}}
  function paged(key,noun,headers,rows){
   const p=paginate(key,noun,rows);
   return table(headers,p.items)+p.html;
  }
  function goPage(key,n){mg.pg[key]=Math.max(1,n)}
  function inRange(sales,r){
   if(!r.from||!r.to)return sales;
   const a=ApotekDates.ms(r.from,false),b=ApotekDates.ms(r.to,true);
   return sales.filter(x=>{const t=new Date(x.at).getTime();return t>=a&&t<=b});
  }
  function historyFilter(d){
   const first=d.sales.reduce((n,x)=>Math.min(n,new Date(x.at).getTime()),Infinity),since=Number.isFinite(first)?ApotekDates.wall(first).slice(0,10):'';
   return '<div class="panel reportfilters rwfilter"><div class="fieldbox"><span>Rentang waktu</span><button type="button" class="control selbtn rangebtn" data-dp="range" data-scope="riwayat" data-reset="semua" data-since="'+h(since)+'" aria-haspopup="dialog">'+icon('calendar',17)+'<span><span class="dlong">'+h(rangeText(mg.rw))+'</span><span class="dshort">'+h(rangeShort(mg.rw))+'</span></span>'+icon('down',16)+'</button></div></div>';
  }
  function management(page,d){
   if(page==='laporan')return reports(d);
   let title=menus[page];
   const add={stok:['product','Tambah produk'],suplier:['supplier','Tambah suplier'],pegawai:['employee','Tambah pegawai']}[page];
   const fab=add?btn(add[0],add[1],'plus','dark fab','','aria-label="'+h(add[1])+'"'):'';
   const toggle='<button type="button" class="searchtoggle'+(mg.searchOpen?' on':'')+'" data-a="searchtoggle" aria-label="Cari" aria-expanded="'+Boolean(mg.searchOpen)+'">'+icon('search',20)+'</button>';
   return head(title,fab+toggle)+(page==='riwayat'?historyFilter(d):'')+'<div class="panel"><div class="panelhead msearch'+(mg.searchOpen||mg.search?' open':'')+'">'+search('mgsearch',mg.search,'Cari '+({stok:'nama produk atau SKU',suplier:'nama suplier',pegawai:'nama, username, atau ID',riwayat:'nomor struk atau kasir'}[page])+'…')+'</div><div id="mgrows">'+managementRows(page,d)+'</div></div>';
  }
  function managementRows(page,d){
   let headers,rows,noun;
   if(page==='stok'){noun='produk';
   headers=['Produk','Kategori','Stok','Kedaluwarsa','Harga beli','Harga jual','Suplier',''];rows=d.products.filter(p=>matches(p.name,p.sku,p.category)).map(p=>{let s=find(d.suppliers,p.supplier);return row(item(p),h(p.category),'<button type="button" class="linkbtn stockbtn" data-a="batches" data-id="'+h(p.id)+'"><b class="'+(p.stock<=p.minimum?'lowtext':'')+'">'+h(p.stock)+'</b>'+(p.batches.length>1?' <small>'+p.batches.length+' batch</small>':'')+'</button>',expiryCell(p),'<span class="nw">'+rp(p.cost)+'</span>','<span class="nw">'+rp(p.price)+'</span>',s?btn('contact',s.name,'phone','',s.id):'—','<div class="rowactions">'+ib('stockin','Tambah stok '+p.name,'plus',p.id)+ib('product','Edit produk '+p.name,'edit',p.id)+ib('deleteproduct','Hapus '+p.name,'trash',p.id)+'</div>')});
   }else if(page==='suplier'){noun='suplier';
   headers=['Suplier','Kontak','Telepon','Produk dipasok',''];rows=d.suppliers.filter(s=>matches(s.name,s.contact)).map(s=>row('<button class="linkbtn" data-a="contact" data-id="'+h(s.id)+'">'+h(s.name)+'</button>',h(s.contact||'—'),h(s.phone||'—'),String(d.products.filter(p=>p.supplier===s.id).length),ib('supplier','Edit suplier','edit',s.id)));
   }else if(page==='pegawai'){noun='akun';
   headers=['Pegawai','Username','ID pegawai','Akses menu','Status',''];
   rows=d.staff.filter(s=>matches(s.name,s.username,s.employee_code)).map(s=>{
    const status=!s.active?'Nonaktif':s.provisioned?'Aktif':'Perlu aktivasi';
    return row('<b>'+h(s.name)+'</b>',h(s.username||'—'),h(s.employee_code||'—'),
     s.owner?'Pemilik':h(s.menus.map(m=>menus[m]).join(', ')||'Belum ada akses'),
     '<span class="status '+(status==='Aktif'?'':'demo')+'">'+status+'</span>',ib('employee','Edit akun '+s.name,'edit',s.id));
   });
   }else{noun='transaksi';
   headers=['No. struk','Waktu','Kasir','Item','Metode','Total',''];rows=inRange(d.sales,mg.rw).filter(s=>matches(nomor(s),s.cashier,s.items.map(i=>i.name).join(' '))).map(s=>row('<b>'+h(nomor(s))+'</b>',date(s.at,{dateStyle:'medium',timeStyle:'short'}),h(s.cashier),s.items.reduce((n,i)=>n+i.qty,0),h(s.method),rp(s.total),btn('receipt','Struk','receipt','',s.id)));
   }
   return rows.length?paged(page,noun,headers,rows):empty(mg.search||(page==='riwayat'&&mg.rw.from)?'Tidak ada hasil':'Belum ada data',page==='riwayat'?'Transaksi yang selesai akan muncul di sini.':'');
  }
  function productForm(p={},d){
   const f=(l,n,o={})=>field(l,n,p[n]??'',o),num=(l,n,v)=>field(l,n,p[n]??v,{type:'number',required:true,min:0,extra:'step="1" max="2147483647"'});
   return '<form id="productform"><div class="formgrid">'+f('Nama produk','name',{required:true,wide:true})+f('Kode SKU / barcode','sku',{required:true})+field('Kategori','category',p.category||categories[0],{items:categories})+f('Satuan penjualan','unit',{required:true,placeholder:'Sak, batang, kaleng…'})+f('Isi / ukuran','detail',{placeholder:'Mis. 40 kg'})+num('Harga beli per satuan (Rp)','cost',0)+num('Harga jual per satuan (Rp)','price',0)+(p.id?'':num('Jumlah stok awal','stock',0))+num('Batas stok minimum','minimum',5)+field('Suplier','supplier',p.supplier,{items:[['','Pilih suplier'],...d.suppliers.map(s=>[s.id,s.name])]})+(p.id?'<div class="wide">'+btn('batches','Kelola stok & batch','box','kelolastok',p.id)+'</div>':f('Nomor batch','batch')+f('Kedaluwarsa','expiry',{type:'date'}))+'<label class="field wide">Foto produk<input class="control" type="file" name="upload" accept="image/jpeg,image/png,image/webp"></label></div>'+formEnd(p.id?'Simpan perubahan':'Tambah produk')+'</form>';
  }
  function stockInForm(p,d){
   return '<form id="stockinform" data-pid="'+h(p.id)+'"><div class="formgrid">'+field('Jumlah masuk','qty','',{type:'number',required:true,min:1,extra:'step="1" max="1000000"'})+field('Harga beli per satuan (Rp)','cost',p.cost,{type:'number',required:true,min:0,extra:'step="1"'})+field('Nomor batch','no','')+field('Kedaluwarsa','expiry','',{type:'date'})+field('Suplier','supplier',p.supplier,{items:[['','Tanpa suplier'],...d.suppliers.map(s=>[s.id,s.name])],wide:true})+field('Catatan (opsional)','note','',{wide:true,placeholder:'Mis. nomor faktur'})+'</div>'+formEnd('Tambah stok')+'</form>';
  }
  function batchList(p,d){
   const rows=p.batches.map(b=>{const state=b.expiry&&expiryState(daysLeft(b.expiry));
    return '<div class="batchrow"><div><b>'+(b.expiry?'Exp '+shortDate(b.expiry):'Tanpa tanggal exp')+'</b> '+(state?'<small class="expbadge '+state[0]+'">'+state[1]+'</small>':'')+'<small>'+(b.no?'Batch '+h(b.no)+' · ':'')+h(find(d.suppliers,b.supplier)?.name||'Tanpa suplier')+' · beli '+rp(b.cost)+'</small></div><b class="batchqty">'+h(b.qty)+'</b>'+ib('batchedit','Edit stok','edit',p.id+'|'+b.id)+'</div>'}).join('');
   return (rows||empty('Stok kosong'))+'<div class="actions">'+btn('close','Tutup')+btn('stockin','Tambah stok','plus','dark',p.id)+'</div>';
  }
  function batchForm(p,b){
   return '<form id="batchform" data-pid="'+h(p.id)+'"><input type="hidden" name="batch" value="'+h(b.id)+'"><div class="formgrid">'+field('Jumlah di batch ini','qty',b.qty,{type:'number',required:true,min:0,extra:'step="1"'})+field('Nomor batch','no',b.no)+field('Kedaluwarsa','expiry',b.expiry,{type:'date'})+field('Alasan (wajib bila jumlah berubah)','note','',{wide:true,placeholder:'Kedaluwarsa, rusak, salah hitung…'})+'</div>'+formEnd('Simpan perubahan')+'</form>';
  }
  const moveRows=d=>{
   const list=inRange(d.movements||[],mg.preset==='semua'?{}:mg);
   return list.filter(m=>(!mg.mvtype||m.type===mg.mvtype)&&(!mg.mvsupplier||m.supplier===mg.mvsupplier)&&matches(m.name,m.sku,m.batch,m.ref));
  };
  const repTabs=()=>'<div class="chips">'+[['jual','Penjualan'],['stok','Keluar masuk produk']].map(([v,l])=>'<button type="button" class="chip '+(mg.rep===v?'on':'')+'" data-a="reptab" data-id="'+v+'" aria-pressed="'+(mg.rep===v)+'">'+l+'</button>').join('')+'</div>';
  const when=v=>date(v,{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const moveNote=m=>m.reason+(m.ref?' '+m.ref:'');
  function moveTotals(list){
   const t={masuk:0,keluar:0},sup=new Map();
   for(const m of list){t[m.type]+=m.qty;if(m.type==='masuk'){const k=m.supplier||'Tanpa suplier';sup.set(k,(sup.get(k)||0)+m.qty)}}
   return {t,sup};
  }
  function moveReport(d,rangeBtn){
   const list=moveRows(d),{t,sup}=moveTotals(list);
   const names=[...new Set([...d.suppliers.map(s=>s.name),...(d.movements||[]).map(m=>m.supplier)])].filter(Boolean);
   const filters='<div class="panel reportfilters mvfilters">'+rangeBtn+field('Jenis','mvtype',mg.mvtype,{items:[['','Masuk & keluar'],['masuk','Masuk'],['keluar','Keluar']]})+field('Suplier','mvsupplier',mg.mvsupplier,{items:[['','Semua suplier'],...names.map(n=>[n,n])]})+search('mgsearch',mg.search,'Cari produk, batch, atau struk…')+'</div>';
   if(!d.movements)return filters+'<div class="panel">'+empty('Database belum diperbarui','Jalankan database.sql terbaru di SQL Editor Supabase.')+'</div>';
   const stats='<div class="stats">'+[['Barang masuk',t.masuk],['Barang keluar',t.keluar],['Catatan',list.length]].map(([l,v])=>'<div class="stat"><span>'+l+'</span><b>'+v+'</b></div>').join('')+'</div>';
   const rows=list.map(m=>row(when(m.at),'<span class="mvtag '+m.type+'">'+(m.type==='masuk'?'Masuk':'Keluar')+'</span>','<b>'+h(m.name)+'</b>',(m.type==='masuk'?'+':'−')+m.qty,h(m.batch||'—'),m.expiry?shortDate(m.expiry):'—',h(m.supplier||'—'),h(moveNote(m)),h(m.by)));
   return filters+stats+(sup.size?'<div class="panel"><div class="panelhead"><h2>Masuk per suplier</h2></div>'+[...sup].map(([n,q])=>line(n,q)).join('')+'</div>':'')+'<div class="panel"><div class="panelhead"><h2>Riwayat keluar masuk</h2></div>'+(rows.length?table(['Waktu','Jenis','Produk','Jumlah','Batch','Kedaluwarsa','Suplier','Keterangan','Petugas'],rows).replace('class="tablewrap"','class="tablewrap nums"'):empty('Belum ada catatan pada periode ini','Barang masuk, penjualan, dan koreksi stok akan muncul di sini.'))+'</div>';
  }
  function supplierForm(s={}){
   return '<form id="supplierform"><div class="formgrid">'+[['Nama suplier','name'],['Nama kontak','contact'],['Nomor telepon','phone'],['WhatsApp','wa'],['Email','email'],['Alamat','address']].map(([l,n])=>field(l,n,s[n],{required:n==='name',type:n==='email'?'email':['phone','wa'].includes(n)?'tel':'text',wide:n==='address',textarea:n==='address'})).join('')+'</div>'+formEnd()+'</form>';
  }
  function employeeForm(s={active:true,menus:['kasir']},d){
   const used=new Set(d.staff.flatMap(p=>[p.employee_code,p.username]).filter(Boolean).map(x=>x.toLowerCase()));
   let n=1;while(used.has('pg-'+String(n).padStart(3,'0')))n++;
   const aliasOpts={required:true,extra:'maxlength="32" autocapitalize="none" spellcheck="false"'};
   const permissions=s.owner?'<p class="note wide">Pemilik memiliki akses ke seluruh menu.</p>':
    '<div class="wide"><b>Akses menu</b><div class="checks sectiongap">'+Object.entries(menus).filter(([m])=>m!=='pegawai').map(([m,l])=>'<label><input type="checkbox" name="menus" value="'+m+'" '+(s.menus.includes(m)?'checked':'')+'>'+h(l)+'</label>').join('')+
    '</div></div><label class="checkline wide"><input type="checkbox" name="active" '+(s.active?'checked':'')+'>Akun aktif</label>';
   return '<form id="employeeform"><div class="formgrid">'+field('Nama','name',s.name,{required:true,wide:true})+
    field('Username','username',s.username,aliasOpts)+field('ID pegawai','employee_code',s.employee_code||'PG-'+String(n).padStart(3,'0'),aliasOpts)+
    (!s.id?field('Kata sandi','password','',{type:'password',wide:true,required:true,extra:'autocomplete="new-password" minlength="8"',placeholder:'Minimal 8 karakter'}):'')+permissions+
    '</div>'+(s.id?(!s.username||!s.employee_code?'<p class="note">Simpan username dan ID pegawai, lalu buka kembali akun ini untuk mengaktifkan login.</p>':s.managed_password||!s.provisioned?'<div class="sectiongap">'+btn('password',s.provisioned?'Ganti kata sandi':'Aktifkan login','user','',s.id)+'</div>':'<p class="note">Akun ini menggunakan kata sandi yang sudah terdaftar di Supabase Authentication.</p>'):'')+
    formEnd(s.id?'Simpan perubahan':'Daftarkan akun')+'</form>';
  }
  function dial(v){let n=String(v||'').replace(/[^0-9+]/g,'');return /^\+?\d{6,16}$/.test(n)?n:''}
  function contact(s,products){
   let phone=dial(s.phone),wa=dial(s.wa||s.phone).replace(/^0/,'62').replace(/^\+/,'');
   return line('Kontak',s.contact||'—')+line('Telepon',s.phone||'—')+line('WhatsApp',s.wa||'—')+line('Email',s.email||'—')+line('Alamat',s.address||'—')+'<div class="tools sectiongap">'+(phone?'<a class="btn" href="tel:'+phone+'">'+icon('phone')+' Telepon</a>':'')+(wa?'<a class="btn" href="https://wa.me/'+wa+'" target="_blank" rel="noopener">'+icon('chat')+' WhatsApp</a>':'')+'</div>'+(!wa&&!phone?'<p class="note">Isi nomor telepon atau WhatsApp di detail suplier untuk menghubungi.</p>':'')+'<h3>Produk yang dipasok</h3>'+ (products.filter(p=>p.supplier===s.id).map(p=>line(p.name,p.stock+' '+p.unit.toLowerCase())).join('')||'<p class="note">Belum ada produk dari suplier ini.</p>');
  }
  function filtered(d){
   if(mg.preset==='semua'||!mg.from||!mg.to)return d.sales;
   const a=ApotekDates.ms(mg.from,false),b=ApotekDates.ms(mg.to,true);
   return d.sales.filter(s=>{const t=new Date(s.at).getTime();return t>=a&&t<=b});
  }
  const rangeText=(r=mg)=>r.preset==='semua'||!r.from?'Semua tanggal':ApotekDates.label(r.from)+' → '+ApotekDates.label(r.to);
  const rangeShort=(r=mg)=>{
   if(r.preset==='semua'||!r.from)return 'Semua tanggal';
   const D=ApotekDates,f=r.from,t=r.to||r.from,fd=f.slice(0,10),td=t.slice(0,10),ft=f.slice(11,16),tt=t.slice(11,16);
   const p=D.parse(fd),q=D.parse(td),dm=x=>x.d+' '+D.SHORT[x.m],full=(!ft||ft==='00:00')&&(!tt||tt==='23:59');
   if(full)return fd===td?dm(p)+' '+p.y:p.y===q.y?dm(p)+' – '+dm(q)+' '+q.y:dm(p)+' '+p.y+' – '+dm(q)+' '+q.y;
   return dm(p)+(p.y===q.y?'':' '+p.y)+', '+ft+' – '+dm(q)+' '+q.y+', '+tt;
  };
  function aggregate(sales){let a={total:0,cost:0,discount:0,qty:0,sub:0},products=new Map(),groups=new Map(),methods=new Map();
   for(const s of sales){a.total+=s.total;a.cost+=s.cost;a.discount+=s.discount;a.sub+=s.subtotal;methods.set(s.method,(methods.get(s.method)||0)+s.total);
   const key=atDate(s.at).slice(0,({jam:13,hari:10,bulan:7,tahun:4}[mg.period]));groups.set(key,(groups.get(key)||0)+s.total);
   for(const i of s.items){a.qty+=i.qty;
    const line=i.qty*i.price,share=s.subtotal?line/s.subtotal:0;
    const cost=Number.isFinite(i.cost)?i.cost*i.qty:(s.cost||0)*share;
    const final=line-(s.discount||0)*share;
    let p=products.get(i.id)||{name:i.name,qty:0,sub:0,cost:0,final:0};p.qty+=i.qty;p.sub+=line;p.cost+=cost;p.final+=final;products.set(i.id,p)}}
   return {a,products,groups,methods};
  }
  function reports(d){
   let sales=filtered(d),{a,products,groups,methods}=aggregate(sales);
   const period='hari';
   const first=d.sales.reduce((n,x)=>Math.min(n,new Date(x.at).getTime()),Infinity),since=Number.isFinite(first)?ApotekDates.wall(first).slice(0,10):'';
   const rangeBtn='<div class="fieldbox"><span>Rentang waktu</span><button type="button" class="control selbtn rangebtn" data-dp="range" data-since="'+h(since)+'" aria-haspopup="dialog">'+icon('calendar',17)+'<span><span class="dlong">'+h(rangeText())+'</span><span class="dshort">'+h(rangeShort())+'</span></span>'+icon('down',16)+'</button></div>';
   const max=Math.max(1,...groups.values());const oneDay=new Set([...groups.keys()].map(k=>k.slice(0,10))).size<2;let bars=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>'<div class="barrow"><span>'+h(period==='jam'?(oneDay?'':k.slice(8,10)+'/'+k.slice(5,7)+' ')+k.slice(11,13)+'.00':k)+'</span><div class="track"><i style="width:'+v/max*100+'%"></i></div><b>'+rp(v)+'</b></div>').join('');
   const stats=[['Penjualan bersih',rp(a.total)],['Laba kotor',rp(a.total-a.cost)],['Transaksi',sales.length],['Produk terjual',a.qty]];
   const top=head('Laporan',btn('export','Ekspor','download'))+'<div class="stack">'+repTabs();
   if(mg.rep==='stok')return top+moveReport(d,rangeBtn)+'</div>';
   return top+'<div class="panel reportfilters">'+rangeBtn+'</div><div class="stats">'+stats.map(([l,v])=>'<div class="stat"><span>'+l+'</span><b>'+v+'</b></div>').join('')+'</div><div class="panel"><h2>Penjualan per '+period+'</h2>'+(bars?'<div class="rangebars">'+bars+'</div>':empty('Belum ada penjualan pada periode ini'))+'</div><div class="split"><div class="panel"><div class="panelhead"><h2>Rincian penjualan</h2></div>'+line('Penjualan sebelum diskon',rp(a.sub))+line('Diskon',rp(a.discount))+line('Harga pokok penjualan',rp(a.cost))+line('Laba kotor',rp(a.total-a.cost))+line('Margin kotor',a.total?((a.total-a.cost)/a.total*100).toFixed(1)+'%':'—')+'</div><div class="panel"><div class="panelhead"><h2>Metode pembayaran</h2></div>'+([...methods].map(([m,v])=>line(m,rp(v))).join('')||'<span class="small">Belum ada pembayaran.</span>')+'</div></div><div class="panel"><div class="panelhead"><h2>Produk terlaris</h2></div>'+(products.size?paged('laporan','produk',['Produk','Jumlah terjual','Penjualan sebelum diskon','Harga awal','Harga akhir','Untung'],[...products.values()].sort((a,b)=>b.qty-a.qty).map(p=>row(h(p.name),p.qty,rp(p.sub),rp(Math.round(p.cost)),rp(Math.round(p.final)),'<b class="'+(p.final-p.cost<0?'lowtext':'')+'">'+rp(Math.round(p.final-p.cost))+'</b>'))).replace('class="tablewrap"','class="tablewrap nums"'):empty('Belum ada produk terjual'))+'</div></div>';
  }
  function download(blob,name){
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function exportChooser(){
   const opt=(a,ico,t,sub)=>'<button type="button" class="exportopt" data-a="'+a+'"><span class="exporticon">'+icon(ico,22)+'</span><span><b>'+t+'</b><small>'+sub+'</small></span></button>';
   return '<p class="note">Periode: <b>'+h(rangeText())+'</b></p><div class="exportopts">'+opt('export-pdf','receipt','PDF','Laporan siap cetak dengan ringkasan dan rincian transaksi')+opt('export-csv','download','CSV','Data mentah untuk dibuka di Excel atau Google Sheets')+'</div>';
  }
  const csv=(rows,name)=>{
   const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
   download(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'-'+today()+'.csv');
  };
  function movesCsv(d){
   csv([['Waktu','Jenis','Produk','SKU','Jumlah','Satuan','Batch','Kedaluwarsa','Suplier','Keterangan','Petugas'],...moveRows(d).map(m=>[when(m.at),m.type,m.name,m.sku,m.qty,m.unit,m.batch,m.expiry,m.supplier,moveNote(m),m.by])],'laporan-keluar-masuk');
  }
  function movesPdf(d){
   const list=moveRows(d),{t,sup}=moveTotals(list),W=[72,40,104,28,52,56,72,91];
   const cols=['Waktu','Jenis','Produk','Jml','Batch','Exp','Suplier','Keterangan'].map((n,i)=>({h:n,w:W[i],align:i===3?'right':'left'}));
   download(ApotekPdf.report({title:'Laporan Keluar Masuk Produk',brand:d.settings.name||'Toko',period:rangeText(),printed:ApotekDates.label(ApotekDates.nowWall()),
    stats:[['Barang masuk',String(t.masuk)],['Barang keluar',String(t.keluar)],['Catatan',String(list.length)]],
    sections:[['Masuk per suplier',[{h:'Suplier',w:309},{h:'Jumlah',w:206,align:'right'}],[...sup].map(([n,q])=>[n,String(q)])],
     ['Rincian',cols,list.map(m=>[date(m.at,{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}),m.type==='masuk'?'Masuk':'Keluar',m.name,String(m.qty),m.batch||'-',m.expiry?shortDate(m.expiry):'-',m.supplier||'-',moveNote(m)]),7.5]]}),'laporan-keluar-masuk-'+today()+'.pdf');
  }
  function exportCsv(d){
   if(mg.rep==='stok')return movesCsv(d);
   const cells=v=>'"'+String(v??'').replace(/^[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
   const rows=[['No. struk','Waktu','Kasir','Metode','Unit','Penjualan kotor','Diskon','Penjualan bersih','Harga pokok','Laba kotor'],...filtered(d).map(s=>[nomor(s),date(s.at,{dateStyle:'short',timeStyle:'medium'}),s.cashier,s.method,s.items.reduce((n,i)=>n+i.qty,0),s.subtotal,s.discount,s.total,s.cost,s.total-s.cost])];
   download(new Blob(['\uFEFF'+rows.map(r=>r.map(cells).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'laporan-penjualan-'+today()+'.csv');
  }
  function exportPdf(d){
   if(mg.rep==='stok')return movesPdf(d);
   const sales=filtered(d),{a,products,methods}=aggregate(sales);
   const model={brand:d.settings.name||'Toko',period:rangeText(),printed:ApotekDates.label(ApotekDates.nowWall()),
    stats:[['Penjualan bersih',rp(a.total)],['Laba kotor',rp(a.total-a.cost)],['Transaksi',String(sales.length)],['Produk terjual',String(a.qty)],['Penjualan sebelum diskon',rp(a.sub)],['Diskon',rp(a.discount)],['Harga pokok',rp(a.cost)],['Margin kotor',a.total?((a.total-a.cost)/a.total*100).toFixed(1)+'%':'-']],
    methods:[...methods].map(([m,v])=>[m,rp(v)]),
    top:[...products.values()].sort((x,y)=>y.qty-x.qty).slice(0,10).map(p=>[p.name,String(p.qty),rp(p.sub),rp(Math.round(p.cost)),rp(Math.round(p.final)),rp(Math.round(p.final-p.cost))]),
    rows:sales.map(s=>[nomor(s),date(s.at,{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),s.cashier,s.method,String(s.items.reduce((n,i)=>n+i.qty,0)),rp(s.total),rp(s.total-s.cost)])};
   download(ApotekPdf.report(model),'laporan-penjualan-'+today()+'.pdf');
  }
return { today, mg, goPage, expiring, reminders, stockLevel, expiryNotice, expiryInner, management, managementRows, productForm, stockInForm, batchList, batchForm, supplierForm, employeeForm, contact, reports, exportCsv, exportPdf, exportChooser };
})();
