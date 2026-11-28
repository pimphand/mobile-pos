import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Locale } from '@/i18n';
import { themeNames, type ThemeName } from '@/theme';

interface Preferences {
  locale: Locale;
  theme: ThemeName;
  setLocale(locale: Locale): void;
  setTheme(theme: ThemeName): void;
}

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      locale: 'id',
      theme: 'teal',
      setLocale: (locale) => set({ locale }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'pos.preferences.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ locale, theme }) => ({ locale, theme }),
      merge: (saved, current) => {
        const stored = typeof saved === 'object' && saved !== null ? saved : {};
        return {
          ...current,
          locale: 'locale' in stored && stored.locale === 'en' ? 'en' : 'id',
          theme: themeNames.find((name) => 'theme' in stored && stored.theme === name) ?? current.theme,
        };
      },
    },
  ),
);
