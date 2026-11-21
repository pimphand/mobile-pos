import { PermissionsAndroid, Platform } from 'react-native';
import type { Receipt, ReceiptPrinter } from './types';
import { encodeDrawerCommand, encodeReceipt, type PaperWidthMm } from './escpos';

export function printerError(cause: unknown) {
  const message = cause instanceof Error ? cause.message : '';
  switch (message) {
    case 'printer.unsupported':
    case 'printer.permission':
    case 'printer.bluetoothOff':
      return message;
    default:
      return 'printer.error';
  }
}

async function openBluetooth() {
  if (Platform.OS !== 'android') throw new Error('printer.unsupported');

  if (Number(Platform.Version) >= 31) {
    const { BLUETOOTH_CONNECT, BLUETOOTH_SCAN } = PermissionsAndroid.PERMISSIONS;
    const grants = await PermissionsAndroid.requestMultiple([BLUETOOTH_CONNECT, BLUETOOTH_SCAN]);
    if ([BLUETOOTH_CONNECT, BLUETOOTH_SCAN].some(
      (permission) => grants[permission] !== PermissionsAndroid.RESULTS.GRANTED,
    )) throw new Error('printer.permission');
  }

  const bluetooth = await import('munim-bluetooth').catch(() => {
    throw new Error('printer.unsupported');
  });
  if (!await bluetooth.isBluetoothEnabled()) throw new Error('printer.bluetoothOff');
  return bluetooth;
}

export async function listPairedPrinters() {
  const bluetooth = await openBluetooth();
  const devices = await bluetooth.getBondedDevices();
  return devices.filter((device) => device.type !== 'le').map((device) => ({
    id: device.id,
    name: device.name || device.id,
  }));
}

export class BluetoothReceiptPrinter implements ReceiptPrinter {
  private bluetooth: Awaited<ReturnType<typeof openBluetooth>> | null = null;

  constructor(private readonly deviceId: string) {}

  async connect(deviceId: string): Promise<void> {
    if (deviceId !== this.deviceId) throw new Error('printer.error');
    const bluetooth = await openBluetooth();
    await bluetooth.connectClassic(deviceId);
    this.bluetooth = bluetooth;
  }

  private async write(bytes: number[]): Promise<void> {
    if (!this.bluetooth) throw new Error('printer.error');
    const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
    await this.bluetooth.writeClassic(this.deviceId, hex);
  }

  async print(receipt: Receipt, paperWidthMm?: PaperWidthMm): Promise<void> {
    await this.write(encodeReceipt(receipt, { paperWidthMm }));
  }

  async openCashDrawer(): Promise<void> {
    await this.write(encodeDrawerCommand());
  }

  async disconnect(): Promise<void> {
    this.bluetooth?.disconnectClassic(this.deviceId);
    this.bluetooth = null;
  }
}
