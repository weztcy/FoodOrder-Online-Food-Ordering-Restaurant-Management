# Product Requirements Document (PRD)

## FoodOrder --- Online Food Ordering & Restaurant Management

**Versi:** 1.0\
**Tanggal:** 11 November 2026\
**Status:** Draft untuk validasi kebutuhan\
**Fokus:** Fungsionalitas produk dan aturan bisnis

------------------------------------------------------------------------

## 1. Ringkasan Produk

FoodOrder adalah platform pemesanan makanan online yang menghubungkan
pelanggan dengan restoran. Pelanggan dapat menemukan restoran, melihat
menu, mengatur pesanan, memilih alamat pengiriman, membayar secara
online, dan memantau proses pesanan. Restoran menggunakan dashboard
untuk mengelola menu, ketersediaan, pesanan, dan laporan penjualan.
Administrator mengelola pengguna, restoran, kategori, promosi, serta
transaksi melalui panel administrasi.

Sistem menggunakan Redis untuk caching data yang sering diakses dan
pemrosesan pekerjaan asinkron tertentu. PostgreSQL menjadi sumber data
utama untuk transaksi dan data operasional.

### 1.1 Tujuan Produk

1.  Menyediakan proses pemesanan makanan yang mudah dipahami dari
    pencarian restoran hingga pesanan selesai.
2.  Memberikan restoran kendali atas menu, stok/ketersediaan, pesanan,
    dan performa penjualan.
3.  Memberikan administrator sarana pengawasan dan pengelolaan seluruh
    ekosistem.
4.  Menjaga konsistensi status pesanan dan pembayaran.
5.  Mendukung peningkatan performa melalui caching dan antrean
    pekerjaan.

### 1.2 Indikator Keberhasilan

  -----------------------------------------------------------------------
  Indikator                           Definisi pengukuran
  ----------------------------------- -----------------------------------
  Tingkat keberhasilan checkout       Persentase checkout yang berhasil
                                      dibuat dibanding checkout yang
                                      dimulai

  Tingkat pembayaran berhasil         Persentase transaksi yang
                                      memperoleh konfirmasi pembayaran
                                      berhasil

  Waktu konfirmasi restoran           Waktu dari pesanan dibuat hingga
                                      restoran menerima/menolak

  Tingkat pembatalan                  Persentase pesanan yang dibatalkan
                                      terhadap seluruh pesanan

  Akurasi status pesanan              Kesesuaian status pada sisi
                                      pelanggan, restoran, dan
                                      administrasi

  Ketersediaan menu akurat            Persentase menu yang ditampilkan
                                      tersedia ketika benar-benar dapat
                                      dipesan

  Keberhasilan pemrosesan pekerjaan   Persentase pekerjaan antrean yang
                                      selesai tanpa kegagalan permanen
  -----------------------------------------------------------------------

Target numerik ditetapkan setelah baseline operasional tersedia.

------------------------------------------------------------------------

## 2. Pengguna dan Hak Akses

### 2.1 Peran Pengguna

  -----------------------------------------------------------------------
  Peran                   Deskripsi               Hak akses utama
  ----------------------- ----------------------- -----------------------
  Pengunjung              Pengguna yang belum     Melihat halaman publik,
                          login                   mencari restoran,
                                                  melihat menu

  Pelanggan               Pengguna terdaftar      Mengelola profil dan
                                                  alamat, membuat
                                                  pesanan, membayar,
                                                  melacak pesanan,
                                                  melihat riwayat

  Staf restoran           Pengguna operasional    Melihat dan memperbarui
                          restoran                pesanan, mengelola
                                                  ketersediaan menu
                                                  sesuai izin

  Manajer restoran        Pengelola akun restoran Seluruh fungsi staf,
                                                  pengelolaan menu,
                                                  harga, laporan, dan
                                                  pengguna staf

  Administrator           Pengelola platform      Mengelola pelanggan,
                                                  restoran, kategori,
                                                  promosi, transaksi, dan
                                                  konfigurasi platform
  -----------------------------------------------------------------------

### 2.2 Prinsip Otorisasi

-   Setiap pengguna hanya dapat mengakses fungsi sesuai perannya.
-   Data operasional restoran dibatasi berdasarkan `restaurant_id` yang
    menjadi tanggung jawab pengguna restoran.
-   Pelanggan hanya dapat melihat dan mengelola profil, alamat, serta
    pesanan miliknya.
-   Administrator memiliki akses lintas restoran sesuai kewenangan.
-   Perubahan penting seperti perubahan status pesanan, harga, promosi,
    dan status restoran harus tercatat dalam audit log.
-   Endpoint yang mengubah data wajib memvalidasi otorisasi di backend;
    menyembunyikan tombol di frontend bukan mekanisme keamanan.

------------------------------------------------------------------------

## 3. Ruang Lingkup Produk

### 3.1 Fitur dalam Ruang Lingkup MVP

**Pelanggan** - Registrasi, login, logout, dan pengelolaan profil. -
Pencarian dan penyaringan restoran. - Detail restoran dan penjelajahan
menu. - Keranjang belanja dan catatan pesanan. - Alamat pengiriman. -
Checkout dan pembayaran melalui penyedia pembayaran eksternal. -
Pelacakan status pesanan. - Riwayat dan detail pesanan.

**Restoran** - Dashboard ringkasan operasional. - Pengelolaan profil
restoran. - CRUD kategori menu dan produk makanan. - Pengelolaan harga,
varian, topping/add-on, serta ketersediaan. - Daftar pesanan masuk dan
tindakan menerima/menolak. - Pembaruan tahapan pesanan. - Laporan
penjualan dasar.

**Administrator** - Dashboard administrasi. - Pengelolaan pelanggan dan
akun restoran. - Persetujuan, penangguhan, dan aktivasi restoran. -
Pengelolaan kategori makanan. - Pengelolaan promosi. - Pemantauan
transaksi dan pesanan. - Audit log dan ringkasan operasional dasar.

**Platform** - Pengelolaan status pembayaran dan pesanan. - Notifikasi
dalam aplikasi atau kanal yang disediakan. - Caching data
restoran/menu. - Antrean pekerjaan asinkron untuk tugas yang sesuai. -
Logging, penanganan error, dan pemantauan pekerjaan antrean.

### 3.2 Di Luar Ruang Lingkup MVP

Fitur berikut tidak menjadi persyaratan MVP kecuali diputuskan pada fase
lanjutan: - Aplikasi mobile native. - Program loyalitas, poin, dan
membership berjenjang. - Langganan makanan atau pemesanan terjadwal. -
Multi-vendor dalam satu keranjang/checkout. - Optimasi rute kurir dan
pelacakan GPS real-time. - Sistem armada kurir internal. - Chat langsung
pelanggan-restoran-kurir. - Rekomendasi makanan berbasis machine
learning. - Integrasi POS/ERP restoran. - Pengelolaan pajak dan
akuntansi tingkat lanjut.

------------------------------------------------------------------------

## 4. Asumsi dan Keputusan Produk yang Perlu Divalidasi

1.  Satu pesanan hanya berasal dari satu restoran. Keranjang tidak dapat
    mencampur produk dari restoran berbeda.
2.  Pengiriman dilakukan oleh layanan/mitra pengiriman eksternal atau
    proses operasional yang ditentukan platform. Integrasi dan penentuan
    tarif pengiriman perlu dipilih sebelum implementasi checkout.
