# mobile/ — Aplikasi POS Android (React Native + Expo)

Kerangka aplikasi Android untuk backend `../apiPos`. Rencana lengkap, keputusan desain, dan
kontrak API ada di [`../docs/REACT_NATIVE_ANDROID.md`](../docs/REACT_NATIVE_ANDROID.md).
Spesifikasi komponen cart sheet dan payment sheet ada di
[`../docs/MOBILE_POS_CART_PAYMENT.md`](../docs/MOBILE_POS_CART_PAYMENT.md).

## Prasyarat

- Node.js 22+
- JDK 17 + Android SDK (hanya untuk build lokal / `expo prebuild`)
- Aplikasi Expo Go atau emulator Android

## Menjalankan

```bash
cd mobile
npm ci
cp .env.example .env.local   # lalu sesuaikan EXPO_PUBLIC_API_BASE_URL
npm start
```

`EXPO_PUBLIC_API_BASE_URL` divalidasi oleh `app.config.ts`: wajib absolut, berakhir dengan `/api`,
dan build production menolak `http://` maupun host placeholder. Tanpa env ini, perintah Expo
gagal dengan pesan yang jelas.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm start` | Metro + Expo dev server |
| `npm run android` | Buka di emulator/perangkat Android |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run export` | Bundel JS Android (tanpa Android SDK) |

## Struktur

```
app/                 # rute expo-router (file-based)
  _layout.tsx        # provider i18n + Stack
  index.tsx          # redirect ke /pos
  login.tsx          # form masuk (belum memanggil API)
  shift.tsx          # buka shift (stack penuh, di luar shell bertab)
  (app)/             # shell bertab
    _layout.tsx      # Tabs + tab bar adaptif (bottom tabs / rail)
    pos.tsx  sync.tsx  settings.tsx
    sales/index.tsx  sales/[id].tsx  sales/_layout.tsx
src/
  api/               # client axios (refresh single-flight) + auth/sales
  auth/              # tokenStore (SecureStore) + refreshCoordinator
  components/ui/     # primitif shadcn-style (Text, Button, Input, Card, Sheet, Dialog, ...)
  components/layout/ # Screen, PageHeader, EmptyState, InfoRow, AdaptiveTabBar
  components/pos/    # ProductCard, CartSheet, PaymentSheet, ReceiptDialog, ShiftStatusBar
  config/env.ts      # API base URL dari app config
  hooks/             # useBreakpoint (compact <600, medium 600–839, expanded >=840 dp)
  i18n/              # katalog id/en + useI18n (deteksi locale perangkat)
  lib/utils.ts       # cn(), formatIDR()
  storage/           # SQLite sale_queue + cache_meta, cache katalog/settings/shift
  stores/auth.ts     # Zustand: login, restore, offline session, logout
  stores/sync.ts     # antrean offline, backoff, retry, sinkron saat koneksi pulih
global.css           # token shadcn sebagai CSS variable
tailwind.config.js   # pemetaan token ke utilitas NativeWind
```

## Status

F1 (shell) selesai kecuali verifikasi perangkat: `tsc --noEmit` 0 dan bundel Android terbentuk,
tetapi build release belum dipasang dan baseline ukuran/cold start belum diukur karena mesin
pengembangan ini tidak memiliki Android SDK.

F2 (auth) selesai di kode: login nyata, refresh token + `device_id` di SecureStore, restore sesi
saat aplikasi dibuka, refresh single-flight dengan pembatalan saat logout, dan logout yang
mencabut token server. Unit test refresh lulus; uji "login → kill app → buka lagi" belum bisa
dijalankan tanpa perangkat/emulator.

F3 (POS tunai) selesai di kode: gate shift (buka shift + cek ulang saat layar difokuskan),
katalog aktif dengan pencarian dan pemilih varian/SKU, keranjang dengan batas stok, pajak dari
`GET /v1/settings`, pembayaran tunai, dan struk layar mengikuti format nota toko. Perhitungan
keranjang punya unit test; alur bayar sungguhan belum diuji tanpa server/perangkat.

F4 (scan, pelanggan, diskon, hold) selesai di kode: scan barcode kamera dengan input manual dan
normalisasi UPC-A/EAN-13, pencarian + pembuatan pelanggan cepat, diskon nominal keranjang dan
pajak yang bisa disunting, serta hold/restore maksimal 10 pesanan per store+user. Hold disimpan
di AsyncStorage dengan snapshot penuh, stok divalidasi ulang saat restore, dan restore
menggabungkan baris SKU yang sama lewat key keranjang. Unit test mencakup perhitungan diskon,
scope key, parsing snapshot, normalisasi barcode, dan pemangkasan stok. Scan kamera, pelanggan,
dan hold belum diuji pada perangkat/server nyata karena tidak ada emulator Android di mesin ini.

F5 (riwayat & refund) selesai di kode: daftar transaksi dengan filter status/rentang lokal,
pencarian invoice/pelanggan pada data termuat, pagination, panel stok menipis dari
`GET /v1/inventory/low-stock`, serta detail transaksi berisi item, pembayaran, kembalian, dan aksi
refund/cancel sesuai permission `sales.refund`/`sales.cancel`. 403 untuk baca maupun aksi
ditampilkan terpisah. Refund/cancel diblokir saat offline; referensi `local_id` transaksi offline
tetap terlihat di detail untuk membantu penelusuran duplikat.

F6 (offline SQLite) selesai di kode: katalog, pengaturan, dan shift OPEN per kasir di-cache di
SQLite; checkout saat `UNAVAILABLE` masuk `sale_queue` (maks 200 per store+user) dengan invoice
`OFFLINE-XXXXXXXX`, lalu direplay ke `POST /v1/sales` dari layar Sinkron. Auto-sync hanya mengirim
entri `pending` saat app aktif, memakai backoff eksponensial untuk kegagalan transport, dan dipicu
langsung saat koneksi pulih. Entri `failed` menunggu retry manual; entri yang terputus saat app
ditutup ditandai gagal agar tidak terkirim otomatis tanpa pemeriksaan. Struk offline dan
pengurangan stok SKU/agregat cache disertakan. Tabel/indeks dibuat otomatis saat database pertama
dibuka.

Yang belum diuji: seluruh alur F5/F6 pada server/perangkat nyata (tidak ada gateway hidup maupun
emulator). Unit test mencakup helper antrean, backoff, rentang tanggal, RBAC, dan keranjang;
SQLite asli baru dimuat di perangkat. Tutup shift masih belum tersedia di aplikasi mobile.

## Build & ukuran

Gate ukuran ada di [`../.github/workflows/mobile-size.yml`](../.github/workflows/mobile-size.yml):
`expo prebuild` → `./gradlew :app:bundleRelease` → `bundletool` mengukur AAB dan unduhan per
perangkat, lalu gagal bila melewati anggaran §12.1. Build lokal:

```bash
EXPO_PUBLIC_API_BASE_URL=https://pos.example.com/api npx expo prebuild --platform android
cd android && ./gradlew :app:bundleRelease
```

Build EAS memakai profil di `eas.json`; rahasia tidak disimpan di repo ini.
