-- Toko Bangunan | DATA AWAL (jalankan SETELAH database.sql). Aman dijalankan berulang.
-- Isi: 2 suplier dan 8 produk contoh.
begin;

-- 1) Suplier
insert into toko.records(kind,id,data) values
 ('suppliers','10000000-0000-0000-0000-000000000001','{"name":"Sumber Jaya","phone":"","wa":"","address":"","contact":"","email":""}'),
 ('suppliers','10000000-0000-0000-0000-000000000002','{"name":"Karya Abadi","phone":"","wa":"","address":"","contact":"","email":""}')
on conflict do nothing;

-- 2) Produk
insert into toko.records(kind,id,data)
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
