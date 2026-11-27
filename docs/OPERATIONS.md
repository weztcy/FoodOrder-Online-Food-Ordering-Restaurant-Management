# Operasional lokal, backup dan recovery

## Layanan

| Layanan | Port host | Penyimpanan |
|---|---|---|
| Frontend Nginx | localhost:4280 | Aset build statis |
| API Spring Boot | localhost:5280 | PostgreSQL |
| Worker Spring Boot | Tidak dipublikasikan | Outbox PostgreSQL + broker Redis |
| PostgreSQL | localhost:55480 | Volume `foodorder_postgres_data` |
| Redis | localhost:56380 | Volume `foodorder_redis_data` (AOF) |

Semua port host bind `127.0.0.1`. Worker image sama dengan API, dengan `WORKER_ENABLED=true`. API memakai `WORKER_ENABLED=false` pada Compose. Pemisahan proses mencegah request menunggu pekerjaan notifikasi/refund. PostgreSQL/Flyway bermigrasi otomatis saat startup; seed hanya pada API dan hanya jika user table kosong.

## Environment

`scripts/setup.ps1` membuat `.env` yang diabaikan Git, memakai random DB password dan webhook secret. `.env.example` hanya referensi. `SEED_DEMO=false` mencegah seed baru (tidak menghapus seed yang sudah ada). `DEMO_PASSWORD` hanya dipakai saat seed pertama. `PAYMENT_SANDBOX=false` menonaktifkan simulator dan menolak payment baru karena adapter live belum tersedia. Jangan menggunakannya untuk mengklaim integrasi live.

`PUBLIC_URL` harus cocok persis dengan Origin browser. UI Docker memakai `http://localhost:4280`; preview Vite memakai `http://127.0.0.1:4281`. `SECURE_COOKIE=true` hanya pada HTTPS. Jangan menaruh secret pada variable `VITE_*`, source, log, atau frontend bundle.

## Log dan kesehatan

```powershell
docker compose ps
docker compose logs --tail 100 backend worker
Invoke-RestMethod http://localhost:5280/actuator/health
```

Admin memiliki halaman Worker & kesehatan: queue status, attempts, wait time, last error yang telah disanitasi, DB/Redis, payment mode. Error API tidak membocorkan exception/SQL/body. Request log mencatat method/path/status/duration dan respons membawa X-Request-Id. Audit menyimpan perubahan penting/aktor. Hindari mengirim dump database atau audit berisi alamat kepada pihak lain tanpa otorisasi.

Saat Redis mati, actuator aggregate health dapat menjadi DOWN, tetapi API transaksi dan worker tetap memakai PostgreSQL. Jangan menjadikan kesehatan Redis sebagai alasan menghapus/restart database. Jika Redis kembali, outbox men-dispatch ulang pekerjaan pending. Metrik DEAD > 0 perlu ditinjau. Retry manual tersedia setelah penyebab job diperbaiki; maksimum retry 5 kali sebelum DEAD.

## Backup

```powershell
.\scripts\backup.ps1
```

Script menjalankan `pg_dump -Fc` di container, lalu menyalin arsip biner dengan `docker compose cp` untuk menghindari korupsi redirection shell. File berada di `backups/foodorder-yyyyMMdd-HHmmss.dump`. Folder backup diabaikan Git. Simpan salinan terenkripsi off-host untuk produksi; tentukan jadwal dan retensi sesuai SLA. Volume Redis bukan backup transaksi.

## Restore

Restore mengganti data database tujuan. Gunakan backup baru terlebih dahulu, pastikan target stack `foodorder`, dan review file yang akan dipulihkan.

```powershell
.\scripts\restore.ps1 -BackupFile .\backups\foodorder-YYYYMMDD-HHMMSS.dump
```

Script meminta konfirmasi, menghentikan API/worker/frontend, mengunggah dump, melakukan restore atomik `--single-transaction --clean --if-exists`, lalu menjalankan layanan kembali dan membersihkan cache Redis namespace FoodOrder. Jika restore gagal, jangan menghapus backup atau volume; baca keluaran `pg_restore` sebelum mencoba lagi.

Acceptance resilience menguji fallback Redis/worker. Backup creation dan archive listing diverifikasi pada pengembangan. Restore sebaiknya dilatih pada database staging terpisah sebelum produksi; tidak dijalankan secara destruktif terhadap database demo aktif oleh proses build.
