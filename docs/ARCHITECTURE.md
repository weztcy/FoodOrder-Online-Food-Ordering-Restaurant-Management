# Arsitektur dan konsistensi data

```mermaid
flowchart LR
 B[Browser React / TypeScript] --> N[Nginx same-origin proxy]
 N --> A[Spring Boot REST API]
 A --> P[(PostgreSQL 17)]
 A --> R[(Redis 7)]
 W[Spring Boot Worker] --> P
 W --> R
 W --> F[Refund simulator]
 A --> S[Payment simulator / signed webhook]
```

## Batas modul

`auth` memvalidasi sesi dan role pada setiap request. `catalog` menyajikan data publik, `commerce` menangani sumber harga dan state machine, `operations` membatasi resource berdasarkan `restaurant_id`, dan `admin` memakai role ADMIN. Validasi ownership terjadi di backend, termasuk detail order universal. Sesi disimpan sebagai SHA-256 token acak, cookie HttpOnly/SameSite=Lax, masa berlaku 7 hari. Logout, suspension dan reset password mencabut sesi. Password memakai BCrypt cost 10. Origin yang tidak sesuai dan request lintas situs ditolak; query menggunakan parameter SQL.

## Checkout

1. Lock cart row milik pengguna sehingga update cart dan checkout pengguna yang sama terserialisasi.
2. Baca menu/kategori dan restoran dari PostgreSQL, tanpa cache. Saat commit order, gunakan row lock share terhadap harga/menu, kategori, restoran dan alamat.
3. Pastikan item aktif/tersedia, varian wajib terpilih, add-on valid dan unik, serta seluruh item satu restoran.
4. Periksa radius Haversine dari koordinat, lalu hitung Rupiah menggunakan integer `bigint`, tanpa floating point untuk uang. Koordinat/jarak boleh floating point.
5. Lock promo dengan `FOR UPDATE`; validasi periode, minimum, sisa kuota, restoran/pelanggan target dan batas per pelanggan. Quota serta usage ditulis pada transaksi database yang sama.
6. Bandingkan fingerprint snapshot quote dengan persetujuan frontend. Perubahan data memerlukan review ulang. Reservasi kuota yang berubah dapat menyebabkan review ulang walaupun total kebetulan sama.
7. Simpan snapshot item, opsi, nama, unit price, quantity, catatan, biaya, promo dan alamat. Unique `(customer_id,idempotency_key)` mencegah order ganda. Pengulangan key mengembalikan order yang sama, termasuk setelah cart kosong.

## Pembayaran dan status

Pembayaran terpisah dari fulfillment. Satu payment unik per order. Signature HMAC-SHA256 memvalidasi **raw JSON bytes** memakai `PAYMENT_WEBHOOK_SECRET`, dibandingkan secara constant time. Callback memvalidasi nominal dan reference, menyimpan `event_id` unik, mengunci order/payment, dan menolak perubahan status pembayaran final yang tidak sah. Simulator owner-only membuat signature di server; secret tidak dikirim ke frontend.

Fulfillment: `PENDING_PAYMENT → PENDING_RESTAURANT → CONFIRMED → PREPARING → READY_FOR_PICKUP → ON_DELIVERY → COMPLETED`. Penolakan hanya dari `PENDING_RESTAURANT`; pembatalan pelanggan hanya sebelum diterima dan dalam batas konfigurasi. Status terminal tidak bisa dikembalikan lewat endpoint biasa. Alasan penolakan/pembatalan wajib. Kedaluwarsa pembayaran dan respons restoran diproses scheduler. Pembayaran terlambat yang masih pending tidak dikirim ke dapur dan dijadwalkan refund.

Refund total otomatis untuk penolakan/pembatalan. Admin dapat meminta refund sebagian pada order terminal. Amount yang sudah berhasil atau sedang pending dihitung untuk mencegah over-refund. Worker mengunci payment dan memperbarui status `PARTIALLY_REFUNDED`/`REFUNDED`, audit, dan notifikasi dalam satu transaksi. Simulator refund idempoten dengan reference deterministik. Integrasi provider nyata harus menambahkan provider idempotency, rekonsiliasi dan kasus late settlement setelah event EXPIRED.

## Cache dan durable queue

Redis caching untuk daftar/detail restoran, kategori dan menu, TTL 60 detik. Mutasi katalog menginvalidasi namespace cache **setelah transaksi commit**. Kegagalan Redis mengalihkan pembacaan ke PostgreSQL. Saat invalidasi tidak dapat dilakukan karena Redis down, TTL membatasi lama cache lama setelah layanan pulih. Checkout selalu membaca sumber utama.

Job dibuat sebagai outbox PostgreSQL pada transaksi pemicu. Dispatcher menerbitkan ID ke Redis list dengan dedupe TTL. Worker mengunci row `FOR UPDATE SKIP LOCKED`; efek dan status COMPLETED atomik. Jika Redis down/ID hilang, row pending tetap tersedia untuk dispatch/pemrosesan ulang. Worker fallback membaca outbox langsung ketika Redis tidak tersedia. Kegagalan dicoba maksimal 5 kali (backoff 2,4,8,16 detik); kemudian DEAD dan bisa diretry admin. UNIQUE event key mencegah notifikasi ganda. Kegagalan job tidak membatalkan order yang sudah commit.

## Waktu, laporan, dan batas skala

Semua timestamp PostgreSQL memakai `timestamptz` (UTC); UI dan laporan memakai Asia/Jakarta. Omzet menu kotor adalah subtotal menu untuk pembayaran PAID/REFUNDED/PARTIALLY_REFUNDED. Nilai transaksi mencakup seluruh total termasuk ongkir/biaya. Nilai bersih transaksi = total pembayaran berhasil − refund berhasil. Periode berdasarkan tanggal pembuatan order, bukan tanggal settlement. Ekspor CSV adalah agregat harian dari filter tanggal yang sama.

Implementasi modular monolith untuk MVP. Entitas order item/opsi disimpan sebagai array JSONB immutable pada order, sementara entitas user, alamat, restoran, menu, payment/refund, promo usage, histori, audit dan job memakai tabel berelasi. JSONB snapshot menjaga histori tanpa bergantung pada menu yang diarsipkan. Cache invalidation memakai KEYS pada namespace kecil; sebelum beban besar, ganti dengan generasi namespace atau SCAN, tambah load tests, indexing berbasis query aktual dan rekonsiliasi gateway. Pagination tersedia untuk discovery/menu/order/transaksi/pengguna/audit; daftar konfigurasi dibatasi untuk kebutuhan admin MVP.

Referensi implementasi: [Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/index.html), [Vite](https://vite.dev/guide/), [Spring Data Redis](https://docs.spring.io/spring-data/redis/reference/).
