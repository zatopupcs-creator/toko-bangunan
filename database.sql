-- Toko Bangunan | PostgreSQL / Supabase. Tanpa login. Aman dijalankan kembali.
-- Catatan: siapa pun yang punya Project URL dan publishable key bisa membaca dan mengubah data.
begin;
create schema if not exists toko;
revoke all on schema toko from public, anon, authenticated;
create table if not exists toko.records (
 kind text not null check(kind in ('products','suppliers','settings')), id uuid not null,
 data jsonb not null, rev int not null default 1, primary key(kind,id)
);
create unique index if not exists toko_sku on toko.records(lower(data->>'sku')) where kind='products';
create table if not exists toko.sales (
 id uuid primary key, number bigint generated always as identity unique,
 created_at timestamptz not null default now(), data jsonb not null
);
create table if not exists toko.receipt_logos (id text primary key, image text not null);
create table if not exists toko.movements (
 id uuid primary key default gen_random_uuid(), seq bigint generated always as identity,
 created_at timestamptz not null default now(), data jsonb not null
);
create table if not exists toko.notif (key text primary key);
alter table toko.records enable row level security;
alter table toko.sales enable row level security;
alter table toko.receipt_logos enable row level security;
alter table toko.movements enable row level security;
alter table toko.notif enable row level security;
insert into toko.records values ('settings','00000000-0000-0000-0000-000000000001','{"name":"Toko Bangunan","address":"","phone":"","footer":"Terima kasih atas kunjungan Anda.","width":"80"}',1) on conflict do nothing;
create or replace function toko.today() returns text language sql stable set search_path='' as $$
 select to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD')
$$;
create or replace function toko.batches(d jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when d ? 'batches' then d->'batches'
 when coalesce((d->>'stock')::int,0)>0 then jsonb_build_array(jsonb_build_object('id','awal','no',coalesce(d->>'batch',''),'expiry',coalesce(d->>'expiry',''),'qty',(d->>'stock')::int,'cost',(d->>'cost')::bigint,'supplier',coalesce(d->>'supplier','')))
 else '[]'::jsonb end
$$;
create or replace function toko.sellable(d jsonb) returns int language sql stable set search_path='' as $$
 select coalesce(sum((b->>'qty')::int),0)::int from jsonb_array_elements(toko.batches(d)) b
 where coalesce(b->>'expiry','')='' or b->>'expiry'>=toko.today()
$$;
create or replace function toko.log_move(p_actor text,p_product uuid,d jsonb,b jsonb,p_type text,p_qty int,p_reason text,p_ref text default '')
returns void language sql set search_path='' as $$
 insert into toko.movements(data) values(jsonb_build_object('type',p_type,'qty',p_qty,'reason',p_reason,'ref',p_ref,'productId',p_product,
 'name',d->>'name','sku',d->>'sku','unit',d->>'unit','batch',coalesce(b->>'no',''),'expiry',coalesce(b->>'expiry',''),
 'supplier',coalesce((select r.data->>'name' from toko.records r where r.kind='suppliers' and r.id::text=b->>'supplier'),''),'by',p_actor))
$$;
create or replace function public.toko_state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'settings',(select data||jsonb_build_object('id',id,'rev',rev) from toko.records where kind='settings'),
 'products',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'rev',rev) order by data->>'name') from toko.records where kind='products'),'[]'),
 'suppliers',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'rev',rev)) from toko.records where kind='suppliers'),'[]'),
 'receiptLogos',coalesce((select jsonb_object_agg(id,image) from toko.receipt_logos),'{}'),
 'movements',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'at',created_at) order by seq desc) from toko.movements),'[]'),
 'sales',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'number',number,'at',created_at) order by created_at desc) from toko.sales),'[]'))
