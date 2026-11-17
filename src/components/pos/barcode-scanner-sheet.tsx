import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';

interface BarcodeScannerSheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  onScan(code: string): void;
  busy?: boolean;
  error?: string | null;
}

const SCAN_LOCK_MS = 1_500;

export function BarcodeScannerSheet({
  open,
  onOpenChange,
  onScan,
  busy,
  error,
}: BarcodeScannerSheetProps) {
  const { t } = useI18n();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const [locked, setLocked] = useState(false);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) {
      setManual('');
      setLocked(false);
    }
  }, [open]);

  useEffect(
    () => () => {
      if (unlockTimer.current) clearTimeout(unlockTimer.current);
    },
    [],
  );

  function submit(raw: string) {
    const code = raw.trim();
    if (!code || busy) return;

    setLocked(true);
    onScan(code);

    if (unlockTimer.current) clearTimeout(unlockTimer.current);
    unlockTimer.current = setTimeout(() => setLocked(false), SCAN_LOCK_MS);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('scan.title')}>
      <View className="gap-3">
        {permission?.granted ? (
          <View className="overflow-hidden rounded-lg border border-border">
            <CameraView
              style={{ height: 230 }}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: [
                  'ean13',
                  'ean8',
                  'upc_a',
                  'upc_e',
                  'code128',
                  'code39',
                  'code93',
                  'itf14',
                  'qr',
                ],
              }}
              onBarcodeScanned={
                locked || busy
                  ? undefined
                  : ({ data }) => {
                      submit(data);
                    }
              }
            />
          </View>
        ) : (
          <View className="gap-2 rounded-lg border border-dashed border-border p-4">
            <Text variant="muted">{t('scan.permissionBody')}</Text>
            <Button size="sm" onPress={() => void requestPermission()}>
              {t('scan.grant')}
            </Button>
          </View>
        )}

        <Text variant="muted">{t('scan.hint')}</Text>

        <View className="flex-row items-center gap-2">
          <Input
            value={manual}
            onChangeText={setManual}
            onSubmitEditing={() => submit(manual)}
            returnKeyType="search"
            placeholder={t('scan.manualPlaceholder')}
            className="h-10 flex-1"
            autoCapitalize="none"
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!manual.trim() || busy}
            onPress={() => submit(manual)}
          >
            {t('scan.lookup')}
          </Button>
        </View>

        {busy ? <Text variant="muted">{t('scan.processing')}</Text> : null}
        {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
      </View>
    </Sheet>
  );
}
