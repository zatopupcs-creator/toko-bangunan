const ApotekData = (() => {
  const menus={kasir:'Kasir',suplier:'Suplier',stok:'Stok',laporan:'Laporan',riwayat:'Riwayat',pengaturan:'Pengaturan'};
  const categories=['Semen & Pasir','Besi & Baja','Cat','Pipa','Listrik','Perkakas'];
  const localKey='figiha.demo.v1';
  const settingsId='00000000-0000-0000-0000-000000000001';
  const defaultName='Toko Bangunan';
  const uuid=()=>crypto.randomUUID();
  const today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  // Produk lama (tanpa daftar batch) dianggap punya satu batch berisi seluruh stoknya.
  const batchesOf=p=>p.batches?p.batches.map(b=>({...b})):p.stock>0?[{id:'awal',no:p.batch||'',expiry:p.expiry||'',qty:p.stock,cost:p.cost,supplier:p.supplier||''}]:[];
  const fefo=(a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999');
  const sellableOf=list=>list.reduce((n,b)=>n+(!b.expiry||b.expiry>=today()?b.qty:0),0);
  function normalize(p){
   if(!p.batches&&p.sellable!==undefined)return p;
   const list=batchesOf(p).filter(b=>b.qty>0).sort(fefo);
   return {...p,batches:list,expiry:list.find(b=>b.expiry)?.expiry||'',sellable:sellableOf(list)};
  }
  function logMove(db,actor,p,b,type,qty,reason,ref=''){
   (db.movements??=[]).unshift({id:uuid(),at:new Date().toISOString(),type,qty,reason,ref,productId:p.id,name:p.name,sku:p.sku,unit:p.unit,batch:b.no||'',expiry:b.expiry||'',supplier:db.suppliers.find(s=>s.id===b.supplier)?.name||'',by:actor.name});
  }
  function seed(){
   const suppliers=[
   {id:'10000000-0000-0000-0000-000000000001',name:'Sumber Jaya',phone:'',wa:'',address:'',contact:'',email:'',rev:1},
   {id:'10000000-0000-0000-0000-000000000002',name:'Karya Abadi',phone:'',wa:'',address:'',contact:'',email:'',rev:1}];
   const rows=[
   ['Semen Portland','Semen & Pasir','Sak','40 kg',65000,58000,120,''],
   ['Pasir Pasang','Semen & Pasir','m³','Curah',350000,280000,15,''],
   ['Besi Beton 10 mm','Besi & Baja','Batang','12 meter',85000,72000,200,''],
   ['Cat Tembok Putih','Cat','Kaleng','5 kg',145000,118000,30,''],
   ['Pipa PVC 3/4 inci','Pipa','Batang','4 meter',32000,24000,80,''],
   ['Kabel NYM 2x1,5 mm','Listrik','Roll','50 meter',520000,450000,12,''],
   ['Palu Kambing','Perkakas','Pcs','Gagang fiber',55000,40000,25,''],
   ['Paku 5 cm','Besi & Baja','Kg','Paku kayu',22000,17000,8,'']];
   const owner={id:'20000000-0000-0000-0000-000000000001',name:defaultName,email:'',username:'tokobangunan',employee_code:'TB-001',owner:true,active:true,menus:Object.keys(menus),rev:1};
   return {settings:{id:settingsId,name:defaultName,address:'',phone:'',footer:'Terima kasih atas kunjungan Anda.',width:'80',rev:1},suppliers,staff:[owner],me:owner,sales:[],products:rows.map(([name,category,unit,detail,price,cost,stock,img],i)=>({id:'30000000-0000-0000-0000-'+String(i+1).padStart(12,'0'),name,category,unit,detail,price,cost,stock,image:'',sku:'AF-'+String(i+1).padStart(3,'0'),minimum:10,supplier:suppliers[i%2].id,batch:'',expiry:'',rev:1}))};
  }
  // Tanpa login: aplikasi selalu dipakai sebagai pemilik, data disimpan di browser.
  const localMe=d=>d.staff.find(s=>s.owner);
  // Database online (Supabase) dipakai bila supabase-config.js sudah diisi.
  // Koneksi yang ditempel di Pengaturan → Database disimpan di perangkat ini, bukan di GitHub.
  const cfgKey='toko.supabase';
  const cfg=()=>{try{const c=JSON.parse(localStorage.getItem(cfgKey)||'null');if(c)return c}catch{}return globalThis.TOKO_SUPABASE||null};
  function parseConfig(url,key){
   let base;try{base=new URL(url.trim())}catch{throw Error('Project URL tidak valid.')}
   if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Gunakan Project URL HTTPS tanpa path tambahan.');
   key=key.trim();if(!key.startsWith('sb_publishable_')){
    let role='';try{role=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role}catch{}
    if(role!=='anon')throw Error('Gunakan publishable key atau anon key dari proyek Anda.');
   }
   return {url:base.origin,key};
  }
  async function testConfig(c){
   const d=await rpc('state',{},c);
   if(!d?.settings?.name)throw Error('Identitas toko belum ada. Jalankan database.sql di SQL Editor.');
  }
  async function connect(c){await testConfig(c);localStorage.setItem(cfgKey,JSON.stringify(c))}
  function disconnect(){localStorage.removeItem(cfgKey)}
  async function rpc(name,body={},c=cfg()){
   let res;
   try{res=await fetch(c.url.replace(/\/+$/,'')+'/rest/v1/rpc/toko_'+name,{method:'POST',headers:{'Content-Type':'application/json',apikey:c.key},body:JSON.stringify(body)})}
   catch{throw Error('Gagal menjangkau database. Periksa internet lalu coba lagi.')}
   const data=await res.json().catch(()=>null);
   if(!res.ok)throw Error(data?.message||'Permintaan ke database gagal ('+res.status+').');
   return data;
  }
  async function notif(add=[],remove=[]){return cfg()?rpc('notif',{p_add:add,p_remove:remove}):null}
  function readLocal(){
   const saved=localStorage.getItem(localKey);if(saved)return JSON.parse(saved);
   const initial=seed();localStorage.setItem(localKey,JSON.stringify(initial));return initial;
  }
  async function changeLocal(fn){const act=()=>{const db=readLocal(),result=fn(db);localStorage.setItem(localKey,JSON.stringify(db));return result};return navigator.locks?navigator.locks.request(localKey,act):act()}
  function restoreLogo(s,logos){
   if(!s.business?.logoRef)return s;
   return {...s,business:{...s.business,logo:logos?.[s.business.logoRef]||''}};
  }
  function snapshotBusiness(d){
   const b={...d.settings};if(!b.logo)return b;
   d.receiptLogos??={};
   const existing=Object.keys(d.receiptLogos).find(id=>d.receiptLogos[id]===b.logo);
   b.logoRef=existing||uuid();d.receiptLogos[b.logoRef]=b.logo;delete b.logo;
   return b;
  }
  async function state(){
   if(cfg()){
    const d=await rpc('state'),me={id:'20000000-0000-0000-0000-000000000001',name:d.settings.name,owner:true,active:true,menus:Object.keys(menus),rev:1};
    return {me,settings:d.settings,products:d.products.map(normalize),movements:d.movements,sales:d.sales.map(x=>restoreLogo(x,d.receiptLogos)),suppliers:d.suppliers};
   }
   const d=readLocal(),{credential,email,...me}=localMe(d);
   return {me,settings:d.settings,products:d.products.map(normalize),movements:d.movements||[],sales:d.sales.map(s=>restoreLogo(s,d.receiptLogos)),suppliers:d.suppliers};
  }
  async function save(kind,id,rev,data){
   if(cfg())return rpc('save',{p_kind:kind,p_id:id,p_rev:rev,p_data:data});
   return changeLocal(db=>{
   if(!['products','suppliers','settings'].includes(kind))throw Error('Data tidak dapat disimpan.');
   const actor=localMe(db);
   const rows=kind==='settings'?[db.settings]:db[kind],idx=rows.findIndex(x=>x.id===id),old=rows[idx];
   if((old?.rev||0)!==rev)throw Error('Data telah berubah. Muat ulang lalu coba lagi.');
   if(kind==='products'&&rows.some(x=>x.id!==id&&x.sku.toLowerCase()===data.sku.toLowerCase()))throw Error('Kode SKU sudah digunakan.');
   const record={...old,...data,id,rev:rev+1};
   if(kind==='products'){
    if(old){record.batches=batchesOf(old);record.stock=old.stock}
    else{record.batches=record.stock>0?[{id:uuid(),no:data.batch||'',expiry:data.expiry||'',qty:record.stock,cost:record.cost,supplier:record.supplier||''}]:[];record.batches.forEach(b=>logMove(db,actor,record,b,'masuk',b.qty,'Stok awal'))}
    delete record.batch;delete record.expiry;
   }
   if(kind==='settings')db.settings=record;else if(idx<0)rows.push(record);else rows[idx]=record;
   });
  }
  async function remove(kind,id,rev){
   if(cfg())return rpc('remove',{p_kind:kind,p_id:id,p_rev:rev});
   return changeLocal(db=>{
    if(kind!=='products')throw Error('Data tidak dapat dihapus.');
    const idx=db.products.findIndex(x=>x.id===id);
    if(idx<0)throw Error('Produk tidak ditemukan. Muat ulang lalu coba lagi.');
    if((db.products[idx].rev||0)!==rev)throw Error('Data telah berubah. Muat ulang lalu coba lagi.');
    const gone=db.products[idx];batchesOf(gone).forEach(b=>logMove(db,localMe(db),gone,b,'keluar',b.qty,'Produk dihapus'));
    db.products.splice(idx,1);
   });
  }
  // action 'in' = barang masuk, 'adjust' = koreksi satu batch
  async function stock(id,rev,action,data){
   if(cfg())return rpc('batch',{p_id:id,p_rev:rev,p_action:action,p_data:data});
   return changeLocal(db=>{
    const actor=localMe(db);
    const p=db.products.find(x=>x.id===id);if(!p||p.rev!==rev)throw Error('Data telah berubah. Muat ulang lalu coba lagi.');
    const list=batchesOf(p),no=String(data.no||'').trim(),expiry=data.expiry||'',qty=Number(data.qty),note=String(data.note||'').trim();
    if(!Number.isInteger(qty)||qty<(action==='in'?1:0))throw Error('Jumlah tidak valid.');
    if(action==='in'){
     const cost=Number(data.cost),supplier=data.supplier||'';
     if(!Number.isInteger(cost)||cost<0)throw Error('Harga beli tidak valid.');
     if(expiry&&expiry<today())throw Error('Barang sudah kedaluwarsa, tidak bisa dimasukkan.');
     let b=list.find(x=>x.no===no&&x.expiry===expiry&&x.supplier===supplier&&x.cost===cost);
     if(b)b.qty+=qty;else list.push(b={id:uuid(),no,expiry,qty,cost,supplier});
     p.cost=cost;logMove(db,actor,p,b,'masuk',qty,note?'Barang masuk: '+note:'Barang masuk');
    }else{
     const b=list.find(x=>x.id===data.batch);if(!b)throw Error('Batch tidak ditemukan.');
     const diff=qty-b.qty;if(diff&&!note)throw Error('Isi alasan perubahan jumlah.');
     Object.assign(b,{no,expiry,qty});
     if(diff)logMove(db,actor,p,b,diff>0?'masuk':'keluar',Math.abs(diff),'Koreksi: '+note);
    }
    p.batches=list.filter(b=>b.qty>0);p.stock=p.batches.reduce((n,b)=>n+b.qty,0);delete p.batch;delete p.expiry;p.rev++;
   });
  }
  async function checkout(id,cart,discount,paid,method){
   if(cfg())return rpc('checkout',{p_id:id,p_items:cart,p_discount:discount,p_paid:paid,p_method:method});
   return changeLocal(db=>{
   const cashier=localMe(db);
   const saved=db.sales.find(x=>x.id===id);if(saved)return restoreLogo(saved,db.receiptLogos);
   let subtotal=0,cost=0;const moves=[];const items=cart.map(({id,qty})=>{
   const p=db.products.find(x=>x.id===id);if(!p||!Number.isInteger(qty)||qty<1||sellableOf(batchesOf(p))<qty)throw Error('Stok '+(p?.name||'produk')+' yang belum kedaluwarsa tidak mencukupi.');
   const list=batchesOf(p).sort(fefo);let need=qty,lineCost=0;
   for(const b of list){if(!need)break;if(b.expiry&&b.expiry<today())continue;const take=Math.min(need,b.qty);b.qty-=take;need-=take;lineCost+=(b.cost??p.cost)*take;moves.push([p,{...b},take])}
   p.batches=list.filter(b=>b.qty>0);p.stock-=qty;delete p.batch;delete p.expiry;
   subtotal+=p.price*qty;cost+=lineCost;p.rev++;return {id,qty,name:p.name,unit:p.unit,price:p.price,cost:lineCost/qty};
   });
   const total=subtotal-discount;if(!items.length||discount<0||total<0||paid<total)throw Error('Periksa kembali total pembayaran.');
   const sale={id,number:db.sales.length+1,at:new Date().toISOString(),cashier:cashier.name,business:snapshotBusiness(db),items,subtotal,cost,discount,total,paid,change:paid-total,method};db.sales.unshift(sale);moves.forEach(([p,b,q])=>logMove(db,cashier,p,b,'keluar',q,'Penjualan','TRX-'+String(sale.number).padStart(5,'0')));return restoreLogo(sale,db.receiptLogos);
   });
  }
return { menus, categories, uuid, config:cfg, parseConfig, testConfig, connect, disconnect, notif, state, save, remove, stock, checkout };
})();