3.  Pembayaran online diproses oleh payment gateway. FoodOrder tidak
    menyimpan nomor kartu atau kredensial pembayaran sensitif.
4.  Satu restoran memiliki satu lokasi operasional pada MVP. Dukungan
    banyak cabang dapat ditambahkan kemudian.
5.  Pelanggan dapat melihat restoran dan menu tanpa login, tetapi harus
    login untuk checkout.
6.  Mata uang default adalah Rupiah (IDR), zona waktu operasional
    mengikuti zona waktu lokasi restoran.
7.  Tarif pengiriman, biaya layanan, pajak, kebijakan pembatalan, dan
    batas waktu konfirmasi restoran harus dapat dikonfigurasi atau
    ditetapkan sebelum produksi.
8.  Pengiriman status kepada pelanggan menggunakan notifikasi dalam
    aplikasi pada MVP; email/WhatsApp/push dapat ditambahkan melalui
    integrasi.
9.  Status "selesai dikirim" hanya dapat ditetapkan oleh aktor
    operasional yang berwenang atau melalui integrasi pengiriman yang
    tervalidasi.

------------------------------------------------------------------------

## 5. Alur Utama Pengguna

### 5.1 Alur Penemuan dan Pemesanan

1.  Pengunjung membuka halaman utama.
2.  Pengunjung memasukkan lokasi/alamat atau memilih lokasi yang
    tersimpan.
3.  Sistem menampilkan restoran yang melayani area tersebut.
4.  Pelanggan menerapkan filter atau pengurutan.
5.  Pelanggan membuka halaman restoran dan memilih produk.
6.  Pelanggan menentukan jumlah, varian, add-on, dan catatan item.
7.  Sistem memasukkan item ke keranjang restoran tersebut.
8.  Pelanggan membuka keranjang, meninjau item, dan memperbarui
    jumlah/catatan.
9.  Pelanggan memilih alamat pengiriman dan metode pembayaran.
10. Sistem menghitung subtotal, diskon, biaya layanan, ongkos kirim,
    pajak (jika berlaku), dan total akhir.
11. Pelanggan mengonfirmasi checkout.
12. Sistem membuat pesanan berstatus menunggu pembayaran atau menunggu
    konfirmasi pembayaran sesuai metode gateway.
13. Setelah pembayaran terkonfirmasi, pesanan diteruskan ke restoran.
14. Restoran menerima atau menolak pesanan.
15. Pelanggan memperoleh pembaruan status hingga pesanan selesai.

### 5.2 Alur Restoran

1.  Staf restoran login dan membuka dashboard.
2.  Staf melihat pesanan baru.
3.  Staf membuka detail pesanan dan memeriksa item, catatan, serta
    informasi pengiriman.
4.  Staf menerima atau menolak pesanan.
5.  Jika diterima, staf memperbarui status menjadi diproses dan
    disiapkan.
6.  Pesanan diserahkan kepada pihak pengiriman.
7.  Status diperbarui menjadi dalam pengiriman dan selesai, sesuai
    integrasi atau kewenangan operasional.
8.  Sistem memperbarui ringkasan penjualan dan riwayat pesanan.

### 5.3 Alur Pembatalan dan Kegagalan Pembayaran

1.  Pelanggan mengajukan pembatalan jika pesanan masih memenuhi
    kebijakan pembatalan.
2.  Sistem memeriksa status pesanan dan aturan pembatalan.
3.  Jika pembatalan diizinkan, sistem mengubah status dan memulai proses
    refund jika pembayaran telah berhasil.
4.  Jika pembayaran gagal atau kedaluwarsa, pesanan tidak boleh
    diteruskan ke dapur.
5.  Callback/webhook pembayaran diverifikasi sebelum status pembayaran
    diubah.
6.  Pemrosesan callback harus idempoten agar callback berulang tidak
    membuat pembayaran atau pesanan ganda.

------------------------------------------------------------------------

## 6. Persyaratan Fungsional

Prioritas: - **P0:** wajib tersedia untuk MVP. - **P1:** penting, dapat
menyusul setelah alur inti stabil. - **P2:** pengembangan lanjutan.

### 6.1 Autentikasi dan Profil

  ------------------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria penerimaan
  ----------------- ----------------- ----------------- ------------------------
  AUTH-01           P0                Pengguna dapat    Sistem memvalidasi
                                      mendaftar         format dan keunikan
                                      menggunakan nama, email/nomor telepon;
                                      email/nomor       akun dibuat setelah
                                      telepon, dan kata validasi berhasil.
                                      sandi.            

  AUTH-02           P0                Pengguna dapat    Kredensial valid
                                      login dan logout. menghasilkan sesi/token;
                                                        kredensial tidak valid
                                                        ditolak dengan pesan
                                                        yang aman.

  AUTH-03           P0                Pengguna dapat    Perubahan tersimpan dan
                                      memperbarui       ditampilkan kembali saat
                                      profil.           profil dibuka.

  AUTH-04           P0                Sistem            Tautan/kode pemulihan
                                      menyediakan       memiliki masa berlaku
                                      mekanisme         dan hanya dapat
                                      pemulihan kata    digunakan sesuai
                                      sandi.            mekanisme verifikasi.

  AUTH-05           P0                Sistem menerapkan Pengguna tanpa hak akses
                                      kontrol akses     menerima respons
                                      berbasis peran.   unauthorized/forbidden
                                                        dari backend.

  AUTH-06           P1                Pengguna dapat    Status verifikasi
                                      memverifikasi     berubah hanya setelah
                                      email/nomor       token/kode yang sah
                                      telepon.          diverifikasi.
  ------------------------------------------------------------------------------

### 6.2 Lokasi dan Pencarian Restoran

  -------------------------------------------------------------------------
  ID                Prioritas         Persyaratan         Kriteria
                                                          penerimaan
  ----------------- ----------------- ------------------- -----------------
  DISC-01           P0                Pelanggan dapat     Sistem
                                      memasukkan atau     menggunakan
                                      memilih             lokasi tersebut
                                      alamat/lokasi       sebagai konteks
                                      pencarian.          pencarian
                                                          restoran.

  DISC-02           P0                Pelanggan dapat     Hasil hanya
                                      mencari restoran    menampilkan
                                      berdasarkan nama    restoran aktif
                                      atau kata kunci.    dan dapat
                                                          melayani lokasi
                                                          yang dipilih.

  DISC-03           P0                Pelanggan dapat     Hasil sesuai
                                      memfilter           kategori yang
                                      berdasarkan jenis   dipilih.
                                      masakan/kategori.   

  DISC-04           P0                Pelanggan dapat     Hasil memenuhi
                                      memfilter           filter yang
                                      berdasarkan rating  diterapkan;
                                      dan kisaran harga.  filter dapat
                                                          dihapus.

  DISC-05           P0                Pelanggan dapat     Pilihan minimal:
                                      mengurutkan         relevansi,
                                      restoran.           rating, dan
                                                          estimasi harga.

  DISC-06           P0                Sistem menampilkan  Kartu restoran
                                      informasi ringkas   menampilkan nama,
                                      restoran.           gambar, rating
                                                          (jika tersedia),
                                                          kategori, kisaran
                                                          harga, dan status
                                                          operasional.

  DISC-07           P1                Sistem menghitung   Restoran yang
                                      cakupan layanan     tidak melayani
                                      berdasarkan         alamat tidak
                                      area/alamat.        dapat dipilih
                                                          untuk checkout.
  -------------------------------------------------------------------------

