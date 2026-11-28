import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { createCustomer, searchCustomers } from '@/api/customers';
import { toApiError } from '@/api/errors';
import { useI18n } from '@/i18n';
import { useCartStore } from '@/stores/cart';
import type { Customer } from '@/types';

interface CustomerSheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
}

export function CustomerSheet({ open, onOpenChange }: CustomerSheetProps) {
  const { t } = useI18n();
  const customer = useCartStore((state) => state.customer);
  const setCustomer = useCartStore((state) => state.setCustomer);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [creating, setCreating] = useState(false);

  function close() {
    onOpenChange(false);
    setSearchError(null);
  }

  function select(next: Customer | null) {
    setCustomer(next);
    close();
  }

  async function search() {
    const term = query.trim();
    if (!term) return;

    setSearching(true);
    setSearchError(null);
    try {
      setResults(await searchCustomers(term));
    } catch {
      setSearchError(t('customer.error'));
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function create() {
    if (!name.trim()) {
      setSearchError(t('customer.nameRequired'));
      return;
    }

    setCreating(true);
    setSearchError(null);
    try {
      const created = await createCustomer(name, phone);
      select(created);
      setShowCreate(false);
      setName('');
      setPhone('');
    } catch (cause) {
      const code = toApiError(cause).code;
      setSearchError(
        code === 'PERMISSION_DENIED' ? t('customer.permission') : t('customer.error'),
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('customer.title')}>
      <ScrollView
        className="max-h-[65vh]"
        contentContainerClassName="gap-3"
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center gap-2">
          <Input
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void search()}
            returnKeyType="search"
            accessibilityLabel={t('customer.searchPlaceholder')}
            placeholder={t('customer.searchPlaceholder')}
            className="min-w-0 flex-1"
            autoCapitalize="none"
          />
          <Button icon="search" size="sm" variant="secondary" disabled={searching} onPress={() => void search()}>
            {searching ? t('common.loading') : t('customer.search')}
          </Button>
        </View>

        {results.length === 0 && query.trim() && !searching ? (
          <Text variant="muted">{t('customer.empty')}</Text>
        ) : null}

        {results.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => select(item)}
            className="gap-0.5 rounded-md border border-border p-3"
          >
            <Text className="font-medium">{item.name}</Text>
            {item.phone || item.code ? (
              <Text variant="muted">{[item.code, item.phone].filter(Boolean).join(' · ')}</Text>
            ) : null}
          </Pressable>
        ))}

        <Button variant="outline" size="sm" onPress={() => select(null)}>
          {t('customer.clear')}
        </Button>

        <View className="gap-2 border-t border-border pt-3">
          <Button variant="ghost" size="sm" onPress={() => setShowCreate((value) => !value)}>
            {showCreate ? t('common.cancel') : t('customer.new')}
          </Button>

          {showCreate ? (
            <View className="gap-2">
              <Text variant="label">{t('customer.namePlaceholder')}</Text>
              <Input
                accessibilityLabel={t('customer.namePlaceholder')}
                value={name}
                onChangeText={setName}
              />
              <Text variant="label">{t('customer.phonePlaceholder')}</Text>
              <Input
                accessibilityLabel={t('customer.phonePlaceholder')}
                value={phone}
                onChangeText={(value) => setPhone(value.replace(/[^0-9+]/g, ''))}
                keyboardType="phone-pad"
              />
              <Button icon="user-plus" size="sm" disabled={creating} onPress={() => void create()}>
                {creating ? t('customer.creating') : t('customer.create')}
              </Button>
            </View>
          ) : null}
        </View>

        {searchError ? <Text className="text-sm text-destructive">{searchError}</Text> : null}
        {customer ? (
          <Text variant="muted">
            {t('customer.selected')}: {customer.name}
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
