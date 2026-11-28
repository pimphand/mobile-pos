# Audit UI/UX RYUX — POS Kasir

## Konteks dan cakupan

Aplikasi Android untuk kasir toko. Alur kerja utama adalah masuk, membuka shift, memilih barang, meninjau keranjang, menerima uang tunai, lalu menerbitkan struk. Riwayat, sinkronisasi, pengaturan, dan printer mendukung pekerjaan tersebut. Audit mencakup tujuh layar dengan UI, rute pengalihan dan navigator, serta panel produk, pelanggan, pesanan tertahan, pembayaran, struk, dan printer.

Sumber observasi adalah kode dalam `app/`, `src/components/`, dan `global.css`. Arah produk berasal dari `README.md`, `../docs/REACT_NATIVE_ANDROID.md` dan `../docs/MOBILE_POS_CART_PAYMENT.md`. Beberapa catatan status pada dokumen mendahului implementasi. Perilaku saat ini diambil dari kode. RYUX MCP tidak tersedia. Pengamatan berikut berasal dari inspeksi statis. Perangkat yang dipakai kasir, kepadatan katalog sebenarnya, dan tingkat kesulitan alur di toko belum diketahui.

Kriteria perbaikan adalah menemukan tindakan utama dengan cepat, menjaga total transaksi mudah terlihat, memberi jalur keluar dan pemulihan yang jelas, serta membuat kontrol lebih mudah dibaca dan disentuh.

## Temuan dan perbaikan

| Prioritas | Lokasi | Observasi dan dampak | Perbaikan |
| --- | --- | --- | --- |
| Tinggi | Keranjang dan pembayaran | Tombol tambah/kurang berukuran 32 dp. Total keranjang ikut bergulir. Pembayaran tidak memiliki pengguliran sehingga nominal dan tindakan dapat terdesak keyboard. | Target kontrol kuantitas menjadi minimal 44 dp, dengan nama barang dan status stok untuk pembaca layar. Total keranjang berada di atas tombol checkout. Pembayaran memiliki isi yang dapat digulir dan tombol tetap. |
| Tinggi | Sheet, dialog, pilih varian | Panel mengandalkan ketukan latar atau tombol kembali sistem. Daftar varian panjang dan dialog bergantung pada ruang yang tersedia. | Tombol Tutup yang terlihat, penataan untuk keyboard, dan pengguliran daftar atau dialog. Penutupan ditahan selama pengiriman pembayaran dan perubahan kata sandi. |
| Sedang | Kasir, ponsel/tablet | Lebar kartu dihitung dari jendela sehingga rail dan inset dapat membuat total lebar kartu melebihi area katalog. | Ukur area di dalam safe area. Pertahankan grid dua, tiga, atau empat kolom sesuai breakpoint yang sudah ada. |
| Sedang | Masuk, Shift, Pengaturan, Pelanggan | Sebagian input mengandalkan placeholder atau label visual terpisah. Tombol Next di nama pengguna belum memindahkan fokus. | Label aksesibilitas dan label yang tetap terlihat pada formulir pelanggan dan pengaturan, autofill login, dan fokus ke kata sandi. Kesalahan utama diberi semantik alert. |
| Sedang | Katalog, Riwayat, Sinkron | Pencarian yang tidak cocok mengharuskan penghapusan manual. Riwayat selalu menampilkan Coba lagi. Sinkron bisa menampilkan pesan kosong bersamaan dengan galat. | Hapus pencarian dari hasil kosong, tampilkan Coba lagi ketika pemuatan riwayat gagal, dan sediakan pemuatan ulang ketika daftar sinkron gagal. |
| Sedang | Semua layar | Palet netral memberi pemisahan rendah antara tindakan utama dan permukaan. Token merah lama kurang kontras sebagai teks pada permukaan terang. | Pakai aksen hijau kebiruan pada tindakan, permukaan yang lebih jelas, token merah dengan kontras lebih tinggi, serta tampilkan nominal dengan angka tabular pada bagian yang disunting. |

## Keputusan desain