### 6.3 Detail Restoran dan Menu

  -----------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria
                                                        penerimaan
  ----------------- ----------------- ----------------- -----------------
  MENU-01           P0                Pelanggan dapat   Halaman
                                      melihat profil    menampilkan
                                      dan detail        informasi
                                      restoran.         restoran, jam
                                                        operasional,
                                                        kategori, dan
                                                        menu.

  MENU-02           P0                Pelanggan dapat   Produk
                                      menelusuri menu   ditampilkan pada
                                      berdasarkan       kategori yang
                                      kategori.         sesuai.

  MENU-03           P0                Setiap produk     Informasi produk
                                      menampilkan nama, ditampilkan
                                      deskripsi, harga, konsisten dengan
                                      gambar, kategori, data restoran.
                                      dan ketersediaan. 

  MENU-04           P0                Produk dapat      Pelanggan dapat
                                      memiliki varian   memilih opsi yang
                                      seperti ukuran    diwajibkan
                                      atau tingkat      sebelum
                                      kepedasan.        menambahkan
                                                        produk.

  MENU-05           P0                Produk dapat      Sistem menghitung
                                      memiliki add-on   tambahan harga
                                      seperti topping.  dari add-on yang
                                                        dipilih.

  MENU-06           P0                Pelanggan dapat   Catatan tersimpan
                                      menambahkan       pada item pesanan
                                      catatan khusus    dan terlihat oleh
                                      pada item.        restoran.

  MENU-07           P0                Sistem mencegah   Produk yang tidak
                                      penambahan produk tersedia tidak
                                      tidak tersedia.   dapat ditambahkan
                                                        ke keranjang.

  MENU-08           P1                Pelanggan dapat   Hanya pelanggan
                                      memberikan        dengan pesanan
                                      rating/ulasan     selesai yang
                                      setelah pesanan   dapat memberi
                                      selesai.          ulasan sesuai
                                                        aturan satu
                                                        ulasan per
                                                        pesanan/item.
  -----------------------------------------------------------------------

### 6.4 Keranjang Belanja

  ------------------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria penerimaan
  ----------------- ----------------- ----------------- ------------------------
  CART-01           P0                Pelanggan dapat   Keranjang menampilkan
                                      menambahkan       produk, varian, add-on,
                                      produk ke         jumlah, dan harga.
                                      keranjang.        

  CART-02           P0                Pelanggan dapat   Subtotal dihitung ulang
                                      mengubah jumlah   setelah perubahan.
                                      dan menghapus     
                                      item.             

  CART-03           P0                Pelanggan dapat   Catatan terbaru
                                      mengubah catatan  tersimpan di keranjang.
                                      item.             

  CART-04           P0                Satu keranjang    Ketika pelanggan memilih
                                      hanya dapat       produk dari restoran
                                      berisi produk     lain, sistem meminta
                                      dari satu         konfirmasi untuk
                                      restoran.         mengganti/mengosongkan
                                                        keranjang atau
                                                        membatalkan tindakan.

  CART-05           P0                Sistem            Checkout ditolak atau
                                      memvalidasi ulang diperbarui jika
                                      harga dan         harga/ketersediaan
                                      ketersediaan saat berubah; pelanggan harus
                                      checkout.         menyetujui total
                                                        terbaru.

  CART-06           P1                Keranjang         Keranjang dapat
                                      tersimpan untuk   dipulihkan saat pengguna
                                      pengguna login.   kembali, selama item
                                                        masih tersedia.
  ------------------------------------------------------------------------------

### 6.5 Alamat Pengiriman dan Checkout

  --------------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria penerimaan
  ----------------- ----------------- ----------------- --------------------
  CHECK-01          P0                Pelanggan dapat   Setiap alamat
                                      menyimpan         memiliki label,
                                      beberapa alamat.  penerima, nomor
                                                        telepon, alamat
                                                        lengkap, dan
                                                        instruksi opsional.

  CHECK-02          P0                Pelanggan dapat   Alamat terpilih
                                      memilih alamat    tersalin sebagai
                                      pengiriman untuk  snapshot pada
                                      pesanan.          pesanan sehingga
                                                        perubahan alamat
                                                        profil tidak
                                                        mengubah pesanan
                                                        lama.

  CHECK-03          P0                Sistem memeriksa  Checkout tidak dapat
                                      apakah alamat     dilanjutkan jika
                                      berada dalam      restoran tidak
                                      cakupan layanan.  melayani alamat
                                                        tersebut.

  CHECK-04          P0                Sistem menghitung Ringkasan
                                      rincian biaya     menampilkan
                                      checkout.         subtotal, diskon,
                                                        biaya layanan,
                                                        ongkos kirim, pajak
                                                        jika berlaku, dan
                                                        total.

  CHECK-05          P0                Pelanggan dapat   Sistem memvalidasi
                                      memasukkan kode   masa berlaku, kuota,
                                      promo.            minimum transaksi,
                                                        cakupan
                                                        pengguna/restoran,
                                                        dan batas
                                                        penggunaan.

  CHECK-06          P0                Pelanggan dapat   Halaman konfirmasi
                                      meninjau pesanan  menampilkan item,
                                      sebelum           catatan, alamat,
                                      konfirmasi.       biaya, dan total
                                                        akhir.

  CHECK-07          P0                Sistem membuat    Pesanan memiliki
                                      pesanan setelah   nomor unik dan
                                      pelanggan         snapshot
                                      mengonfirmasi     harga/item/alamat.
                                      checkout.         

  CHECK-08          P1                Pelanggan dapat   Instruksi tersimpan
                                      memilih instruksi pada pesanan dan
                                      pengiriman.       ditampilkan kepada
                                                        pihak operasional.
  --------------------------------------------------------------------------

### 6.6 Pembayaran dan Transaksi

  -------------------------------------------------------------------------------
  ID                Prioritas         Persyaratan          Kriteria penerimaan
  ----------------- ----------------- -------------------- ----------------------
  PAY-01            P0                Sistem menyediakan   Pelanggan diarahkan
                                      pembayaran online    atau menerima
                                      melalui payment      instruksi pembayaran
                                      gateway.             dari gateway yang
                                                           terintegrasi.

  PAY-02            P0                Sistem mencatat      Status minimal:
                                      status pembayaran.   `PENDING`, `PAID`,
                                                           `FAILED`, `EXPIRED`,
                                                           `REFUNDED`, dan
                                                           `PARTIALLY_REFUNDED`
                                                           jika didukung.

  PAY-03            P0                Sistem memverifikasi Callback diverifikasi
                                      callback/webhook     melalui
                                      pembayaran.          signature/token resmi
                                                           gateway sebelum
                                                           diproses.

  PAY-04            P0                Pemrosesan           Callback berulang
                                      pembayaran harus     tidak menggandakan
                                      idempoten.           transaksi atau
                                                           mengubah hasil yang
                                                           sudah final secara
                                                           tidak sah.

  PAY-05            P0                Sistem menghubungkan Setiap transaksi
                                      pembayaran dengan    memiliki referensi
                                      satu pesanan.        pesanan dan identitas
                                                           transaksi gateway.

  PAY-06            P0                Sistem menangani     Pesanan tidak
                                      pembayaran           diteruskan ke restoran
                                      kedaluwarsa/gagal.   sebelum pembayaran
                                                           berhasil, kecuali
                                                           metode pembayaran lain
                                                           secara eksplisit
                                                           diaktifkan.

  PAY-07            P1                Sistem mendukung     Refund tercatat,
                                      refund.              terkait dengan
                                                           transaksi awal, dan
                                                           statusnya dapat
                                                           dipantau
                                                           administrator.

  PAY-08            P1                Administrator dapat  Informasi transaksi
                                      melihat detail       dapat dicari
                                      transaksi.           berdasarkan nomor
                                                           pesanan, pelanggan,
                                                           restoran, dan status.
  -------------------------------------------------------------------------------

