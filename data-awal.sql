-- Toko Bangunan | DATA AWAL (jalankan SETELAH database.sql). Aman dijalankan berulang.
-- Isi: akun pemilik (login Toko Bangunan / admin123), identitas toko, suplier, dan 8 produk awal.
-- Riwayat transaksi tidak diisi manual: setiap pembayaran di kasir otomatis tersimpan di tabel figiha.sales.
begin;

-- 1) Akun pemilik: username tokobangunan / ID TB-001 / kata sandi admin123 (di halaman masuk cukup ketik "Toko Bangunan").
do $$
declare sid uuid; uid uuid; mail text;
begin
 select id into sid from figiha.staff where owner order by name limit 1;
 if sid is null then sid:='20000000-0000-0000-0000-000000000001'; end if;
 mail:='staff-'||sid::text||'@pegawai.apotek.invalid';
 select id into uid from auth.users where lower(email)=mail;
 if uid is null then
  uid:=gen_random_uuid();
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
  values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',mail,crypt('admin123',gen_salt('bf')),now(),
   jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'figiha_staff_id',sid::text),'{}'::jsonb,now(),now(),'','','','');
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',mail,'email_verified',true),'email',now(),now(),now());
 else
  update auth.users set encrypted_password=crypt('admin123',gen_salt('bf')),email_confirmed_at=coalesce(email_confirmed_at,now()),
   raw_app_meta_data=raw_app_meta_data||jsonb_build_object('figiha_staff_id',sid::text),updated_at=now() where id=uid;
 end if;
 insert into figiha.staff(id,email,name,owner,active,menus,username,employee_code,auth_user_id,managed_password)
 values(sid,mail,'Toko Bangunan',true,true,array['kasir','stok','suplier','laporan','riwayat','pengaturan'],'tokobangunan','TB-001',uid,true)
 on conflict (id) do update set name='Toko Bangunan',owner=true,active=true,username='tokobangunan',employee_code='TB-001',
  auth_user_id=uid,managed_password=true,rev=figiha.staff.rev+1;
end $$;

-- 2) Identitas toko (nama lama "Toko Figiha" diganti; logo dan alamat yang sudah diisi tidak disentuh).
insert into figiha.records(kind,id,data) values ('settings','00000000-0000-0000-0000-000000000001',
 '{"name":"Toko Bangunan","address":"","phone":"","footer":"Terima kasih atas kunjungan Anda.","width":"80"}') on conflict do nothing;
update figiha.records set data=data||'{"name":"Toko Bangunan"}'::jsonb,rev=rev+1
 where kind='settings' and data->>'name' in ('Toko Figiha','Toko');

-- 3) Suplier
insert into figiha.records(kind,id,data) values
 ('suppliers','10000000-0000-0000-0000-000000000001','{"name":"Sumber Jaya","phone":"","wa":"","address":"","contact":"","email":""}'),
 ('suppliers','10000000-0000-0000-0000-000000000002','{"name":"Karya Abadi","phone":"","wa":"","address":"","contact":"","email":""}')
on conflict do nothing;

-- 4) Produk
insert into figiha.records(kind,id,data)
select 'products',v.id::uuid,jsonb_build_object('name',v.name,'category',v.category,'unit',v.unit,'detail',v.detail,
 'price',v.price,'cost',v.cost,'stock',v.stock,'image','','sku',v.sku,'minimum',10,
 'supplier',v.supplier,'batch','','expiry','')
from (values
 ('30000000-0000-0000-0000-000000000001','Semen Portland','Semen & Pasir','Sak','40 kg',65000,58000,120,'','TB-001','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','Pasir Pasang','Semen & Pasir','m³','Curah',350000,280000,15,'','TB-002','10000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000003','Besi Beton 10 mm','Besi & Baja','Batang','12 meter',85000,72000,200,'','TB-003','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000004','Cat Tembok Putih','Cat','Kaleng','5 kg',145000,118000,30,'','TB-004','10000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000005','Pipa PVC 3/4 inci','Pipa','Batang','4 meter',32000,24000,80,'','TB-005','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000006','Kabel NYM 2x1,5 mm','Listrik','Roll','50 meter',520000,450000,12,'','TB-006','10000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000007','Palu Kambing','Perkakas','Pcs','Gagang fiber',55000,40000,25,'','TB-007','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000008','Paku 5 cm','Besi & Baja','Kg','Paku kayu',22000,17000,8,'','TB-008','10000000-0000-0000-0000-000000000002')
) as v(id,name,category,unit,detail,price,cost,stock,img,sku,supplier)
on conflict do nothing;

commit;

-- Pemeriksaan (jalankan terpisah bila perlu):
-- select kind,count(*) from figiha.records group by kind;                 -- settings 1, suppliers 2, products 8
-- select name,username,employee_code,owner,active from figiha.staff;      -- akun pemilik
-- select data->>'name' nama,data->>'sku' sku,(data->>'stock')::int stok,(data->>'price')::int harga from figiha.records where kind='products' order by 1;
-- select number,created_at,data->>'cashier' kasir,(data->>'total')::bigint total from figiha.sales order by created_at desc;   -- riwayat transaksi