Saya memilih perapian lintas layar di atas pola yang sudah dipakai. Alternatifnya adalah mengatur ulang navigasi dan memecah transaksi menjadi langkah baru. Dokumentasi dan kode sama-sama menempatkan kasir, riwayat, sinkron, serta pengaturan sebagai tujuan utama. Mempertahankan struktur ini mengurangi perubahan pada urutan kerja dan membatasi risiko pada transaksi. Bukti dari kode cukup untuk lokasi masalah, tetapi bukti perilaku pengguna masih tipis. Aksen hijau kebiruan adalah keputusan visual karena proyek tidak memiliki `DESIGN.md` atau acuan merek terpisah.

## Pengujian browser lokal

Playwright menjalankan Chrome headless terhadap Expo di localhost pada viewport 320, 390, dan 1280 px. Pada ketiga ukuran, membuka /pos tanpa sesi mengarah ke /login. Tombol Masuk awalnya nonaktif, Enter dari Username memindahkan fokus ke Password, dan tombol aktif setelah kedua kolom diisi. Pengiriman data uji menampilkan galat, mempertahankan isian, dan menghapus pesan setelah isian diubah. Tidak ada overflow horizontal atau galat JavaScript yang tidak tertangani. Browser melaporkan cross-origin isolation aktif. Tangkapan tiga viewport diperiksa untuk tata letak dan fokus.

Uji awal mencatat nol permintaan autentikasi karena modul SecureStore web tidak menyediakan fungsi penyimpanan. Setelah sesi web dialihkan ke memori halaman, uji ulang Chrome pada 390 px mencapai endpoint autentikasi. Server menolak pasangan pertama dengan HTTP 401 dan menerima pasangan kedua dengan HTTP 200. Browser berpindah ke /pos. Checkout belum dijalankan dan tidak ada transaksi yang dikirim.

## Ikon tombol dan navigasi

Tombol tindakan dan tab memakai pustaka Feather dari Expo. Ikon mengikuti warna teks varian tombol dan disembunyikan dari nama aksesibel. Ikon dibuat konsisten menurut tindakan, seperti panah kiri untuk kembali, panah melingkar untuk sinkronisasi, dan printer untuk cetak. Chrome memverifikasi ikon Masuk dan keempat tab setelah login, warna tombol, nama aksesibel, dan lebar 320, 390, serta 1280 px. Verifikasi seluruh tombol di perangkat native masih tertunda.

## Bahasa dan tema

Bahasa Indonesia menjadi default. Pengaturan menyediakan Hijau Toska sebagai tema awal, Biru Laut, Pasir Hangat, dan Malam. Pilihan bahasa dan tema disimpan lokal. Palet memakai token bersama untuk layar, navigasi, bilah status, dan panel modal.

Chrome dengan locale en-US membuka login dalam Bahasa Indonesia. Uji pada 390 px memeriksa keempat palet, indikator pilihan, serta warna panel setelah memilih Malam. Pilihan English dan Malam kembali setelah reload. Layar Pengaturan tema Malam diperiksa tanpa overflow horizontal pada 320, 390, dan 1280 px. Kontras teks utama, teks sekunder, teks tombol utama, dan batas input lulus pemeriksaan numerik pada keempat palet. Perangkat Android belum diuji.

## Navigasi potret dan lanskap

Tab berada di bawah pada potret dan di kiri pada lanskap dengan lebar minimal 600 dp. Warna latar, bobot label, dan status aksesibilitas menandai tab aktif. Panel pilihan berada di kanan pada tata letak lanskap yang sama. Grid Kasir menghitung kolom dari lebar area setelah navigasi dan inset. Pengaturan, Shift, dan layar lain yang memakai Screen membatasi lebar konten di layar besar.

Pengaturan diuji di Chrome pada 320×568, 390×844, 740×360, 844×390, 768×1024, dan 1100×700. Empat tab tetap terjangkau, tab aktif bertahan saat ukuran berubah, dan tidak ada overflow horizontal. Lavender dan Hutan Gelap dipilih dari panel lanskap. Pemeriksaan kontras mencakup semua enam palet. Rotasi fisik Android/iOS dan alur checkout belum diuji.

Sidebar lanskap dapat ditutup lewat tombol chevron. Saat tertutup, hanya tombol buka yang terlihat dan area layar bertambah 43 px. Chrome memverifikasi tutup dengan keyboard, buka dengan klik, fokus pada tombol, tab aktif saat dibuka kembali, dan kembalinya navigasi bawah saat viewport kembali ke potret. Ukuran lanskap yang diuji adalah 740×360 dan 1100×700. Perangkat fisik belum diuji.