### 6.7 Manajemen Pesanan dan Pelacakan

  -----------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria
                                                        penerimaan
  ----------------- ----------------- ----------------- -----------------
  ORDER-01          P0                Pelanggan dapat   Daftar
                                      melihat daftar    menampilkan
                                      dan detail        nomor, tanggal,
                                      pesanan.          restoran, total,
                                                        dan status.

  ORDER-02          P0                Sistem            Status berubah
                                      menyediakan       mengikuti
                                      status pesanan    transisi yang
                                      yang terdefinisi. diizinkan dan
                                                        tercatat dengan
                                                        waktu.

  ORDER-03          P0                Restoran menerima Pesanan baru
                                      notifikasi        muncul pada
                                      pesanan baru.     dashboard
                                                        restoran setelah
                                                        pembayaran sah.

  ORDER-04          P0                Restoran dapat    Tindakan
                                      menerima atau     tercatat;
                                      menolak pesanan.  penolakan
                                                        mewajibkan alasan
                                                        dan memicu proses
                                                        refund bila
                                                        pembayaran telah
                                                        berhasil.

  ORDER-05          P0                Restoran dapat    Status dapat
                                      memperbarui tahap diperbarui sesuai
                                      persiapan.        transisi yang
                                                        diperbolehkan.

  ORDER-06          P0                Pelanggan dapat   Perubahan status
                                      melihat           tampil pada
                                      perkembangan      halaman detail
                                      status pesanan.   pesanan dan
                                                        disertai waktu
                                                        pembaruan.

  ORDER-07          P0                Sistem menyimpan  Setiap perubahan
                                      riwayat perubahan mencatat status
                                      status.           awal, status
                                                        baru, aktor,
                                                        waktu, dan
                                                        catatan bila ada.

  ORDER-08          P0                Pelanggan dapat   Sistem hanya
                                      membatalkan       menerima
                                      pesanan sesuai    pembatalan pada
                                      kebijakan.        status dan
                                                        periode yang
                                                        diizinkan.

  ORDER-09          P1                Sistem mengirim   Notifikasi tidak
                                      notifikasi ketika dikirim berulang
                                      status penting    untuk event yang
                                      berubah.          sama.

  ORDER-10          P1                Pelanggan dapat   Item yang masih
                                      memesan ulang     tersedia
                                      dari riwayat.     dimasukkan
                                                        kembali ke
                                                        keranjang dengan
                                                        harga terkini.
  -----------------------------------------------------------------------

#### 6.7.1 Model Status Pesanan

Status yang direkomendasikan:

1.  `PENDING_PAYMENT` --- menunggu pembayaran.
2.  `PENDING_RESTAURANT` --- pembayaran terkonfirmasi, menunggu respons
    restoran.
3.  `REJECTED` --- ditolak restoran.
4.  `CONFIRMED` --- diterima restoran.
5.  `PREPARING` --- sedang diproses.
6.  `READY_FOR_PICKUP` --- siap diserahkan kepada kurir/pengiriman.
7.  `ON_DELIVERY` --- dalam pengiriman.
8.  `COMPLETED` --- selesai diterima pelanggan.
9.  `CANCELLED` --- dibatalkan.
10. `PAYMENT_EXPIRED` --- pembayaran kedaluwarsa.

Aturan transisi: - `PENDING_PAYMENT` → `PENDING_RESTAURANT` hanya
setelah pembayaran terverifikasi. - `PENDING_PAYMENT` →
`PAYMENT_EXPIRED` jika batas waktu pembayaran terlewati. -
`PENDING_RESTAURANT` → `CONFIRMED` atau `REJECTED`. - `CONFIRMED` →
`PREPARING` → `READY_FOR_PICKUP` → `ON_DELIVERY` → `COMPLETED`. -
Pembatalan hanya dapat dilakukan pada status yang diizinkan oleh
kebijakan. - Status terminal (`COMPLETED`, `CANCELLED`, `REJECTED`,
`PAYMENT_EXPIRED`) tidak dapat diubah sembarangan. Koreksi administratif
harus melalui tindakan khusus dan tercatat. - Status pembayaran dan
status pesanan merupakan dua entitas berbeda. Status pembayaran tidak
boleh disamakan dengan status pemenuhan pesanan.

### 6.8 Dashboard dan Manajemen Restoran

  ------------------------------------------------------------------------
  ID                Prioritas         Persyaratan        Kriteria
                                                         penerimaan
  ----------------- ----------------- ------------------ -----------------
  REST-01           P0                Manajer/staf       Pengguna hanya
                                      restoran dapat     melihat data
                                      login ke           restoran yang
                                      dashboard.         menjadi
                                                         kewenangannya.

  REST-02           P0                Dashboard          Ringkasan
                                      menampilkan        mencakup pesanan
                                      ringkasan pesanan  hari ini, pesanan
                                      dan penjualan.     aktif, dan nilai
                                                         penjualan pada
                                                         periode terpilih.

  REST-03           P0                Restoran dapat     Perubahan profil
                                      memperbarui        disimpan dan
                                      profil.            ditampilkan pada
                                                         halaman publik
                                                         setelah validasi.

  REST-04           P0                Restoran dapat     Kategori dapat
                                      membuat, membaca,  dikelola tanpa
                                      memperbarui, dan   memengaruhi
                                      menghapus kategori pesanan historis.
                                      menu.              

  REST-05           P0                Restoran dapat     Produk memiliki
                                      mengelola produk   nama, deskripsi,
                                      makanan.           harga, gambar,
                                                         kategori, dan
                                                         status
                                                         ketersediaan.

  REST-06           P0                Restoran dapat     Opsi dan harga
                                      mengelola varian   tambahannya
                                      dan add-on.        tampil benar pada
                                                         sisi pelanggan.

  REST-07           P0                Restoran dapat     Produk yang
                                      mengubah           dinonaktifkan
                                      ketersediaan       tidak dapat
                                      produk.            dipesan pada
                                                         checkout
                                                         berikutnya.

  REST-08           P0                Restoran dapat     Informasi item,
                                      melihat daftar dan varian, add-on,
                                      detail pesanan     catatan, alamat,
                                      masuk.             pembayaran, dan
                                                         waktu terlihat.

  REST-09           P0                Restoran dapat     Sistem
                                      menerima/menolak   memvalidasi
                                      pesanan dan        transisi status
                                      memperbarui        dan mencatat
                                      tahapnya.          aktor.

  REST-10           P1                Restoran dapat     Manajer dapat
                                      mengelola akun     mengundang,
                                      staf.              mengaktifkan,
                                                         menonaktifkan,
                                                         dan menetapkan
                                                         peran staf.

  REST-11           P0                Restoran dapat     Laporan dapat
                                      melihat laporan    difilter
                                      penjualan dasar.   berdasarkan
                                                         rentang tanggal
                                                         dan menampilkan
                                                         jumlah pesanan,
                                                         omzet kotor,
                                                         diskon, refund,
                                                         dan nilai bersih
                                                         sesuai definisi.

  REST-12           P1                Restoran dapat     Data yang
                                      mengekspor         diekspor
                                      laporan.           mengikuti filter
                                                         periode dan hak
                                                         akses.
  ------------------------------------------------------------------------

