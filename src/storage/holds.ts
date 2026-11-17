import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  holdsStorageKey,
  parseHeldOrders,
  serializeHeldOrders,
  type HeldOrder,
} from '@/lib/holds';

export async function loadHolds(storeId: string, userId: string): Promise<HeldOrder[]> {
  try {
    const raw = await AsyncStorage.getItem(holdsStorageKey(storeId, userId));
    return parseHeldOrders(raw);
  } catch {
    return [];
  }
}

export async function saveHolds(
  storeId: string,
  userId: string,
  holds: HeldOrder[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      holdsStorageKey(storeId, userId),
      serializeHeldOrders(holds),
    );
  } catch {
    // Penyimpanan lokal gagal: hold tetap hidup di memori sampai app ditutup.
  }
}
