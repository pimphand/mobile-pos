import type { StoreInfo, StoreSettings } from '@/types';
import { http } from './client';

interface SettingsResponse {
  settings?: StoreSettings;
  store_info?: StoreInfo;
}

export async function getSettings(): Promise<{
  settings: StoreSettings | null;
  storeInfo: StoreInfo | null;
}> {
  const { data } = await http.get<SettingsResponse>('/v1/settings');
  return {
    settings: data.settings ?? null,
    storeInfo: data.store_info ?? null,
  };
}