### 6.9 Panel Administrator

  -----------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria
                                                        penerimaan
  ----------------- ----------------- ----------------- -----------------
  ADMIN-01          P0                Administrator     Ringkasan
                                      dapat melihat     menampilkan
                                      ringkasan         jumlah pelanggan,
                                      operasional       restoran aktif,
                                      platform.         pesanan, dan
                                                        nilai transaksi
                                                        pada periode
                                                        terpilih.

  ADMIN-02          P0                Administrator     Administrator
                                      dapat mencari dan dapat melihat
                                      mengelola akun    status akun dan
                                      pelanggan.        melakukan
                                                        tindakan yang
                                                        diizinkan;
                                                        perubahan
                                                        tercatat.

  ADMIN-03          P0                Administrator     Administrator
                                      dapat mengelola   dapat meninjau,
                                      akun restoran.    menyetujui,
                                                        menolak,
                                                        menangguhkan,
                                                        atau mengaktifkan
                                                        restoran.

  ADMIN-04          P0                Administrator     Kategori global
                                      dapat mengelola   dapat dibuat,
                                      kategori makanan  diperbarui,
                                      global.           diurutkan, dan
                                                        dinonaktifkan.

  ADMIN-05          P0                Administrator     Promosi memiliki
                                      dapat membuat dan aturan, periode,
                                      mengelola         kuota, cakupan,
                                      promosi.          dan status
                                                        aktif/nonaktif.

  ADMIN-06          P0                Administrator     Data dapat
                                      dapat memantau    difilter
                                      pesanan dan       berdasarkan
                                      transaksi.        tanggal, status,
                                                        pelanggan,
                                                        restoran, dan
                                                        nomor pesanan.

  ADMIN-07          P1                Administrator     Tindakan refund
                                      dapat memproses   mengikuti hak
                                      atau memantau     akses, alasan,
                                      refund.           dan audit log.

  ADMIN-08          P0                Sistem mencatat   Log menyimpan
                                      audit log         aktor, tindakan,
                                      aktivitas         objek, waktu, dan
                                      penting.          ringkasan
                                                        perubahan.

  ADMIN-09          P1                Administrator     Parameter seperti
                                      dapat mengatur    biaya layanan,
                                      parameter         batas waktu
                                      platform.         pembayaran, dan
                                                        kebijakan
                                                        pembatalan dapat
                                                        dikelola oleh
                                                        peran khusus.
  -----------------------------------------------------------------------

### 6.10 Promosi dan Diskon

  -----------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria
                                                        penerimaan
  ----------------- ----------------- ----------------- -----------------
  PROMO-01          P0                Administrator     Kode unik,
                                      dapat membuat     periode aktif,
                                      kode promo.       dan aturan diskon
                                                        wajib ditentukan.

  PROMO-02          P0                Sistem mendukung  Perhitungan
                                      diskon nominal    sesuai jenis
                                      dan persentase.   diskon dan batas
                                                        maksimum yang
                                                        ditentukan.

  PROMO-03          P0                Sistem            Promo ditolak
                                      memvalidasi       jika syarat tidak
                                      minimum pembelian terpenuhi atau
                                      dan kuota.        kuota habis.

  PROMO-04          P0                Sistem membatasi  Promo dapat
                                      cakupan promo.    berlaku global
                                                        atau untuk
                                                        restoran tertentu
                                                        sesuai
                                                        konfigurasi.

  PROMO-05          P1                Sistem membatasi  Penggunaan
                                      jumlah penggunaan dihitung secara
                                      per pelanggan.    konsisten dan
                                                        tidak dapat
                                                        dilewati melalui
                                                        permintaan
                                                        bersamaan.

  PROMO-06          P0                Sistem menyimpan  Perubahan aturan
                                      snapshot diskon   promo setelah
                                      pada pesanan.     transaksi tidak
                                                        mengubah nilai
                                                        transaksi
                                                        historis.
  -----------------------------------------------------------------------

### 6.11 Notifikasi

  ----------------------------------------------------------------------------
  ID                Prioritas         Persyaratan            Kriteria
                                                             penerimaan
  ----------------- ----------------- ---------------------- -----------------
  NOTIF-01          P0                Restoran menerima      Notifikasi dibuat
                                      pemberitahuan pesanan  setelah
                                      baru.                  pembayaran
                                                             terverifikasi.

  NOTIF-02          P0                Pelanggan menerima     Event status yang
                                      pemberitahuan          relevan
                                      perubahan status       menghasilkan
                                      pesanan.               notifikasi satu
                                                             kali.

  NOTIF-03          P0                Sistem menyediakan     Pengguna dapat
                                      pusat notifikasi dalam melihat
                                      aplikasi.              notifikasi dan
                                                             status sudah
                                                             dibaca/belum
                                                             dibaca.

  NOTIF-04          P1                Sistem mendukung kanal Kanal dapat
                                      email/WhatsApp/push.   diaktifkan
                                                             melalui integrasi
                                                             dan preferensi
                                                             pengguna.

  NOTIF-05          P0                Kegagalan pengiriman   Kegagalan dicatat
                                      notifikasi tidak       dan dapat dicoba
                                      membatalkan transaksi  ulang melalui
                                      utama.                 antrean.
  ----------------------------------------------------------------------------

### 6.12 Redis, Caching, dan Background Jobs

  ---------------------------------------------------------------------------------
  ID                Prioritas         Persyaratan       Kriteria penerimaan
  ----------------- ----------------- ----------------- ---------------------------
  CACHE-01          P0                Sistem            Permintaan berulang dapat
                                      menggunakan Redis dilayani dari cache selama
                                      untuk cache       data masih valid.
                                      daftar/detail     
                                      restoran dan menu 
                                      yang sering       
                                      diakses.          

  CACHE-02          P0                Sistem menghapus  Perubahan profil, menu,
                                      atau memperbarui  harga, atau ketersediaan
                                      cache saat data   tidak terus menampilkan
                                      terkait berubah.  data lama melebihi
                                                        kebijakan cache.

  CACHE-03          P0                Cache memiliki    Data cache kedaluwarsa
                                      TTL yang          otomatis sesuai TTL.
                                      ditetapkan.       

  CACHE-04          P0                Data transaksi    Redis tidak menjadi
                                      utama tetap       satu-satunya penyimpanan
                                      disimpan di       untuk pesanan, pembayaran,
                                      PostgreSQL.       atau saldo transaksi.

  JOB-01            P0                Sistem            Pekerjaan diproses worker
                                      menggunakan       dan status hasilnya dapat
                                      antrean untuk     dipantau.
                                      pekerjaan         
                                      asinkron yang     
                                      tidak perlu       
                                      menghambat        
                                      request utama.    

  JOB-02            P0                Pekerjaan gagal   Retry menggunakan kebijakan
                                      dapat dicoba      backoff dan jumlah
                                      ulang dengan      percobaan maksimum.
                                      batas tertentu.   

  JOB-03            P0                Pekerjaan yang    Administrator/operasional
                                      gagal permanen    dapat mengidentifikasi
                                      masuk ke          pekerjaan yang gagal.
                                      dead-letter queue 
                                      atau mekanisme    
                                      setara.           

  JOB-04            P0                Pekerjaan         Job idempoten atau memiliki
                                      asinkron harus    kunci deduplikasi.
                                      aman terhadap     
                                      pemrosesan        
                                      berulang.         

  JOB-05            P1                Sistem            Request utama tidak
                                      menggunakan       menunggu pekerjaan tersebut
                                      antrean untuk     selesai.
                                      notifikasi,       
                                      pembuatan         
                                      laporan, dan      
                                      tugas terjadwal.  
  ---------------------------------------------------------------------------------

