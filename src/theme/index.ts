import { DarkTheme, DefaultTheme } from 'expo-router';
import { vars } from 'nativewind';

const palettes = {
  teal: {
    background: '170 24% 97%', card: '0 0% 100%', primary: '172 68% 23%',
    secondary: '169 30% 91%', muted: '170 16% 93%', mutedForeground: '164 13% 35%',
    border: '169 14% 86%', input: '164 10% 52%',
  },
  ocean: {
    background: '211 50% 97%', card: '0 0% 100%', primary: '217 75% 36%',
    secondary: '213 68% 92%', muted: '214 28% 93%', mutedForeground: '215 25% 36%',
    border: '214 24% 85%', input: '215 15% 51%',
  },
  sand: {
    background: '40 55% 95%', card: '42 60% 99%', primary: '24 69% 32%',
    secondary: '38 50% 88%', muted: '37 28% 91%', mutedForeground: '28 25% 34%',
    border: '35 23% 82%', input: '32 12% 49%',
  },
  lavender: {
    background: '268 43% 97%', card: '270 36% 99%', primary: '266 59% 35%',
    secondary: '268 47% 91%', muted: '269 25% 93%', mutedForeground: '267 23% 36%',
    border: '268 22% 84%', input: '267 13% 50%',
  },
  midnight: {
    dark: true,
    background: '222 29% 10%', card: '222 24% 14%', primary: '216 82% 76%',
    secondary: '220 26% 22%', muted: '220 19% 20%', mutedForeground: '216 20% 72%',
    border: '219 19% 28%', input: '216 12% 52%',
  },
  forest: {
    dark: true,
    background: '151 24% 9%', card: '151 20% 13%', primary: '148 48% 72%',
    secondary: '151 23% 21%', muted: '152 17% 19%', mutedForeground: '149 19% 71%',
    border: '153 15% 28%', input: '151 12% 52%',
  },
} as const;

export type ThemeName = keyof typeof palettes;
export const themeNames: readonly ThemeName[] = ['teal', 'ocean', 'sand', 'lavender', 'midnight', 'forest'];

function createTheme(palette: (typeof palettes)[ThemeName]) {
  const { background, card, primary, secondary, muted, mutedForeground, border, input } = palette;
  const dark = 'dark' in palette;
  const foreground = dark ? '0 0% 98%' : '240 10% 3.9%';
  const primaryForeground = dark ? '222 29% 10%' : '0 0% 98%';
  const destructive = dark ? '0 87% 77%' : '0 70% 39%';
  const destructiveForeground = dark ? '0 50% 12%' : '0 0% 98%';
  const hsl = (channels: string) => `hsl(${channels.replaceAll(' ', ', ')})`;
  const base = dark ? DarkTheme : DefaultTheme;

  return {
    style: vars({
      '--background': background,
      '--foreground': foreground,
      '--card': card,
      '--card-foreground': foreground,
      '--popover': card,
      '--popover-foreground': foreground,
      '--primary': primary,
      '--primary-foreground': primaryForeground,
      '--secondary': secondary,
      '--secondary-foreground': foreground,
      '--muted': muted,
      '--muted-foreground': mutedForeground,
      '--accent': secondary,
      '--accent-foreground': foreground,
      '--destructive': destructive,
      '--destructive-foreground': destructiveForeground,
      '--border': border,
      '--input': input,
      '--ring': primary,
    }),
    navigation: {
      ...base,
      colors: {
        ...base.colors,
        primary: hsl(primary),
        background: hsl(background),
        card: hsl(card),
        text: hsl(foreground),
        border: hsl(border),
        notification: hsl(destructive),
      },
    },
  };
}

export const themes = {
  teal: createTheme(palettes.teal),
  ocean: createTheme(palettes.ocean),
  sand: createTheme(palettes.sand),
  lavender: createTheme(palettes.lavender),
  midnight: createTheme(palettes.midnight),
  forest: createTheme(palettes.forest),
};
