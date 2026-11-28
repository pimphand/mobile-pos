import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { InfoRow } from '@/components/layout/screen';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useI18n, type TranslationKey } from '@/i18n';
import { listPairedPrinters, printerError } from '@/printer/bluetooth';
import { usePrinterStore } from '@/stores/printer';

type PairedPrinter = Awaited<ReturnType<typeof listPairedPrinters>>[number];

export function PrinterSettings() {
  const { t } = useI18n();
  const { deviceId, deviceName, paperWidthMm, loaded, status, update, testPrint } = usePrinterStore();
  const [open, setOpen] = useState(false);
  const [printers, setPrinters] = useState<PairedPrinter[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickerError, setPickerError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const loadingRef = useRef(false);
  const savingRef = useRef(false);
  const returningFromBluetooth = useRef(false);
  const supported = Platform.OS === 'android';
  const printing = status === 'PRINTING';

  const loadPrinters = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setPickerError(null);
    try {
      setPrinters(await listPairedPrinters());
    } catch (cause) {
      setPrinters([]);
      setPickerError(printerError(cause));
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && returningFromBluetooth.current) {
        returningFromBluetooth.current = false;
        void loadPrinters();
      }
    });
    return () => subscription.remove();
  }, [open, loadPrinters]);

  async function openBluetoothSettings() {
    if (returningFromBluetooth.current) return;
    returningFromBluetooth.current = true;
    try {
      await Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS');
    } catch {
      returningFromBluetooth.current = false;
      setPickerError('printer.settingsFailed');
    }
  }

  async function saveSettings(settings: Parameters<typeof update>[0]) {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      return await update(settings);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function selectPrinter(printer: PairedPrinter) {
    setPickerError(null);
    if (await saveSettings({ deviceId: printer.id, deviceName: printer.name })) {
      setOpen(false);
      setNotice(null);
    } else {
      setPickerError('printer.saveFailed');
    }
  }

  return (
    <Card>
      <CardContent className="gap-3">
        <Text className="text-base font-semibold">{t('settings.printerTitle')}</Text>
        {supported && loaded ? (
          <>
            <InfoRow label={t('settings.printerDevice')} value={deviceName || deviceId || '—'} />
            <Select<'58' | '80'>
              label={t('settings.paperWidth')}
              value={paperWidthMm === 58 ? '58' : '80'}
              options={[
                { value: '58', label: '58mm' },
                { value: '80', label: '80mm' },
              ]}
              onChange={async (value) => {
                setNotice(await saveSettings({ paperWidthMm: value === '58' ? 58 : 80 })
                  ? null
                  : 'printer.saveFailed');
              }}
            />
            <Button
              variant="outline"
              disabled={printing || saving}
              onPress={() => {
                returningFromBluetooth.current = false;
                setOpen(true);
                void loadPrinters();
              }}
            >
              {t(deviceId ? 'printer.change' : 'printer.add')}
            </Button>
            <Button
              icon="printer"
              disabled={!deviceId || printing || saving}
              onPress={async () => {
                setNotice(null);
                const ok = await testPrint();
                setNotice(ok ? 'printer.testSuccess' : usePrinterStore.getState().error);
              }}
            >
              {printing ? t('receipt.printing') : t('printer.test')}
            </Button>
            {notice ? (
              <Text
                accessibilityLiveRegion="polite"
                className={notice === 'printer.testSuccess' ? 'text-sm text-primary' : 'text-sm text-destructive'}
              >
                {t(notice)}
              </Text>
            ) : null}
          </>
        ) : (
          <Text variant="muted">{t(supported ? 'common.loading' : 'printer.unsupported')}</Text>
        )}
      </CardContent>

      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!savingRef.current) setOpen(next);
        }}
        title={t(deviceId ? 'printer.change' : 'printer.add')}
      >
        <View className="gap-3">
          <Text variant="muted">{t('printer.selectHelp')}</Text>
          {pickerError ? (
            <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
              {t(pickerError)}
            </Text>
          ) : null}
          {loading ? (
            <Text accessibilityLiveRegion="polite" variant="muted">{t('common.loading')}</Text>
          ) : printers.length > 0 ? (
            <ScrollView className="max-h-60" contentContainerClassName="gap-2">
              {printers.map((printer) => (
                <Pressable
                  key={printer.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: deviceId === printer.id, disabled: saving }}
                  disabled={saving}
                  onPress={() => void selectPrinter(printer)}
                  className="min-h-12 justify-center rounded-md border border-border px-3 py-2"
                >
                  <Text className="font-medium">{printer.name}</Text>
                  {printer.name !== printer.id ? <Text variant="muted">{printer.id}</Text> : null}
                </Pressable>
              ))}
            </ScrollView>
          ) : !pickerError ? (
            <Text variant="muted">{t('printer.noPairedDevices')}</Text>
          ) : null}
          <Button icon="bluetooth" variant="outline" disabled={loading || saving} onPress={() => void openBluetoothSettings()}>
            {t('printer.openBluetoothSettings')}
          </Button>
          <Button icon="refresh-cw" variant="ghost" disabled={loading || saving} onPress={() => void loadPrinters()}>
            {t('printer.refresh')}
          </Button>
        </View>
      </Sheet>
    </Card>
  );
}