------------------------------------------------------------------------

## 7. Aturan Bisnis Utama

1.  **Satu restoran per pesanan:** seluruh item dalam satu pesanan harus
    berasal dari restoran yang sama.
2.  **Harga historis:** harga produk, varian, add-on, diskon, biaya, dan
    total disimpan sebagai snapshot pada saat checkout.
3.  **Validasi checkout:** harga, ketersediaan, promo, cakupan
    pengiriman, dan total harus dihitung ulang di backend.
4.  **Ketersediaan:** produk yang tidak tersedia tidak dapat dibeli.
    Perubahan ketersediaan setelah checkout tidak mengubah snapshot
    pesanan yang telah dibuat, tetapi dapat memicu penanganan
    operasional jika pesanan belum diterima.
5.  **Pembayaran:** pesanan berbayar hanya dianggap lunas setelah
    konfirmasi gateway yang valid atau rekonsiliasi resmi.
6.  **Konfirmasi restoran:** pesanan yang telah dibayar menunggu
    keputusan restoran. Batas waktu respons harus ditentukan.
7.  **Penolakan restoran:** penolakan wajib memiliki alasan dan memicu
    proses refund sesuai status pembayaran.
8.  **Pembatalan:** kebijakan pembatalan bergantung pada status pesanan
    dan tahap persiapan. Kebijakan final harus ditetapkan oleh pemilik
    produk.
9.  **Promosi:** validasi promo dilakukan di backend; kuota harus tetap
    konsisten pada permintaan bersamaan.
10. **Pengiriman:** tarif dan ketersediaan pengiriman harus diperoleh
    dari konfigurasi atau penyedia pengiriman, bukan dihitung
    berdasarkan asumsi frontend.
11. **Zona waktu:** timestamp disimpan dalam UTC dan ditampilkan sesuai
    zona waktu pengguna/lokasi operasional.
12. **Penghapusan data:** kategori/produk yang pernah dipakai pada
    transaksi historis sebaiknya dinonaktifkan/diarsipkan, bukan dihapus
    permanen.
13. **Konsistensi status:** status pesanan dan status pembayaran
    dikelola terpisah.
14. **Audit:** tindakan administratif dan perubahan status penting harus
    dapat ditelusuri.

------------------------------------------------------------------------

## 8. Kebutuhan Data dan Entitas Utama

Daftar berikut merupakan rancangan konseptual, bukan skema database
final.

  -----------------------------------------------------------------------
  Entitas                 Atribut penting         Relasi utama
  ----------------------- ----------------------- -----------------------
  User                    id, name, email, phone, Memiliki alamat,
                          password_hash, role,    pesanan, notifikasi
                          status                  

  CustomerAddress         id, user_id, label,     Milik User
                          recipient, phone,       
                          address, notes,         
                          coordinates             

  Restaurant              id, owner_id, name,     Memiliki
                          description, address,   kategori/menu/pesanan
                          coordinates,            
                          opening_hours, status,  
                          rating                  

  RestaurantStaff         id, restaurant_id,      Menghubungkan User dan
                          user_id, role, status   Restaurant

  FoodCategory            id, name, slug, status  Kategori global atau
                                                  kategori restoran
                                                  sesuai keputusan desain

  MenuCategory            id, restaurant_id,      Memiliki MenuItem
                          name, sort_order,       
                          status                  

  MenuItem                id, restaurant_id,      Memiliki variant/add-on
                          category_id, name,      
                          description,            
                          base_price, image,      
                          availability            

  MenuVariant             id, menu_item_id, name, Milik MenuItem
                          price_adjustment,       
                          status                  

  MenuAddonGroup          id, menu_item_id, name, Memiliki MenuAddon
                          min_select, max_select  

  MenuAddon               id, group_id, name,     Milik MenuAddonGroup
                          price, status           

  Cart                    id, customer_id,        Memiliki CartItem
                          restaurant_id,          
                          updated_at              

  CartItem                id, cart_id,            Milik Cart
                          menu_item_id, quantity, 
                          note, selected_options  

  Order                   id, order_number,       Memiliki OrderItem dan
                          customer_id,            Payment
                          restaurant_id, status,  
                          payment_status, totals, 
                          address_snapshot        

  OrderItem               id, order_id,           Milik Order
                          menu_item_snapshot,     
                          quantity, unit_price,   
                          note, line_total        

  OrderItemOption         id, order_item_id,      Milik OrderItem
                          option_snapshot, price  

  OrderStatusHistory      id, order_id,           Milik Order
                          from_status, to_status, 
                          actor_id, note,         
                          created_at              

  Payment                 id, order_id, provider, Milik Order
                          provider_reference,     
                          amount, status, paid_at 

  Refund                  id, payment_id, amount, Milik Payment
                          status, reason,         
                          provider_reference      

  Promotion               id, code, type, value,  Digunakan pada Order
                          rules, quota, start_at, 
                          end_at, status          

  PromotionUsage          id, promotion_id,       Menghubungkan promo dan
                          user_id, order_id,      transaksi
                          discount_amount         

  Notification            id, user_id, type,      Milik User
                          payload, read_at,       
                          created_at              

  AuditLog                id, actor_id, action,   Mencatat aktivitas
                          entity_type, entity_id, 
                          before, after,          
                          created_at              

  BackgroundJob           id, job_type,           Dikelola worker
                          payload_reference,      
                          status, attempts,       
                          available_at            
  -----------------------------------------------------------------------

### 8.1 Prinsip Data Transaksi

-   `OrderItem` menyimpan snapshot nama produk, varian, add-on, harga
    satuan, dan catatan.
-   `Order` menyimpan snapshot alamat, rincian biaya, diskon, serta
    total.
-   Perubahan pada menu atau alamat pelanggan tidak boleh mengubah
    pesanan yang telah dibuat.
-   Nilai uang menggunakan tipe numerik presisi tetap, bukan floating
    point.
-   Gunakan foreign key, unique constraint, dan transaksi database untuk
    menjaga integritas.

------------------------------------------------------------------------

## 9. Kebutuhan API Fungsional

