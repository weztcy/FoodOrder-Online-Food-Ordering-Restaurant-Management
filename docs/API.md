# REST API

Base `/api`. Request dan response JSON. Cookie `foodorder_session` digunakan untuk autentikasi. Tidak ada bearer token di localStorage. Browser harus memakai origin `PUBLIC_URL`. Error konsisten:

```json
{"error":{"code":"VALIDATION_ERROR","message":"Penjelasan yang aman untuk pengguna."}}
```

`401` belum login, `403` role salah, `404` data tidak ada/bukan lingkup pemilik, `409` konflik data/key/quote/transisi pembayaran final, `400` validasi. Data list berbentuk `{items,total}` kecuali daftar konfigurasi kecil berupa array.

| Area | Endpoint |
|---|---|
| Auth | POST `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh` |
| Pemulihan | POST `/auth/forgot-password` `{email}`, `/auth/reset-password` `{token,password}` |
| Verifikasi demo | POST `/auth/verification`, `/auth/verify` `{token}` |
| Profil | GET/PATCH `/me` |
| Alamat | GET/POST `/addresses`, PATCH/DELETE `/addresses/{id}` |
| Discovery | GET `/categories`, `/restaurants?q=&category=&rating=&price=&sort=&latitude=&longitude=&page=&size=` |
| Menu | GET `/restaurants/{id}`, `/restaurants/{id}/menu?page=&size=`, `/restaurants/{id}/reviews` |
| Promosi publik | GET `/promotions` |
| Keranjang | GET `/cart`, POST `/cart/items`, PATCH/DELETE `/cart/items/{id}`, DELETE `/cart/items/all` |
| Checkout | POST `/checkout/preview` `{address_id,promo_code}` |
| Order | POST `/orders` dengan `Idempotency-Key`; GET `/orders?page=&size=`, `/orders/{id}` |
| Tindakan pelanggan | POST `/orders/{id}/cancel` `{reason}`, `/reorder`, `/review` `{rating,comment}` |
| Payment | POST `/payments` `{order_id}` dengan `Idempotency-Key` (mengembalikan sesi payment unik order) |
| Simulator | POST `/payments/{id}/simulate` `{status:"PAID"|"FAILED"|"EXPIRED",event_id?:string}`; pelanggan pemilik dan sandbox saja |
| Webhook | POST `/payments/webhook/sandbox` raw JSON + `X-Payment-Signature` |
| Notifikasi | GET `/notifications`, PATCH `/notifications/{id}/read`, `/notifications/all/read` |
| Konfigurasi publik | GET `/config` (batas waktu dan biaya dasar nonrahasia) |

Item keranjang: `{menu_item_id,quantity:1..50,variant:"regular",addons:["egg"],note:"",replace?:true}`. `replace` harus berasal dari konfirmasi pengguna bila pindah restoran. Frontend menyimpan keranjang tamu lokal; keranjang customer persisten di database.

Membuat order:

```http
POST /api/orders
Idempotency-Key: checkout-unique-key-001
Content-Type: application/json

{"address_id":"customerhome","promo_code":"MAKANHEMAT","payment_method":"QRIS","fingerprint":"value-from-preview"}
```

`payment_method`: QRIS, VIRTUAL_ACCOUNT, EWALLET pada simulator. Preview mengembalikan `items,address,totals,promo,fingerprint`. Semua biaya ditetapkan server; client tidak mengirim harga sebagai sumber kebenaran.

Webhook raw payload:

```json
{"event_id":"gateway-event-unique","reference":"SBX-order-id","amount":89500,"status":"PAID"}
```

Signature hex HMAC-SHA256 atas raw body UTF-8. Event ID unik; callback berulang tidak membuat order/payment/notifikasi ganda. Tipe final lain atau nominal salah ditolak. Secret melalui environment saja.

## Restoran (STAFF/MANAGER)

- GET `/restaurant/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD`, `/profile`, `/orders?status=&q=&page=&size=`, `/menu-items`, `/categories`.
- PATCH `/restaurant/orders/{id}/status` `{status,reason}`. STAFF tidak boleh menetapkan COMPLETED.
- PATCH `/restaurant/menu-items/{id}/availability` `{available:boolean}`.
- MANAGER: PATCH `/restaurant/profile`; POST/PATCH/DELETE `/restaurant/menu-items[/{id}]`; POST/PATCH/DELETE `/restaurant/categories[/{id}]`; GET/POST `/restaurant/staff`, PATCH `/restaurant/staff/{id}`; GET `/restaurant/reports/sales`, `/restaurant/reports/sales/export` dengan filter tanggal yang sama.
- Varian/add-on menu adalah array `{id,name,price,active}`. Varian memilih tepat satu; add-on opsional, maksimum 20. Penghapusan menu/kategori mengarsipkan/nonaktifkan.

## Admin (ADMIN)

- GET `/admin/dashboard?from=&to=`.
- GET `/admin/users?q=&page=`, PATCH `/admin/users/{id}` `{status}`.
- GET `/admin/restaurants?q=&status=`, POST `/admin/restaurants` (profil restoran + objek `manager:{name,email,phone,password}`), PATCH `/admin/restaurants/{id}` `{status,reason}`.
- GET/POST `/admin/categories`, PATCH `/admin/categories/{id}`.
- GET/POST `/admin/promotions`, PATCH `/admin/promotions/{id}`.
- GET `/admin/transactions` atau `/admin/orders` dengan `q,status,restaurant_id,from,to,page`.
- POST `/admin/orders/{id}/refund` `{amount,reason}` untuk pesanan terminal dan sisa payment yang cukup.
- GET `/admin/audit-logs?q=&page=`, `/admin/jobs`, `/admin/health`, `/admin/settings`; POST `/admin/jobs/{id}/retry`; PATCH `/admin/settings`.

API menerima properti yang dikenali secara eksplisit; ID restaurant/customer pada request tidak mengganti ownership dari sesi.
