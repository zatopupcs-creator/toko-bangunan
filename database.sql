-- Toko Bangunan | PostgreSQL / Supabase. Aman dijalankan kembali.
begin;
create schema if not exists figiha;
revoke all on schema figiha from public, anon, authenticated;
create table if not exists figiha.staff (
 id uuid primary key default gen_random_uuid(), email text unique not null check(email=lower(trim(email))),
 name text not null, owner boolean not null default false, active boolean not null default true,
 menus text[] not null default array['kasir'], rev int not null default 1
);
-- Identitas versi login. Data produk, transaksi dan profil lama tetap tersedia.
alter table figiha.staff add column if not exists username text;
alter table figiha.staff add column if not exists employee_code text;
alter table figiha.staff add column if not exists auth_user_id uuid references auth.users(id) on delete set null;
alter table figiha.staff add column if not exists managed_password boolean not null default false;
update figiha.staff set username=replace(id::text,'-','') where username is null;
update figiha.staff set employee_code='PG-'||substr(replace(id::text,'-',''),1,24) where employee_code is null;
update figiha.staff s set auth_user_id=u.id
 from auth.users u where s.auth_user_id is null and lower(u.email)=s.email and u.email_confirmed_at is not null
 and s.email not like '%@pegawai.apotek.invalid';
alter table figiha.staff alter column username set not null, alter column employee_code set not null;
create unique index if not exists figiha_auth_uid on figiha.staff(auth_user_id);
create table if not exists figiha.login_alias (
 alias text primary key, staff_id uuid not null references figiha.staff(id) on delete cascade
);
alter table figiha.login_alias enable row level security;
create or replace function figiha.sync_aliases() returns trigger language plpgsql set search_path='' as $$
begin
 if new.username !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$' or new.employee_code !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$' then
  raise exception 'Username dan ID harus 1–32 karakter berupa huruf, angka, titik, garis bawah, atau tanda hubung.';
 end if;
 delete from figiha.login_alias where staff_id=new.id;
 insert into figiha.login_alias(alias,staff_id)
 select distinct lower(value),new.id from unnest(array[new.username,new.employee_code]) value;
 return new;
exception when unique_violation then raise exception 'Username atau ID sudah dipakai akun lain.';
end $$;
drop trigger if exists figiha_sync_aliases on figiha.staff;
create trigger figiha_sync_aliases after insert or update of username,employee_code on figiha.staff for each row execute function figiha.sync_aliases();
update figiha.staff s set username=s.username where not exists(select 1 from figiha.login_alias a where a.staff_id=s.id);

-- Jalankan sekali dari SQL Editor untuk mengatur pemilik pertama atau username pemilik versi lama.
create or replace function figiha.setup_owner(p_email text,p_username text,p_code text,p_name text)
returns void language plpgsql set search_path='' as $$
declare uid uuid; existing figiha.staff;
begin
 perform pg_advisory_xact_lock(31810402);
 select id into uid from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
 if uid is null then raise exception 'Buat akun email terkonfirmasi di Authentication terlebih dahulu.'; end if;
 select * into existing from figiha.staff where auth_user_id=uid or email=lower(trim(p_email)) limit 1;
 if exists(select 1 from figiha.staff where owner) and existing.owner is distinct from true then
  raise exception 'Pemilik sudah ada. Gunakan email pemilik yang terdaftar.'; end if;
 if existing.id is null then
  insert into figiha.staff(email,name,owner,username,employee_code,auth_user_id)
  values(lower(trim(p_email)),trim(p_name),true,lower(trim(p_username)),trim(p_code),uid);
 else
  update figiha.staff set username=lower(trim(p_username)),employee_code=trim(p_code),auth_user_id=uid,
  name=trim(p_name),owner=true,active=true,rev=rev+1 where id=existing.id; end if;
end $$;
revoke all on function figiha.setup_owner(text,text,text,text) from public,anon,authenticated;
create table if not exists figiha.records (
 kind text not null check(kind in ('products','suppliers','settings')), id uuid not null,
 data jsonb not null, rev int not null default 1, primary key(kind,id)
);
create table if not exists figiha.sales (
 id uuid primary key, number bigint generated always as identity unique, created_at timestamptz not null default now(),
 cashier uuid not null references figiha.staff, data jsonb not null
);
create table if not exists figiha.receipt_logos (id text primary key, image text not null);
alter table figiha.receipt_logos enable row level security;
alter table figiha.staff enable row level security;
alter table figiha.records enable row level security;
alter table figiha.sales enable row level security;
insert into figiha.records values ('settings','00000000-0000-0000-0000-000000000001','{"name":"Toko Bangunan","address":"","phone":"","footer":"Terima kasih atas kunjungan Anda.","width":"80"}',1) on conflict do nothing;
create or replace function figiha.me() returns figiha.staff language plpgsql stable security definer set search_path='' as $$
declare s figiha.staff;
begin
 select f.* into s from figiha.staff f where f.auth_user_id=auth.uid() and f.active;
 if s.id is null then raise exception 'Akun belum terdaftar atau telah dinonaktifkan.'; end if;
 return s;