API menggunakan pola REST/JSON sebagai pendekatan awal. Penamaan
endpoint final dapat disesuaikan dengan konvensi backend.

  --------------------------------------------------------------------------------------------
  Area                    Contoh endpoint                              Fungsi
  ----------------------- -------------------------------------------- -----------------------
  Auth                    `POST /api/auth/register`                    Registrasi

  Auth                    `POST /api/auth/login`                       Login

  Auth                    `POST /api/auth/refresh`                     Memperbarui token/sesi

  Profile                 `GET /api/me`                                Profil pengguna

  Address                 `GET/POST /api/addresses`                    Daftar/tambah alamat

  Address                 `PATCH/DELETE /api/addresses/{id}`           Ubah/hapus alamat

  Discovery               `GET /api/restaurants`                       Pencarian dan filter
                                                                       restoran

  Restaurant              `GET /api/restaurants/{id}`                  Detail restoran

  Menu                    `GET /api/restaurants/{id}/menu`             Daftar menu

  Cart                    `GET /api/cart`                              Melihat keranjang

  Cart                    `POST /api/cart/items`                       Menambahkan item

  Cart                    `PATCH /api/cart/items/{id}`                 Mengubah item

  Cart                    `DELETE /api/cart/items/{id}`                Menghapus item

  Checkout                `POST /api/checkout/preview`                 Validasi dan simulasi
                                                                       total

  Order                   `POST /api/orders`                           Membuat pesanan

  Order                   `GET /api/orders`                            Riwayat pesanan

  Order                   `GET /api/orders/{id}`                       Detail/status pesanan

  Order                   `POST /api/orders/{id}/cancel`               Mengajukan pembatalan

  Payment                 `POST /api/payments`                         Memulai pembayaran

  Payment                 `POST /api/payments/webhook/{provider}`      Menerima callback
                                                                       gateway

  Restaurant              `GET /api/restaurant/orders`                 Pesanan masuk restoran

  Restaurant              `PATCH /api/restaurant/orders/{id}/status`   Memperbarui status

  Restaurant              CRUD `/api/restaurant/menu-items`            Mengelola produk

  Restaurant              `GET /api/restaurant/reports/sales`          Laporan penjualan

  Admin                   `/api/admin/restaurants`                     Mengelola restoran

  Admin                   `/api/admin/users`                           Mengelola pengguna

  Admin                   `/api/admin/promotions`                      Mengelola promosi

  Admin                   `/api/admin/transactions`                    Memantau transaksi
  --------------------------------------------------------------------------------------------

### 9.1 Ketentuan API

-   Endpoint daftar mendukung pagination, sorting, dan filter yang
    relevan.
-   Endpoint perubahan data melakukan validasi di backend.
-   Endpoint pembuatan pesanan dan pembayaran mendukung idempotency key.
-   Webhook pembayaran memvalidasi signature dan menyimpan event untuk
    audit.
-   Respons error menggunakan struktur konsisten, kode error, dan pesan
    yang tidak membocorkan informasi sensitif.
-   Endpoint admin dan restoran menerapkan otorisasi berbasis peran
    serta kepemilikan data.

------------------------------------------------------------------------

## 10. Kebutuhan Nonfungsional Pendukung

Walaupun PRD ini berfokus pada fungsi, kebutuhan berikut memengaruhi
rancangan fungsional:

### 10.1 Keamanan

-   Kata sandi disimpan menggunakan algoritma hashing yang sesuai.
-   Token/sesi dikelola dengan aman dan memiliki masa berlaku.
-   Validasi input dilakukan di frontend dan backend.
-   Proteksi terhadap SQL injection, XSS, CSRF (sesuai mekanisme
    autentikasi), dan penyalahgunaan endpoint.
-   Informasi pembayaran sensitif tidak disimpan oleh FoodOrder.
-   Rahasia aplikasi disimpan melalui environment/secrets, bukan di
    repository.

### 10.2 Kinerja dan Skalabilitas

-   Endpoint pencarian dan daftar menu mendukung pagination.
-   Cache Redis memiliki TTL dan strategi invalidasi.
-   Cache bersifat optimasi; PostgreSQL tetap sumber kebenaran.
-   Pekerjaan berat/asinkron diproses melalui worker.
-   Operasi checkout dan perubahan status menggunakan transaksi serta
    kontrol konkurensi yang tepat.

### 10.3 Ketersediaan dan Pemulihan

-   Kegagalan Redis tidak boleh menyebabkan kehilangan data transaksi.
-   Jika cache tidak tersedia, sistem dapat melakukan fallback ke
    PostgreSQL sesuai batas kapasitas.
-   Pekerjaan antrean yang gagal dapat dicoba ulang dan dipantau.
-   Backup dan prosedur pemulihan PostgreSQL harus disiapkan sebelum
    produksi.

### 10.4 Observabilitas

-   Log terstruktur untuk request, error, pembayaran, perubahan status,
    dan worker.
-   Metrik antrean: jumlah tertunda, waktu tunggu, tingkat kegagalan,
    dan retry.
-   Monitoring kesehatan aplikasi, PostgreSQL, dan Redis.
-   Data pribadi dan kredensial tidak boleh ditulis ke log secara
    terbuka.

------------------------------------------------------------------------

## 11. Arsitektur Fungsional Tingkat Tinggi

``` text
React.js + TypeScript + Bootstrap
                |
                v
       Spring Boot REST API
                |
      +---------+----------+
      |                    |
      v                    v
  PostgreSQL             Redis
  - Users                - Cache restoran/menu
  - Restaurants          - Queue / job broker
  - Menus
  - Orders
  - Payments
  - Promotions
      |
      v
 External Services
 - Payment Gateway
 - Delivery Provider (opsional sesuai keputusan MVP)
 - Email/WhatsApp/Push Provider (opsional)
```

**Pembagian tanggung jawab:** - **React:** antarmuka pelanggan,
restoran, dan administrator; validasi pengalaman pengguna; konsumsi REST
API. - **Spring Boot:** autentikasi, otorisasi, aturan bisnis, kalkulasi
checkout, manajemen pesanan, integrasi eksternal. - **PostgreSQL:**
penyimpanan persisten dan konsistensi data. - **Redis:** cache dan
antrean pekerjaan sesuai konfigurasi. - **Docker Compose:** menjalankan
layanan aplikasi dan dependensinya pada lingkungan pengembangan/staging.

Catatan: Redis Queue memerlukan mekanisme worker dan pola antrean yang
dipilih secara eksplisit. Pilihan implementasi dapat berupa Spring Data
Redis dengan pola antrean yang dirancang, atau integrasi antrean lain
yang sesuai. Jangan menganggap Redis otomatis menyediakan seluruh
perilaku message broker tanpa konfigurasi dan desain.

------------------------------------------------------------------------

## 12. Rencana Rilis Bertahap

### Fase 1 --- Fondasi dan Discovery

-   Autentikasi dan role.
-   Profil pelanggan dan alamat.
-   Profil restoran.
-   Pencarian restoran.
-   Kategori dan tampilan menu.

**Kriteria selesai:** pengguna dapat menemukan restoran dan melihat menu
yang tersedia.

### Fase 2 --- Keranjang, Checkout, dan Pembayaran

-   Keranjang satu restoran.
-   Varian/add-on dan catatan item.
-   Perhitungan biaya.
-   Validasi alamat dan cakupan layanan.
-   Integrasi payment gateway.
-   Pembuatan pesanan dan webhook.

**Kriteria selesai:** pelanggan dapat membuat pesanan dan pembayaran
tercatat secara konsisten.

### Fase 3 --- Operasional Restoran dan Pelacakan

-   Dashboard pesanan restoran.
-   Terima/tolak pesanan.
-   Pembaruan status.
-   Riwayat pesanan pelanggan.
-   Notifikasi status.

**Kriteria selesai:** restoran dapat memproses pesanan sampai selesai
dan pelanggan dapat melacaknya.

### Fase 4 --- Administrasi, Promosi, dan Laporan

-   Panel admin.
-   Pengelolaan restoran/pelanggan/kategori.
-   Promosi dan diskon.
-   Pemantauan transaksi.
-   Laporan penjualan.

**Kriteria selesai:** administrator dapat mengelola operasi platform dan
restoran dapat melihat laporan dasar.

### Fase 5 --- Optimasi dan Hardening

-   Redis caching dan invalidasi.
-   Worker dan retry pekerjaan.
-   Audit log.
-   Monitoring dan backup.
-   Pengujian beban, keamanan, dan pemulihan.

