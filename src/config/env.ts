import Constants from 'expo-constants';

const raw = (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ?? '';
export const API_BASE_URL = raw.replace(/\/+$/, '');

if (!API_BASE_URL) {
  throw new Error(
    'EXPO_PUBLIC_API_BASE_URL tidak tersedia di app config. Set env sebelum menjalankan Expo.',
  );
}
