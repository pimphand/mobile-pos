import type { Receipt, ReceiptPrinter } from './types';
import { encodeDrawerCommand, encodeReceipt, type PaperWidthMm } from './escpos';

export interface BluetoothSppTransport {
  write(bytes: number[]): Promise<void>;
}

let activeTransport: BluetoothSppTransport | null = null;

export function setBluetoothSppTransport(transport: BluetoothSppTransport | null): void {
  activeTransport = transport;
}

export function getBluetoothSppTransport(): BluetoothSppTransport | null {
  return activeTransport;
}

export class BluetoothReceiptPrinter implements ReceiptPrinter {
  private deviceIdValue: string;
  private transport: BluetoothSppTransport | null;

  constructor(deviceId: string, transport: BluetoothSppTransport | null) {
    this.deviceIdValue = deviceId;
    this.transport = transport;
  }

  async connect(deviceId: string): Promise<void> {
    if (this.transport === null) throw new Error('PRINTER_UNAVAILABLE');
    if (deviceId !== this.deviceIdValue) throw new Error('PRINTER_UNAVAILABLE');
  }

  async print(receipt: Receipt, paperWidthMm?: PaperWidthMm): Promise<void> {
    if (this.transport === null) throw new Error('PRINTER_UNAVAILABLE');
    await this.transport.write(encodeReceipt(receipt, { paperWidthMm }));
  }

  async openCashDrawer(): Promise<void> {
    if (this.transport === null) throw new Error('PRINTER_UNAVAILABLE');
    await this.transport.write(encodeDrawerCommand());
  }

  async disconnect(): Promise<void> {}
}