**Kriteria selesai:** sistem siap diuji untuk operasional terbatas
dengan pemantauan yang memadai.

------------------------------------------------------------------------

## 13. Skenario Uji Penerimaan End-to-End

1.  **Pemesanan berhasil:** pelanggan memilih restoran, menambahkan
    produk dengan varian/add-on, checkout, membayar, restoran menerima,
    menyiapkan, dan menyelesaikan pesanan.
2.  **Restoran tidak melayani alamat:** pelanggan tidak dapat
    melanjutkan checkout dan memperoleh alasan yang jelas.
3.  **Produk habis saat checkout:** backend menolak item yang tidak
    tersedia dan meminta pelanggan memperbarui keranjang.
4.  **Harga berubah:** sistem menampilkan total terbaru dan meminta
    persetujuan sebelum pesanan dibuat.
5.  **Pembayaran gagal:** pesanan tidak masuk ke daftar pesanan aktif
    restoran.
6.  **Webhook berulang:** satu pembayaran tidak menghasilkan transaksi
    ganda.
7.  **Restoran menolak pesanan:** alasan penolakan tercatat dan refund
    diproses sesuai status pembayaran.
8.  **Pembatalan pelanggan:** sistem hanya menerima pembatalan yang
    memenuhi kebijakan.
9.  **Akses lintas restoran:** staf restoran A tidak dapat membaca atau
    mengubah pesanan restoran B.
10. **Akses lintas pelanggan:** pelanggan A tidak dapat membaca detail
    pesanan pelanggan B.
11. **Promo habis kuota:** penggunaan bersamaan tidak menyebabkan kuota
    terlampaui.
12. **Cache invalidation:** perubahan harga/ketersediaan tampil sesuai
    kebijakan cache.
13. **Redis tidak tersedia:** data transaksi tetap aman dan sistem
    menangani kegagalan cache/queue secara terkendali.
14. **Worker gagal:** pekerjaan dicoba ulang, lalu masuk mekanisme
    dead-letter jika batas retry tercapai.
15. **Riwayat transaksi:** perubahan menu atau alamat setelah transaksi
    tidak mengubah rincian pesanan lama.

------------------------------------------------------------------------

## 14. Risiko dan Ketergantungan

  -------------------------------------------------------------------------
  Risiko/ketergantungan   Dampak                    Mitigasi/keputusan yang
                                                    diperlukan
  ----------------------- ------------------------- -----------------------
  Payment gateway belum   Checkout dan webhook      Tentukan provider,
  dipilih                 belum dapat difinalisasi  metode pembayaran,
                                                    biaya, refund, dan
                                                    dokumentasi integrasi

  Penyedia pengiriman     Ongkir, cakupan, dan      Tentukan mitra atau
  belum ditentukan        status pengiriman belum   prosedur pengiriman
                          pasti                     internal

  Aturan                  Sengketa pelanggan dan    Tetapkan matriks
  pembatalan/refund belum restoran                  pembatalan berdasarkan
  jelas                                             status dan waktu

  Model cakupan layanan   Pencarian restoran dan    Pilih radius, polygon,
  belum ditentukan        validasi alamat tidak     kode pos, atau API
                          akurat                    geocoding/delivery

  Status pesanan tidak    Pelanggan menerima        Gunakan state machine
  konsisten               informasi keliru          dan audit history

  Cache tidak             Harga/menu lama           Tetapkan TTL dan
  terinvalidasi           ditampilkan               invalidasi berbasis
                                                    event

  Callback pembayaran     Risiko transaksi tidak    Verifikasi signature,
  palsu/berulang          sah                       idempotensi, dan
                                                    rekonsiliasi

  Pengelolaan hak akses   Kebocoran data            Terapkan otorisasi
  lemah                   antarrestoran/pelanggan   backend dan pengujian
                                                    akses negatif
  -------------------------------------------------------------------------

------------------------------------------------------------------------

## 15. Pertanyaan Terbuka Sebelum Implementasi

Keputusan berikut perlu dikonfirmasi pemilik produk:

1.  Apakah pengiriman dilakukan oleh kurir internal, mitra eksternal,
    atau diambil sendiri?
2.  Payment gateway apa yang akan digunakan dan metode pembayaran apa
    saja yang didukung?
3.  Apakah satu restoran dapat memiliki beberapa cabang pada fase awal?
4.  Bagaimana cakupan pengiriman ditentukan: radius, area/polygon, kode
    pos, atau integrasi provider?
5.  Berapa lama restoran diberi waktu untuk menerima pesanan sebelum
    kedaluwarsa/otomatis dibatalkan?
6.  Pada status apa pelanggan boleh membatalkan pesanan?
7.  Apakah rating diberikan untuk restoran, produk, atau keduanya?
8.  Apakah promosi dibiayai platform, restoran, atau keduanya?
9.  Apakah biaya layanan, pajak, dan ongkos kirim dihitung terpisah?
10. Apakah notifikasi WhatsApp/email wajib pada MVP atau cukup
    notifikasi dalam aplikasi?

------------------------------------------------------------------------

## 16. Definisi Selesai (Definition of Done) MVP

MVP dapat dinyatakan selesai ketika:

-   Seluruh persyaratan P0 pada autentikasi, discovery, menu, keranjang,
    checkout, pembayaran, pesanan, dashboard restoran, admin, promosi,
    notifikasi, dan Redis/worker telah diimplementasikan atau memiliki
    keputusan eksplisit untuk dikecualikan.
-   Seluruh skenario uji penerimaan kritis lulus.
-   Validasi hak akses diuji untuk pelanggan, staf restoran, manajer
    restoran, dan administrator.
-   Alur pembayaran diuji pada lingkungan sandbox payment gateway,
    termasuk callback sukses, gagal, kedaluwarsa, dan callback berulang.
-   Perubahan status pesanan dan pembayaran tercatat serta konsisten.
-   Tidak ada data transaksi utama yang hanya tersimpan di Redis.
-   Prosedur backup, logging, monitoring, dan penanganan job gagal
    tersedia.
-   Dokumentasi konfigurasi environment dan cara menjalankan aplikasi
    melalui Docker Compose tersedia.

------------------------------------------------------------------------

## 17. Glosarium

  -----------------------------------------------------------------------
  Istilah                             Definisi
  ----------------------------------- -----------------------------------
  Add-on                              Tambahan pada produk, misalnya
                                      topping atau ekstra lauk

  Cart/Keranjang                      Kumpulan item yang belum
                                      dikonfirmasi menjadi pesanan

  Checkout                            Proses validasi akhir dan
                                      konfirmasi pesanan

  Payment Gateway                     Penyedia layanan pemrosesan
                                      pembayaran

  Webhook                             Notifikasi server-ke-server dari
                                      layanan eksternal tentang suatu
                                      peristiwa

  Idempotensi                         Sifat operasi yang jika diproses
                                      berulang tidak menghasilkan efek
                                      ganda

  TTL                                 Time To Live, batas waktu data
                                      disimpan di cache

  Dead-letter queue                   Tempat penampungan pekerjaan yang
                                      gagal diproses setelah batas retry

  Snapshot transaksi                  Salinan nilai/informasi saat
                                      transaksi dibuat agar histori tidak
                                      berubah

  RBAC                                Role-Based Access Control,
                                      pembatasan akses berdasarkan peran
  -----------------------------------------------------------------------

------------------------------------------------------------------------

**Akhir dokumen --- FoodOrder PRD v1.0**
