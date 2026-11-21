import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BluetoothReceiptPrinter, printerError } from '@/printer/bluetooth';
import type { PaperWidthMm } from '@/printer/escpos';
import type { Receipt } from '@/printer/types';

export type PrinterStatus = 'IDLE' | 'PRINTING' | 'ERROR';

export interface PrinterSettings {
  deviceId: string;
  deviceName: string;
  paperWidthMm: PaperWidthMm;
  autoPrint: boolean;
  openCashDrawerOnPrint: boolean;
}

const STORAGE_KEY = 'pos.printer.settings.v1';

const DEFAULT_SETTINGS: PrinterSettings = {
  deviceId: '',
  deviceName: '',
  paperWidthMm: 80,
  autoPrint: false,
  openCashDrawerOnPrint: true,
};

function parseSettings(raw: string | null): PrinterSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<PrinterSettings> | null;
    if (!parsed) return { ...DEFAULT_SETTINGS };
    return {
      deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : '',
      deviceName: typeof parsed.deviceName === 'string' ? parsed.deviceName : '',
      paperWidthMm: parsed.paperWidthMm === 58 || parsed.paperWidthMm === 80 ? parsed.paperWidthMm : 80,
      autoPrint: Boolean(parsed.autoPrint),
      openCashDrawerOnPrint: parsed.openCashDrawerOnPrint !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

interface PrinterState extends PrinterSettings {
  status: PrinterStatus;
  error: ReturnType<typeof printerError> | 'printer.noDevice' | null;
  loaded: boolean;
  load(): Promise<void>;
  update(settings: Partial<PrinterSettings>): Promise<boolean>;
  print: (receipt: Receipt, openDrawer?: boolean) => Promise<boolean>;
  testPrint: () => Promise<boolean>;
}

export const usePrinterStore = create<PrinterState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  status: 'IDLE',
  error: null,
  loaded: false,

  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      set({ ...parseSettings(raw), loaded: true });
    } catch {
      set({ ...DEFAULT_SETTINGS, loaded: true });
    }
  },

  update: async (settings) => {
    const next = { ...get(), ...settings };
    const value: PrinterSettings = {
      deviceId: next.deviceId,
      deviceName: next.deviceName,
      paperWidthMm: next.paperWidthMm,
      autoPrint: next.autoPrint,
      openCashDrawerOnPrint: next.openCashDrawerOnPrint,
    };
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      set(value);
      return true;
    } catch {
      return false;
    }
  },

  print: async (receipt, openDrawer = true) => {
    const { status, deviceId, paperWidthMm, openCashDrawerOnPrint } = get();

    if (status === 'PRINTING') return false;
    if (!deviceId) {
      set({ status: 'ERROR', error: 'printer.noDevice' });
      return false;
    }

    set({ status: 'PRINTING', error: null });
    try {
      const printer = new BluetoothReceiptPrinter(deviceId);
      try {
        await printer.connect(deviceId);
        await printer.print(receipt, paperWidthMm);
        if (openDrawer && openCashDrawerOnPrint) {
          await printer.openCashDrawer();
        }
      } finally {
        await printer.disconnect().catch(() => undefined);
      }
      set({ status: 'IDLE', error: null });
      return true;
    } catch (cause) {
      set({ status: 'ERROR', error: printerError(cause) });
      return false;
    }
  },

  testPrint: async () => {
    return get().print({
      invoiceNumber: 'TEST',
      createdAt: new Date().toISOString(),
      lines: [
        { key: 'test', name: 'Tes cetak struk', quantity: 1, unitPrice: 0 },
      ],
      subtotal: 0,
      discount: 0,
      taxRate: 0,
      tax: 0,
      total: 0,
      paymentMethod: 'TEST',
      paid: 0,
      change: 0,
    }, false);
  },
}));
