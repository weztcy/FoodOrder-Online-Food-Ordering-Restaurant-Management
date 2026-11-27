# Hasil verifikasi — 11 November 2026

Build aplikasi dan pengujian dilakukan pada Docker Desktop Linux containers di Windows. Stack yang digunakan: Spring Boot 3.5.7 / Java 21, PostgreSQL 17, Redis 7.4, React 19 / TypeScript 5.9 / Vite 7 dan Nginx.

## Build

- Production build frontend menjalankan pemeriksaan TypeScript (`tsc -b`) dan Vite; lulus.
- Backend dibangun menggunakan Maven `package`; lulus kompilasi dan packaging.
- Lima layanan Compose dapat dijalankan. PostgreSQL, Redis dan API sehat; frontend mengembalikan HTTP 200 dan melayani API melalui proxy origin yang sama.
- Dependency audit npm pada instalasi/build melaporkan 0 vulnerabilities pada saat pengujian. Ini bukan pengganti audit keamanan produksi.
- Source frontend diformat dengan Prettier dan Java dengan google-java-format. Source, lockfile, migrasi dan skrip dapat dibangun ulang dari arsip.

## Pengujian integrasi otomatis

`python scripts/acceptance.py --resilience`: **16 kelompok pemeriksaan**. Laporan mesin: [acceptance-results.json](acceptance-results.json).

1. Akses visitor, customer, staff, manager dan admin, termasuk penolakan role yang salah.
2. Discovery, cakupan radius, pencarian kategori/nama dan pagination.
3. Varian/add-on, catatan, jumlah, persistensi dan pembatasan satu restoran pada keranjang.
4. Penolakan checkout untuk alamat di luar jangkauan.
5. Harga berubah memerlukan persetujuan; item tidak tersedia ditolak; cache katalog terinvalidasi.
6. Idempotensi order, snapshot item/alamat dan isolasi customer/restoran.
7. Webhook palsu ditolak; webhook terverifikasi berulang tidak menggandakan efek.
8. Alur fulfillment lengkap, transisi ilegal ditolak, staf tidak dapat menyelesaikan delivery, satu ulasan per order dan filter riwayat/aktif di server.
9. Pembayaran FAILED/EXPIRED tidak diteruskan ke daftar restoran.
10. Penolakan dan pembatalan memicu refund; admin dapat mengajukan refund sebagian.
11. Dua checkout promo bersamaan tidak melampaui quota satu.
12. Token reset sekali pakai dan pencabutan sesi lama.
13. Job notifikasi, event dedupe dan status sudah dibaca.
14. Laporan/transaction filter/audit/health; dashboard restoran tidak membocorkan order yang belum dibayar.
15. Redis dihentikan: discovery dan checkout tetap berjalan, outbox diproses dari PostgreSQL; Redis dijalankan kembali.
16. Job gagal mencapai DEAD; admin dapat menjadwalkan retry. Fixture failing job diselesaikan setelah pengujian.

`python scripts/management_acceptance.py`: **10 kelompok pemeriksaan**. Laporan mesin: [management-acceptance-results.json](management-acceptance-results.json).

1. Kategori global dibuat, diubah, diurutkan dan dinonaktifkan.
2. Menu/kategori restoran dibuat, opsi dan harga diubah, ownership dijaga, lalu diarsipkan.
3. Profil restoran berubah pada katalog publik.
4. Akun staf dibuat; hak terbatas dan revokasi sesi saat dinonaktifkan.
5. Restoran + manajer didaftarkan, ditinjau, diaktifkan dan ditangguhkan.
6. Customer suspension/reactivation dan token verifikasi sekali pakai.
7. Pengaturan biaya disimpan dan dipulihkan; konfigurasi publik aman.
8. Laporan rentang tanggal, isi ekspor CSV sebenarnya dan filter transaksi tanggal/restoran.
9. Worker mengakhiri payment setelah batas waktu tanpa callback client.
10. Worker menolak otomatis order ketika restoran tidak merespons dan menuntaskan refund melalui antrean.

Test menambah akun/order UAT dengan penanda, memakai HTTP nyata, PostgreSQL dan Redis nyata. Tidak memakai array statis frontend sebagai sumber hasil. Test merestorasi harga, profil dan settings yang diubah. Kategori/menu UAT diarsipkan, restoran UAT ditangguhkan dan promo UAT dinonaktifkan. Record transaksi tetap tersimpan untuk audit.

## Pemeriksaan browser

- Halaman discovery dan detail restoran ditinjau visual.
- Login customer → pilih porsi + add-on + catatan → keranjang → alamat → promo MAKANHEMAT → persetujuan total → order → simulator PAID berhasil melalui antarmuka.
- Login manager → dashboard → order masuk → terima → PREPARING → READY_FOR_PICKUP → ON_DELIVERY → COMPLETED berhasil melalui antarmuka. Status akhir dan nominal ditinjau dari baris pesanan.
- Dashboard administrator serta navigasi pengelolaan tersedia dari sesi admin.
- Layout detail order diperiksa pada viewport mobile 390 × 844; kontrol, judul dan timeline tampil tanpa luapan horizontal halaman. Viewport dikembalikan setelah pemeriksaan.
- Bukti gambar ada pada output `FoodOrder-preview.jpg`, `FoodOrder-mobile.jpg` dan `FoodOrder-dashboard.jpg`.

## Backup dan batas verifikasi

`scripts/backup.ps1` berhasil membuat dump PostgreSQL custom-format dan memvalidasi daftar arsip dengan `pg_restore --list`. Restore destruktif terhadap database aktif tidak dilakukan. Prosedur restore disertakan untuk staging/operasional.

Belum dilakukan: sandbox payment gateway eksternal, delivery provider, email/WhatsApp/push nyata, uji beban produksi, audit keamanan independen, maupun disaster recovery lintas host. Pembayaran/refund dalam hasil di atas memakai simulator lokal. Rincian pekerjaan sebelum produksi tersedia di [PRD-COVERAGE.md](PRD-COVERAGE.md).