end $$;
-- Hanya fungsi server yang dapat mencari alamat Auth berdasarkan alias login.
create or replace function public.figiha_login_identity(p_identifier text)
returns text language sql stable security definer set search_path='' as $$
 select u.email::text from figiha.login_alias a join figiha.staff s on s.id=a.staff_id
 join auth.users u on u.id=s.auth_user_id where a.alias=lower(trim(p_identifier)) and s.active and u.email_confirmed_at is not null;
$$;
revoke all on function public.figiha_login_identity(text) from public,anon,authenticated;
grant execute on function public.figiha_login_identity(text) to service_role;

create or replace function public.figiha_branding() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',data->>'name','logo',data->>'logo') from figiha.records where kind='settings';
$$;
revoke all on function public.figiha_branding() from public;
grant execute on function public.figiha_branding() to anon,authenticated;

-- Periksa izin pemilik dengan sesi pengguna, termasuk ketika permintaan berasal dari Edge Function.
create or replace function public.figiha_password_target(p_staff_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor figiha.staff:=figiha.me(); target figiha.staff; mailbox text; uid uuid;
begin
 if not actor.owner then raise exception 'Hanya pemilik yang dapat mengatur akun.'; end if;
 select * into strict target from figiha.staff where id=p_staff_id;
 if target.auth_user_id is not null and not target.managed_password then
  raise exception 'Kata sandi akun lama ini dikelola melalui Supabase Authentication.'; end if;
 mailbox:='staff-'||target.id::text||'@pegawai.apotek.invalid';
 select u.id into uid from auth.users u where lower(u.email)=mailbox and u.raw_app_meta_data->>'figiha_staff_id'=target.id::text;
 if target.auth_user_id is not null and target.auth_user_id is distinct from uid then raise exception 'Identitas Auth tidak cocok.'; end if;
 return jsonb_build_object('email',mailbox,'uid',uid);
end $$;
create or replace function public.figiha_bind_staff(p_staff_id uuid,p_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor figiha.staff:=figiha.me();
begin
 if not actor.owner then raise exception 'Hanya pemilik yang dapat mengatur akun.'; end if;
 if not exists(select 1 from auth.users u where u.id=p_user_id and lower(u.email)='staff-'||p_staff_id::text||'@pegawai.apotek.invalid'
 and u.raw_app_meta_data->>'figiha_staff_id'=p_staff_id::text and u.email_confirmed_at is not null) then raise exception 'Identitas Auth tidak cocok.'; end if;
 update figiha.staff set auth_user_id=p_user_id,managed_password=true
 where id=p_staff_id and (auth_user_id is null or auth_user_id=p_user_id);
 if not found then raise exception 'Akun tidak dapat diaktifkan.'; end if;
end $$;
revoke all on function public.figiha_password_target(uuid),public.figiha_bind_staff(uuid,uuid) from public,anon;
grant execute on function public.figiha_password_target(uuid),public.figiha_bind_staff(uuid,uuid) to authenticated;
create or replace function figiha.strip_cost(d jsonb) returns jsonb language sql immutable set search_path='' as $f$
 select (d-'cost')||jsonb_build_object('items',coalesce((select jsonb_agg(i-'cost') from jsonb_array_elements(coalesce(d->'items','[]'::jsonb)) i),'[]'::jsonb))
$f$;
create or replace function public.figiha_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s figiha.staff:=figiha.me(); result jsonb; canstock bool:=s.owner or 'stok'=any(s.menus);
begin
 select jsonb_build_object(
 'me',(to_jsonb(s)-'email'-'auth_user_id')||jsonb_build_object('provisioned',s.auth_user_id is not null),
 'settings',(select data||jsonb_build_object('id',id,'rev',rev) from figiha.records where kind='settings'),
 'products',coalesce((select jsonb_agg((case when canstock then data else (data-'cost'-'batch'-'expiry'-'batches')||jsonb_build_object('sellable',figiha.sellable(data)) end)||jsonb_build_object('id',id,'rev',rev) order by data->>'name') from figiha.records where kind='products' and (canstock or s.menus&&array['kasir','suplier'])),'[]'),
 'suppliers',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'rev',rev)) from figiha.records where kind='suppliers' and (canstock or 'suplier'=any(s.menus))),'[]'),
 'staff',coalesce((select jsonb_agg((to_jsonb(f)-'email'-'auth_user_id')||jsonb_build_object('provisioned',f.auth_user_id is not null) order by f.name) from figiha.staff f where s.owner),'[]'),
 'receiptLogos',coalesce((select jsonb_object_agg(id,image) from figiha.receipt_logos where s.owner or s.menus&&array['riwayat','laporan']),'{}'),
 'movements',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'at',created_at) order by seq desc) from figiha.movements where s.owner or 'laporan'=any(s.menus)),'[]'),
 'sales',coalesce((select jsonb_agg((case when s.owner or 'laporan'=any(s.menus) then data else figiha.strip_cost(data) end)||jsonb_build_object('id',id,'number',number,'at',created_at) order by created_at desc) from figiha.sales where s.owner or s.menus&&array['riwayat','laporan']),'[]')
 ) into result;return result;
