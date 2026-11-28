import type { ExpoConfig } from 'expo/config';

/**
 * Konfigurasi Expo dengan validasi env yang gagal keras.
 * Lihat docs/REACT_NATIVE_ANDROID.md §3 (kontrak API) dan §4 (config).
 */
const raw = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const isProductionBuild = process.env.EAS_BUILD_PROFILE === 'production';
const placeholderHosts = new Set(['example.com', 'pos.example.com', 'api.example.com', 'size-gate.invalid']);

function fail(message: string): never {
  throw new Error(`[app.config] ${message}`);
}

if (!raw) fail('EXPO_PUBLIC_API_BASE_URL wajib diisi, mis. https://pos.example.com/api');
if (!/^https?:\/\//i.test(raw)) fail('EXPO_PUBLIC_API_BASE_URL harus URL absolut http(s).');
if (!raw.endsWith('/api')) fail('EXPO_PUBLIC_API_BASE_URL harus berakhir dengan /api.');
if (/[?#]/.test(raw)) fail('EXPO_PUBLIC_API_BASE_URL tidak boleh memuat query atau fragment.');

let host = '';
try {
  host = new URL(raw).hostname;
} catch {
  fail('EXPO_PUBLIC_API_BASE_URL tidak bisa diparse sebagai URL.');
}

if (isProductionBuild) {
  if (!raw.startsWith('https://')) fail('Build production wajib memakai https.');
  if (placeholderHosts.has(host)) fail(`Build production tidak boleh memakai host placeholder (${host}).`);
}

const config: ExpoConfig = {
  name: 'POS Kasir',
  slug: 'pos-kasir',
  version: '1.0.0',
  scheme: 'poskasir',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'id.pos.kasir',
    versionCode: 1,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
    ['munim-bluetooth', { androidBluetoothPermissions: ['scan', 'connect'] }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', backgroundColor: '#ffffff', imageWidth: 220 }],
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Include 32-bit Android POS devices as well as modern 64-bit phones.
          // Both ABIs must ship the Bluetooth Classic Nitro native libraries.
          buildArchs: ['arm64-v8a', 'armeabi-v7a'],
          gifEnabled: false,
          webpEnabled: false,
        },
      },
    ],
  ],
  extra: {
    apiBaseUrl: raw,
  },
  experiments: {
    typedRoutes: true,
  },
};

export default config;