## Detail

| Area | Status yang teramati dalam kode | Uji interaksi yang masih diperlukan |
| --- | --- | --- |
| Masuk dan shift | Formulir, data sedang dikirim, kesalahan kredensial/jaringan, shift terbuka/tertutup, dialog tutup | Fokus Next, keyboard angka, pembaca layar, dan pemulihan saat server gagal |
| Katalog, pelanggan, dan pesanan tertahan | Katalog, kosong, gagal, stok habis, pelanggan kosong, hold gagal | Pencarian cepat berturut-turut, nama panjang, varian banyak, buka dan pulihkan pesanan |
| Keranjang, pembayaran, dan struk | Kuantitas dan stok, total, nominal kurang, pengiriman, struk, galat cetak | Checkout tunai lengkap, pembayaran kurang, tutup panel dengan keyboard terbuka, cetak Bluetooth |
| Riwayat dan detail | Memuat, kosong, gagal, larangan akses, detail, refund/cancel | Filter dan pagination, buka detail lewat tautan, pemulihan permintaan, konfirmasi aksi sesuai izin |
| Sinkron dan pengaturan | Antrean kosong, offline, gagal, tertunda, ganti kata sandi, pilihan printer | Putus dan pulihkan koneksi pada lingkungan uji, cek status pengiriman ulang, TalkBack |

Pengujian pengguna yang diusulkan adalah meminta kasir menjalankan satu transaksi tunai dengan varian dan uang lebih, lalu memulihkan kasus nominal kurang, katalog tidak menemukan barang, dan koneksi terputus pada lingkungan uji. Amati tindakan yang dicari berulang, total yang terlewat, dan apakah pengguna bisa kembali ke tahap sebelumnya. Jika kontrol tetap tertutup keyboard atau total sulit ditemukan saat konten panjang, tata letak panel perlu ditinjau kembali.

```text
PRODUCT        PASS · Tujuan dan lingkup mengikuti dokumentasi dan rute aktual · evidence Thin untuk perilaku pengguna · Analisis, Build, Critique, QA; referensi pengetahuan product, ux, ui, content, responsive, accessibility, design-system, frontend, forms, interaction, edge-cases, imagery, unslop
UX             NOT VERIFIED · Target utama dan aksi pemulihan tersedia dalam kode, penyelesaian pada perangkat belum dijalankan · no pricing
CONTENT        PASS · Label baru tersedia dalam ID dan EN, tanpa aturan bisnis baru · open rules on screen none introduced
UI             NOT VERIFIED · UI kasir dengan aksen hijau kebiruan dan nominal tabular; arah visual alternatif dilewati karena perubahan berupa perapian komponen yang ada; tanpa aset baru
DESIGN SYSTEM  PASS · Button, Input, Select, Sheet, Dialog dan token yang sudah ada dipakai kembali · tidak menggambar ikon atau menambah pustaka
ACCESSIBILITY  NOT VERIFIED · Token teks yang diukur 5,94:1–18,80:1 dan batas input 3,19:1–4,43:1; TalkBack, fokus, ukuran teks maksimum, dan reduced motion belum diuji
RESPONSIVE     NOT VERIFIED · Pengukuran lebar katalog dan pengguliran panel diimplementasikan; ponsel/tablet belum dirender
EDGE CASES     NOT VERIFIED · Matriks di atas mencatat status dari kode; kegagalan server, transaksi offline, dan perangkat printer belum diuji end-to-end
CODE QUALITY   PASS · Typecheck, 44 tes Jest, dan bundel Android lulus; lint 0 error dan 1 warning lama pada src/api/client.ts
VISUAL QA      NOT VERIFIED · Login dirender di Chrome pada 320, 390, dan 1280 px. Uji login ulang pada 390 px mencapai /pos. Alur checkout dan layar lain belum diuji secara visual, perangkat Android tidak tersedia, dan CLI RYUX lokal tidak tersedia untuk pemindaian.
UNSLOP         PASS · Tidak ada data contoh, klaim, atau dekorasi baru; elemen baru membantu mengoperasikan dan memulihkan alur
FINAL          NOT VERIFIED
```