end $$;
create or replace function public.figiha_save(p_kind text,p_id uuid,p_rev int,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare s figiha.staff:=figiha.me(); n text:=trim(p_data->>'name'); allowed text[]:=array['kasir','stok','suplier','laporan','riwayat','pengaturan']; perms text[];
begin
 if n is null or n='' then raise exception 'Nama wajib diisi.'; end if;
 if p_kind='staff' then
  if not s.owner then raise exception 'Hanya pemilik yang dapat mengatur akun.'; end if;
  if coalesce(p_data->>'username','')='' or coalesce(p_data->>'employee_code','')='' then raise exception 'Isi username dan ID pegawai.'; end if;
  select coalesce(array_agg(v),'{}') into perms from jsonb_array_elements_text(p_data->'menus') as x(v);
  if not perms <@ allowed then raise exception 'Menu tidak valid.'; end if;
  if p_rev=0 then
   insert into figiha.staff(id,name,email,username,employee_code,menus,active)
   values(p_id,n,'staff-'||p_id::text||'@pegawai.apotek.invalid',lower(trim(p_data->>'username')),trim(p_data->>'employee_code'),perms,(p_data->>'active')::boolean)
   on conflict (id) do nothing;
   if not found and not exists(select 1 from figiha.staff f where f.id=p_id and not f.owner and f.name=n
    and f.username=lower(trim(p_data->>'username')) and f.employee_code=trim(p_data->>'employee_code')
    and f.active=(p_data->>'active')::boolean and f.menus=perms) then raise exception 'Profil sudah berubah. Muat ulang halaman.'; end if;
  else
   update figiha.staff set name=n,username=lower(trim(p_data->>'username')),employee_code=trim(p_data->>'employee_code'),
   menus=case when owner then menus else perms end,active=case when owner then true else (p_data->>'active')::boolean end,rev=rev+1
   where id=p_id and rev=p_rev;
   if not found then raise exception 'Data pegawai telah berubah. Muat ulang untuk melihat isian terbaru.'; end if;
  end if;
  return;
 end if;
 if not (case p_kind when 'products' then s.owner or 'stok'=any(s.menus) when 'suppliers' then s.owner or 'suplier'=any(s.menus) when 'settings' then s.owner or 'pengaturan'=any(s.menus) else false end) then raise exception 'Akses ditolak.'; end if;
 p_data:=p_data-'id'-'rev'||jsonb_build_object('name',n);
 if p_kind='products' then
  if not(p_data ?& array['price','cost','stock','minimum','unit','category','sku']) or least((p_data->>'price')::bigint,(p_data->>'cost')::bigint,(p_data->>'stock')::integer,(p_data->>'minimum')::integer)<0 then raise exception 'Data stok atau harga tidak valid.'; end if;
  if coalesce(p_data->>'supplier','')<>'' and not exists(select 1 from figiha.records where kind='suppliers' and id=(p_data->>'supplier')::uuid) then raise exception 'Suplier tidak ditemukan.'; end if;
 end if;
 if p_kind='settings' and p_id<>'00000000-0000-0000-0000-000000000001' then raise exception 'Pengaturan tidak valid.'; end if;
 if p_kind='products' then
  if p_rev=0 then
   p_data:=(p_data-'batches')||jsonb_build_object('batches',figiha.batches(p_data-'batches'));
   perform figiha.log_move(s.name,p_id,p_data,b,'masuk',(b->>'qty')::int,'Stok awal') from jsonb_array_elements(p_data->'batches') b;
  else
   select p_data||jsonb_build_object('stock',(r.data->>'stock')::int,'batches',figiha.batches(r.data)) into p_data from figiha.records r where r.kind='products' and r.id=p_id for update;
   if p_data is null then raise exception 'Data telah berubah. Muat ulang dan coba lagi.'; end if;
  end if;
  p_data:=p_data-'batch'-'expiry';
 end if;
 if p_rev=0 then insert into figiha.records(kind,id,data) values(p_kind,p_id,p_data);
 else update figiha.records set data=p_data,rev=rev+1 where kind=p_kind and id=p_id and rev=p_rev;
 if not found then raise exception 'Data telah berubah. Muat ulang dan coba lagi.'; end if;end if;
end $$;
create unique index if not exists figiha_sku on figiha.records(lower(data->>'sku')) where kind='products';
create or replace function public.figiha_checkout(p_id uuid,p_items jsonb,p_discount bigint,p_paid bigint,p_method text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s figiha.staff:=figiha.me(); line record; r figiha.records; old figiha.sales; items jsonb:='[]'; subtotal bigint:=0; cost bigint:=0; total bigint; receipt jsonb; settings jsonb; logo_ref text; logo_image text; list jsonb; b jsonb; kept jsonb; need int; take int; line_cost bigint; moves jsonb:='[]'; m jsonb;
begin
 if not(s.owner or 'kasir'=any(s.menus)) then raise exception 'Akses ditolak.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into old from figiha.sales where id=p_id;
 if found then
  if old.cashier<>s.id then raise exception 'Nomor transaksi sudah dipakai.'; end if;
  receipt:=figiha.strip_cost(old.data);
  if receipt->'business' ? 'logoRef' then
   select image into logo_image from figiha.receipt_logos where id=(receipt#>>'{business,logoRef}');
   receipt:=jsonb_set(receipt,'{business,logo}',to_jsonb(coalesce(logo_image,'')));
  end if;
  return receipt||jsonb_build_object('id',old.id,'number',old.number,'at',old.created_at);
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or p_method is null or p_method not in ('Tunai','QRIS','Debit','Transfer') or p_discount is null or p_paid is null then raise exception 'Transaksi tidak lengkap.'; end if;
 for line in select x.id,sum(x.qty)::integer qty,min(x.qty) minqty from jsonb_to_recordset(p_items) as x(id uuid,qty integer) group by x.id order by x.id loop
  select * into r from figiha.records where kind='products' and id=line.id for update;
  if not found or line.qty is null or line.minqty<1 or line.qty>figiha.sellable(r.data) then raise exception 'Stok yang belum kedaluwarsa tidak mencukupi atau telah berubah.'; end if;
  need:=line.qty; line_cost:=0; kept:='[]';
  select coalesce(jsonb_agg(v order by coalesce(nullif(v->>'expiry',''),'9999'),ord),'[]') into list from jsonb_array_elements(figiha.batches(r.data)) with ordinality x(v,ord);
  for b in select value from jsonb_array_elements(list) loop
   take:=0;
   if need>0 and (coalesce(b->>'expiry','')='' or b->>'expiry'>=figiha.today()) then take:=least(need,(b->>'qty')::int); end if;
   if take>0 then
    need:=need-take; line_cost:=line_cost+coalesce((b->>'cost')::bigint,(r.data->>'cost')::bigint)*take;
    moves:=moves||jsonb_build_array(jsonb_build_object('pid',line.id,'p',r.data-'batches','b',b,'q',take));
   end if;
   if (b->>'qty')::int>take then kept:=kept||jsonb_build_array(jsonb_set(b,'{qty}',to_jsonb((b->>'qty')::int-take))); end if;
  end loop;
  subtotal:=subtotal+(r.data->>'price')::bigint*line.qty;
  cost:=cost+line_cost;
  items:=items||jsonb_build_array(jsonb_build_object('id',line.id,'qty',line.qty,'name',r.data->>'name','unit',r.data->>'unit','price',(r.data->>'price')::bigint,'cost',line_cost::numeric/line.qty));
  update figiha.records set data=(data-'batch'-'expiry')||jsonb_build_object('batches',kept,'stock',(data->>'stock')::int-line.qty),rev=rev+1 where kind='products' and id=line.id;
 end loop;
 total:=subtotal-p_discount;
 if p_discount<0 or total<0 or p_paid<total or (p_method<>'Tunai' and p_paid<>total) then raise exception 'Jumlah pembayaran tidak sesuai. Periksa kembali total transaksi.'; end if;
 select data into settings from figiha.records where kind='settings';
 logo_image:=settings->>'logo';
 if coalesce(logo_image,'')<>'' then
  logo_ref:=encode(sha256(convert_to(logo_image,'UTF8')),'hex');
  insert into figiha.receipt_logos(id,image) values(logo_ref,logo_image) on conflict do nothing;
  settings:=(settings-'logo')||jsonb_build_object('logoRef',logo_ref);
 end if;
 receipt:=jsonb_build_object('cashier',s.name,'items',items,'subtotal',subtotal,'discount',p_discount,'total',total,'cost',cost,'paid',p_paid,'change',p_paid-total,'method',p_method,'business',settings);
 insert into figiha.sales(id,cashier,data) values(p_id,s.id,receipt) returning * into old;
 for m in select value from jsonb_array_elements(moves) loop
  perform figiha.log_move(s.name,(m->>'pid')::uuid,m->'p',m->'b','keluar',(m->>'q')::int,'Penjualan','TRX-'||lpad(old.number::text,greatest(5,length(old.number::text)),'0'));
 end loop;
 if logo_ref is not null then receipt:=jsonb_set(receipt,'{business,logo}',to_jsonb(logo_image)); end if;
 return figiha.strip_cost(receipt)||jsonb_build_object('id',old.id,'number',old.number,'at',old.created_at);
end $$;
revoke all on function public.figiha_state(),public.figiha_save(text,uuid,int,jsonb),public.figiha_checkout(uuid,jsonb,bigint,bigint,text) from public,anon;
grant execute on function public.figiha_state(),public.figiha_save(text,uuid,int,jsonb),public.figiha_checkout(uuid,jsonb,bigint,bigint,text) to authenticated;
-- ===== Batch stok, barang masuk, koreksi, hapus produk, riwayat keluar-masuk, pengingat =====
create table if not exists figiha.movements (
 id uuid primary key default gen_random_uuid(), seq bigint generated always as identity,
 created_at timestamptz not null default now(), data jsonb not null
);
create table if not exists figiha.notif (
 staff_id uuid not null references figiha.staff(id) on delete cascade, key text not null, primary key(staff_id,key)
);
alter table figiha.movements enable row level security;
alter table figiha.notif enable row level security;
create or replace function figiha.today() returns text language sql stable set search_path='' as $$
 select to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD')
$$;
create or replace function figiha.batches(d jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when d ? 'batches' then d->'batches'
 when coalesce((d->>'stock')::int,0)>0 then jsonb_build_array(jsonb_build_object('id','awal','no',coalesce(d->>'batch',''),'expiry',coalesce(d->>'expiry',''),'qty',(d->>'stock')::int,'cost',(d->>'cost')::bigint,'supplier',coalesce(d->>'supplier','')))
 else '[]'::jsonb end
$$;
create or replace function figiha.sellable(d jsonb) returns int language sql stable set search_path='' as $$
 select coalesce(sum((b->>'qty')::int),0)::int from jsonb_array_elements(figiha.batches(d)) b
 where coalesce(b->>'expiry','')='' or b->>'expiry'>=figiha.today()
$$;
create or replace function figiha.log_move(p_actor text,p_product uuid,d jsonb,b jsonb,p_type text,p_qty int,p_reason text,p_ref text default '')
returns void language sql set search_path='' as $$
 insert into figiha.movements(data) values(jsonb_build_object('type',p_type,'qty',p_qty,'reason',p_reason,'ref',p_ref,'productId',p_product,
 'name',d->>'name','sku',d->>'sku','unit',d->>'unit','batch',coalesce(b->>'no',''),'expiry',coalesce(b->>'expiry',''),
 'supplier',coalesce((select r.data->>'name' from figiha.records r where r.kind='suppliers' and r.id::text=b->>'supplier'),''),'by',p_actor))
$$;
create or replace function public.figiha_remove(p_kind text,p_id uuid,p_rev int)
returns void language plpgsql security definer set search_path='' as $$
declare s figiha.staff:=figiha.me(); r figiha.records; b jsonb;
begin
 if p_kind<>'products' then raise exception 'Data tidak dapat dihapus.'; end if;
 if not(s.owner or 'stok'=any(s.menus)) then raise exception 'Akses ditolak.'; end if;
 select * into r from figiha.records where kind='products' and id=p_id for update;
 if not found then raise exception 'Produk tidak ditemukan. Muat ulang lalu coba lagi.'; end if;
 if r.rev<>p_rev then raise exception 'Data telah berubah. Muat ulang lalu coba lagi.'; end if;
 for b in select value from jsonb_array_elements(figiha.batches(r.data)) loop
  perform figiha.log_move(s.name,r.id,r.data,b,'keluar',(b->>'qty')::int,'Produk dihapus');
 end loop;
 delete from figiha.records where kind='products' and id=p_id;
end $$;
create or replace function public.figiha_batch(p_id uuid,p_rev int,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare s figiha.staff:=figiha.me(); r figiha.records; list jsonb; b jsonb; i int;
 v_no text:=trim(coalesce(p_data->>'no','')); v_exp text:=coalesce(p_data->>'expiry',''); v_note text:=trim(coalesce(p_data->>'note',''));
 v_sup text:=coalesce(p_data->>'supplier',''); v_qty int; v_cost bigint; diff int;
begin
 if not(s.owner or 'stok'=any(s.menus)) then raise exception 'Akses ditolak.'; end if;
 select * into r from figiha.records where kind='products' and id=p_id for update;
 if not found or r.rev is distinct from p_rev then raise exception 'Data telah berubah. Muat ulang lalu coba lagi.'; end if;
 list:=figiha.batches(r.data);
 v_qty:=(p_data->>'qty')::int;
 if p_action is null or p_action not in ('in','adjust') or v_qty is null or v_qty<(case when p_action='in' then 1 else 0 end) then raise exception 'Jumlah tidak valid.'; end if;
 if p_action='in' then
  v_cost:=(p_data->>'cost')::bigint;
  if v_cost is null or v_cost<0 then raise exception 'Harga beli tidak valid.'; end if;
  if v_exp<>'' and v_exp<figiha.today() then raise exception 'Barang sudah kedaluwarsa, tidak bisa dimasukkan.'; end if;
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
  perform figiha.log_move(s.name,r.id,r.data,b,'masuk',v_qty,case when v_note='' then 'Barang masuk' else 'Barang masuk: '||v_note end);
 else
  select (ord-1)::int into i from jsonb_array_elements(list) with ordinality x(v,ord) where v->>'id'=p_data->>'batch';
  if i is null then raise exception 'Batch tidak ditemukan.'; end if;
  diff:=v_qty-(list->i->>'qty')::int;
  if diff<>0 and v_note='' then raise exception 'Isi alasan perubahan jumlah.'; end if;
  b:=(list->i)||jsonb_build_object('no',v_no,'expiry',v_exp,'qty',v_qty);
  list:=jsonb_set(list,array[i::text],b);
  if diff<>0 then perform figiha.log_move(s.name,r.id,r.data,b,case when diff>0 then 'masuk' else 'keluar' end,abs(diff),'Koreksi: '||v_note); end if;
 end if;
 select coalesce(jsonb_agg(v order by coalesce(nullif(v->>'expiry',''),'9999'),ord),'[]') into list
  from jsonb_array_elements(list) with ordinality x(v,ord) where (v->>'qty')::int>0;
 update figiha.records set rev=rev+1,data=(r.data-'batch'-'expiry')||jsonb_build_object('batches',list,
  'stock',(select coalesce(sum((v->>'qty')::int),0) from jsonb_array_elements(list) v)) where kind='products' and id=p_id;
end $$;
create or replace function public.figiha_notif(p_add text[] default '{}',p_remove text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare s figiha.staff:=figiha.me();
begin
 insert into figiha.notif(staff_id,key) select s.id,k from unnest(p_add) k where k is not null and length(k)<200 on conflict do nothing;
 delete from figiha.notif where staff_id=s.id and key=any(p_remove);
 return coalesce((select jsonb_agg(key) from figiha.notif where staff_id=s.id),'[]');
end $$;
revoke all on function public.figiha_remove(text,uuid,int),public.figiha_batch(uuid,int,text,jsonb),public.figiha_notif(text[],text[]) from public,anon;
grant execute on function public.figiha_remove(text,uuid,int),public.figiha_batch(uuid,int,text,jsonb),public.figiha_notif(text[],text[]) to authenticated;
notify pgrst, 'reload schema';
commit;
-- Berikutnya jalankan data-awal.sql (akun pemilik Toko Bangunan / admin123, suplier, dan produk awal).
