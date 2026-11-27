# Cakupan PRD dan keputusan implementasi

Implementasi mengikuti urutan fase PRD; seluruh area aplikasi mempunyai jalur frontend → API → PostgreSQL yang berjalan. Status **lokal** berarti dapat diuji dengan simulator/data seed. Status itu bukan sertifikasi siap produksi atau verifikasi terhadap provider eksternal.

| Fase | Persyaratan | Implementasi |
|---|---|---|
| 1 | AUTH-01–03,05 | Registrasi email/telepon unik, BCrypt, login/logout/refresh sesi, profil, RBAC backend |
| 1 | AUTH-04,06 | Token reset/verifikasi berumur 15 menit, sekali pakai; reset mencabut sesi. Pengiriman token memakai tampilan demo; email provider masih tertunda |
| 1 | DISC-01–07 | Pilih lokasi/alamat tersimpan, kata kunci, kategori, rating minimum, level harga, sort relevansi/rating/harga, pagination, radius Haversine |
| 1 | MENU-01–03,07 | Profil/jam/status restoran, kategori menu, gambar, harga, deskripsi, ketersediaan |
| 2 | MENU-04–06 | Varian wajib satu, add-on opsional, tambahan harga dan catatan item |
| 2 | CART-01–06 | Tambah/ubah/hapus, hitung ulang, satu restoran dengan konfirmasi penggantian, validasi ulang; cart akun persisten, cart tamu lokal |
| 2 | CHECK-01–08 | CRUD banyak alamat, alamat utama, koordinat/radius, snapshot alamat, kalkulasi biaya server, promo, preview dan persetujuan fingerprint, instruksi pada alamat |
| 2 | PAY-01 | Alur payment dan instruksi/simulator lokal tersedia. **Gateway eksternal dan sandbox merchant belum terintegrasi**, karena provider/kredensial belum dipilih |
| 2 | PAY-02–06 | PENDING/PAID/FAILED/EXPIRED/REFUNDED/PARTIALLY_REFUNDED, HMAC raw webhook, event dedupe, amount/reference, status final, satu payment per order |
| 2 | PAY-07–08 | Refund total/sebagian melalui worker simulator; admin detail/filter transaksi |
| 3 | ORDER-01–09 | Daftar/detail, timeline, terima/tolak dengan alasan, state machine, pembatalan terbatas, actor history dan notifikasi deduplikasi |
| 3 | ORDER-10 | Pesan ulang dengan harga terkini; item tidak valid dilewati dan dilaporkan; cart harus kosong |
| 3 | REST-01–03,08–09 | Dashboard per restoran, ringkasan hari ini/periode, profil restoran, item/catatan/alamat/payment, terima/tolak dan persiapan |
| 3 | REST-04–07 | CRUD/arsip kategori/menu, harga, gambar, varian/add-on, ketersediaan; staf hanya toggle ketersediaan |
| 3 | MENU-08 | Satu review restoran per order COMPLETED milik customer; rating agregat diperbarui |
| 4 | REST-10 | Manajer membuat akun staf/manajer dengan password awal, mengatur peran/status; undangan email belum dikirim |
| 4 | REST-11–12 | Laporan rentang tanggal, jumlah/gross/discount/refund/net, grafik dan ekspor agregat harian CSV |
| 4 | ADMIN-01–06 | Dashboard, search/suspend customer, pendaftaran restoran + manajer, approval/rejection/suspension/reactivation, kategori global, promo, transaksi/filter |
| 4 | ADMIN-07–09 | Refund administratif terminal, audit before/after, konfigurasi biaya/pajak/batas waktu |
| 4 | PROMO-01–06 | Kode unik FIXED/PERCENT, max discount, minimum, periode, quota, cakupan restoran/customer dan limit per customer dengan row lock; snapshot |
| 4 | NOTIF-01–03,05 | Pusat notifikasi dalam aplikasi, status/read timestamp, queue retry tanpa membatalkan transaksi, notifikasi restoran setelah PAID |
| Lanjutan | NOTIF-04 | **Belum diimplementasikan** email/WhatsApp/push eksternal; PRD membolehkan kanal dalam aplikasi pada MVP |
| 5 | CACHE-01–04 | Redis TTL 60 detik, invalidasi setelah commit, fallback DB, checkout bypass cache, transaksi utama di PostgreSQL |
| 5 | JOB-01–04 | Outbox PostgreSQL → Redis list → worker terpisah, dedupe, atomic processing, exponential retry 5 kali, DEAD dan admin retry |
| 5 | JOB-05 | Notifikasi, refund, expiry terjadwal asinkron; ekspor laporan kecil sinkron, belum ada ekspor besar asinkron |
| 5 | Observabilitas | Request ID, status/duration log tanpa body/credential, audit, job metrics/health, backup/restore script |