$$;
create or replace function public.toko_save(p_kind text,p_id uuid,p_rev int,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare n text:=trim(p_data->>'name'); v_by text:=(select data->>'name' from toko.records where kind='settings');
begin
 if p_kind is null or p_kind not in ('products','suppliers','settings') then raise exception 'Data tidak dapat disimpan.'; end if;
 if n is null or n='' then raise exception 'Nama wajib diisi.'; end if;
 p_data:=p_data-'id'-'rev'||jsonb_build_object('name',n);
 if p_kind='settings' and p_id<>'00000000-0000-0000-0000-000000000001' then raise exception 'Pengaturan tidak valid.'; end if;
 if p_kind='products' then
  if not(p_data ?& array['price','cost','stock','minimum','unit','category','sku']) or least((p_data->>'price')::bigint,(p_data->>'cost')::bigint,(p_data->>'stock')::int,(p_data->>'minimum')::int)<0 then raise exception 'Data stok atau harga tidak valid.'; end if;
  if coalesce(p_data->>'supplier','')<>'' and not exists(select 1 from toko.records where kind='suppliers' and id=(p_data->>'supplier')::uuid) then raise exception 'Suplier tidak ditemukan.'; end if;
  if exists(select 1 from toko.records where kind='products' and id<>p_id and lower(data->>'sku')=lower(p_data->>'sku')) then raise exception 'Kode SKU sudah digunakan.'; end if;
  if p_rev=0 then
   p_data:=(p_data-'batches')||jsonb_build_object('batches',toko.batches(p_data-'batches'));
   perform toko.log_move(v_by,p_id,p_data,b,'masuk',(b->>'qty')::int,'Stok awal') from jsonb_array_elements(p_data->'batches') b;
  else
   select p_data||jsonb_build_object('stock',(r.data->>'stock')::int,'batches',toko.batches(r.data)) into p_data from toko.records r where r.kind='products' and r.id=p_id for update;
   if p_data is null then raise exception 'Data telah berubah. Muat ulang dan coba lagi.'; end if;
  end if;
  p_data:=p_data-'batch'-'expiry';
 end if;
 if p_rev=0 then insert into toko.records(kind,id,data) values(p_kind,p_id,p_data);
 else
  update toko.records set data=p_data,rev=rev+1 where kind=p_kind and id=p_id and rev=p_rev;
  if not found then raise exception 'Data telah berubah. Muat ulang dan coba lagi.'; end if;
 end if;
end $$;
create or replace function public.toko_remove(p_kind text,p_id uuid,p_rev int)
returns void language plpgsql security definer set search_path='' as $$
declare v_by text:=(select data->>'name' from toko.records where kind='settings'); r toko.records; b jsonb;
begin
 if p_kind<>'products' then raise exception 'Data tidak dapat dihapus.'; end if;
 select * into r from toko.records where kind='products' and id=p_id for update;
 if not found then raise exception 'Produk tidak ditemukan. Muat ulang lalu coba lagi.'; end if;
 if r.rev<>p_rev then raise exception 'Data telah berubah. Muat ulang lalu coba lagi.'; end if;
 for b in select value from jsonb_array_elements(toko.batches(r.data)) loop
  perform toko.log_move(v_by,r.id,r.data,b,'keluar',(b->>'qty')::int,'Produk dihapus');
 end loop;
 delete from toko.records where kind='products' and id=p_id;
end $$;
create or replace function public.toko_batch(p_id uuid,p_rev int,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_by text:=(select data->>'name' from toko.records where kind='settings'); r toko.records; list jsonb; b jsonb; i int;
 v_no text:=trim(coalesce(p_data->>'no','')); v_exp text:=coalesce(p_data->>'expiry',''); v_note text:=trim(coalesce(p_data->>'note',''));
 v_sup text:=coalesce(p_data->>'supplier',''); v_qty int; v_cost bigint; diff int;
begin
 select * into r from toko.records where kind='products' and id=p_id for update;
 if not found or r.rev is distinct from p_rev then raise exception 'Data telah berubah. Muat ulang lalu coba lagi.'; end if;
 list:=toko.batches(r.data);
 v_qty:=(p_data->>'qty')::int;
 if p_action is null or p_action not in ('in','adjust') or v_qty is null or v_qty<(case when p_action='in' then 1 else 0 end) then raise exception 'Jumlah tidak valid.'; end if;
 if p_action='in' then
  v_cost:=(p_data->>'cost')::bigint;
  if v_cost is null or v_cost<0 then raise exception 'Harga beli tidak valid.'; end if;
  if v_exp<>'' and v_exp<toko.today() then raise exception 'Barang sudah kedaluwarsa, tidak bisa dimasukkan.'; end if;
  select (ord-1)::int into i from jsonb_array_elements(list) with ordinality x(v,ord)
   where v->>'no'=v_no and v->>'expiry'=v_exp and v->>'supplier'=v_sup and (v->>'cost')::bigint=v_cost limit 1;
  if i is null then
   b:=jsonb_build_object('id',gen_random_uuid(),'no',v_no,'expiry',v_exp,'qty',v_qty,'cost',v_cost,'supplier',v_sup);
   list:=list||jsonb_build_array(b);
  else
   b:=jsonb_set(list->i,'{qty}',to_jsonb((list->i->>'qty')::int+v_qty));
   list:=jsonb_set(list,array[i::text],b);
  end if;
  r.data:=r.data||jsonb_build_object('cost',v_cost);
  perform toko.log_move(v_by,r.id,r.data,b,'masuk',v_qty,case when v_note='' then 'Barang masuk' else 'Barang masuk: '||v_note end);
 else
  select (ord-1)::int into i from jsonb_array_elements(list) with ordinality x(v,ord) where v->>'id'=p_data->>'batch';
  if i is null then raise exception 'Batch tidak ditemukan.'; end if;
  diff:=v_qty-(list->i->>'qty')::int;
  if diff<>0 and v_note='' then raise exception 'Isi alasan perubahan jumlah.'; end if;
  b:=(list->i)||jsonb_build_object('no',v_no,'expiry',v_exp,'qty',v_qty);
  list:=jsonb_set(list,array[i::text],b);
  if diff<>0 then perform toko.log_move(v_by,r.id,r.data,b,case when diff>0 then 'masuk' else 'keluar' end,abs(diff),'Koreksi: '||v_note); end if;
 end if;
 select coalesce(jsonb_agg(v order by coalesce(nullif(v->>'expiry',''),'9999'),ord),'[]') into list
  from jsonb_array_elements(list) with ordinality x(v,ord) where (v->>'qty')::int>0;
 update toko.records set rev=rev+1,data=(r.data-'batch'-'expiry')||jsonb_build_object('batches',list,
  'stock',(select coalesce(sum((v->>'qty')::int),0) from jsonb_array_elements(list) v)) where kind='products' and id=p_id;
end $$;
create or replace function public.toko_checkout(p_id uuid,p_items jsonb,p_discount bigint,p_paid bigint,p_method text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_by text:=(select data->>'name' from toko.records where kind='settings'); line record; r toko.records; old toko.sales; items jsonb:='[]'; subtotal bigint:=0; cost bigint:=0; total bigint; receipt jsonb; settings jsonb; logo_ref text; logo_image text; list jsonb; b jsonb; kept jsonb; need int; take int; line_cost bigint; moves jsonb:='[]'; m jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into old from toko.sales where id=p_id;
 if found then
  receipt:=old.data;
  if receipt->'business' ? 'logoRef' then
   select image into logo_image from toko.receipt_logos where id=(receipt#>>'{business,logoRef}');
   receipt:=jsonb_set(receipt,'{business,logo}',to_jsonb(coalesce(logo_image,'')));
  end if;
  return receipt||jsonb_build_object('id',old.id,'number',old.number,'at',old.created_at);
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or p_method is null or p_method not in ('Tunai','QRIS','Debit','Transfer') or p_discount is null or p_paid is null then raise exception 'Transaksi tidak lengkap.'; end if;
 for line in select x.id,sum(x.qty)::integer qty,min(x.qty) minqty from jsonb_to_recordset(p_items) as x(id uuid,qty integer) group by x.id order by x.id loop
  select * into r from toko.records where kind='products' and id=line.id for update;
  if not found or line.qty is null or line.minqty<1 or line.qty>toko.sellable(r.data) then raise exception 'Stok yang belum kedaluwarsa tidak mencukupi atau telah berubah.'; end if;
  need:=line.qty; line_cost:=0; kept:='[]';
  select coalesce(jsonb_agg(v order by coalesce(nullif(v->>'expiry',''),'9999'),ord),'[]') into list from jsonb_array_elements(toko.batches(r.data)) with ordinality x(v,ord);
  for b in select value from jsonb_array_elements(list) loop
   take:=0;
   if need>0 and (coalesce(b->>'expiry','')='' or b->>'expiry'>=toko.today()) then take:=least(need,(b->>'qty')::int); end if;
   if take>0 then
    need:=need-take; line_cost:=line_cost+coalesce((b->>'cost')::bigint,(r.data->>'cost')::bigint)*take;
    moves:=moves||jsonb_build_array(jsonb_build_object('pid',line.id,'p',r.data-'batches','b',b,'q',take));
   end if;
   if (b->>'qty')::int>take then kept:=kept||jsonb_build_array(jsonb_set(b,'{qty}',to_jsonb((b->>'qty')::int-take))); end if;
  end loop;
  subtotal:=subtotal+(r.data->>'price')::bigint*line.qty;
  cost:=cost+line_cost;
  items:=items||jsonb_build_array(jsonb_build_object('id',line.id,'qty',line.qty,'name',r.data->>'name','unit',r.data->>'unit','price',(r.data->>'price')::bigint,'cost',line_cost::numeric/line.qty));
  update toko.records set data=(data-'batch'-'expiry')||jsonb_build_object('batches',kept,'stock',(data->>'stock')::int-line.qty),rev=rev+1 where kind='products' and id=line.id;
 end loop;
 total:=subtotal-p_discount;
 if p_discount<0 or total<0 or p_paid<total or (p_method<>'Tunai' and p_paid<>total) then raise exception 'Jumlah pembayaran tidak sesuai. Periksa kembali total transaksi.'; end if;
 select data into settings from toko.records where kind='settings';
 logo_image:=settings->>'logo';
 if coalesce(logo_image,'')<>'' then
  logo_ref:=encode(sha256(convert_to(logo_image,'UTF8')),'hex');
  insert into toko.receipt_logos(id,image) values(logo_ref,logo_image) on conflict do nothing;
  settings:=(settings-'logo')||jsonb_build_object('logoRef',logo_ref);
 end if;
 receipt:=jsonb_build_object('cashier',v_by,'items',items,'subtotal',subtotal,'discount',p_discount,'total',total,'cost',cost,'paid',p_paid,'change',p_paid-total,'method',p_method,'business',settings);
 insert into toko.sales(id,data) values(p_id,receipt) returning * into old;
 for m in select value from jsonb_array_elements(moves) loop
  perform toko.log_move(v_by,(m->>'pid')::uuid,m->'p',m->'b','keluar',(m->>'q')::int,'Penjualan','TRX-'||lpad(old.number::text,greatest(5,length(old.number::text)),'0'));
 end loop;
 if logo_ref is not null then receipt:=jsonb_set(receipt,'{business,logo}',to_jsonb(logo_image)); end if;
 return receipt||jsonb_build_object('id',old.id,'number',old.number,'at',old.created_at);
end $$;
create or replace function public.toko_notif(p_add text[] default '{}',p_remove text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 insert into toko.notif(key) select k from unnest(p_add) k where k is not null and length(k)<200 on conflict do nothing;
 delete from toko.notif where key=any(p_remove);
 return coalesce((select jsonb_agg(key) from toko.notif),'[]');
end $$;
revoke all on function public.toko_state(),public.toko_save(text,uuid,int,jsonb),public.toko_remove(text,uuid,int),public.toko_batch(uuid,int,text,jsonb),public.toko_checkout(uuid,jsonb,bigint,bigint,text),public.toko_notif(text[],text[]) from public;
grant execute on function public.toko_state(),public.toko_save(text,uuid,int,jsonb),public.toko_remove(text,uuid,int),public.toko_batch(uuid,int,text,jsonb),public.toko_checkout(uuid,jsonb,bigint,bigint,text),public.toko_notif(text[],text[]) to anon,authenticated;
notify pgrst, 'reload schema';
commit;