## Asumsi sementara yang diterapkan

- Satu lokasi per restoran, satu restoran per cart/order. Currency IDR, angka Rupiah bulat. Waktu operasi WIB.
- Pengiriman dikelola secara operasional oleh restoran; manajer/admin dapat menetapkan COMPLETED. Staf dapat memproses sampai ON_DELIVERY.
- Radius restoran default 15 km, dapat diubah manajer. Ongkir dasar Rp8.000 + Rp1.500 per km dibulatkan ke atas, service Rp2.500, pajak 0%; semua dapat dikonfigurasi admin.
- Pembayaran default berlaku 15 menit; restoran harus merespons dalam 10 menit; pembatalan hanya pada PENDING_PAYMENT/PENDING_RESTAURANT maksimal 10 menit. Batas dapat diubah admin untuk order baru.
- Promo dibiayai platform dalam model laporan MVP. Tidak ada settlement ke rekening restoran/ledger akuntansi.
- Review untuk restoran; satu per order selesai. Rating pada seed adalah data demo dan menjadi agregat review aktual setelah review baru.
- Promo quota direservasi saat order dibuat. Reservation dilepas ketika pembayaran gagal/kedaluwarsa atau order dibatalkan/ditolak. Snapshot diskon historis tetap tersimpan.
- Auto-reject setelah respons restoran habis memicu refund simulator. Semua koreksi tercatat. Tidak ada endpoint admin untuk menghidupkan kembali status terminal.

## Pekerjaan sebelum peluncuran produksi

1. Pilih payment gateway; implementasikan create-payment/redirect, signature menurut kontrak provider, refund idempotency, credential vault, rekonsiliasi dan sandbox merchant. Uji semua callback termasuk late settlement setelah EXPIRED. Simulator lokal belum menggantikan acceptance gateway.
2. Tetapkan mitra pengiriman/geocoding, kebijakan radius/coverage, bukti serah-terima dan aktor delivery; aturan saat ini adalah keputusan demo yang terdokumentasi.
3. Pasang provider email untuk reset/verifikasi/invitation; hilangkan demo-token response, seed dan demo credentials pada konfigurasi produksi.
4. Gunakan HTTPS, `SECURE_COOKIE=true`, origin deployment tepat, lindungi database/Redis dari jaringan publik dan lakukan rotasi secret. Port Compose saat ini bind loopback untuk pengembangan lokal.
5. Uji beban, pen-test, batas kapasitas fallback database, observabilitas eksternal/alert, jadwal backup off-host dan latihan restore. Uji Redis outage/worker sudah tersedia pada acceptance lokal, tetapi pengujian skala dan pemulihan bencana lintas host belum dilakukan.
6. Tinjau kebijakan retensi PII, refund, biaya, SLA restoran, settlement dan aturan perpajakan bersama pemilik produk.

Definisi selesai produksi pada PRD **belum dapat dinyatakan terpenuhi**, terutama karena provider eksternal belum dipilih/dikonfigurasi dan validasi produksi di atas belum dilakukan. Aplikasi lokal dan jalur bisnis inti dapat digunakan untuk evaluasi fungsional.
