import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

export type AppearanceMode = 'dark' | 'light' | 'system';
export type ColorThemeId = 'brass' | 'sapphire' | 'sage' | 'rose' | 'amethyst';
export type FontPresetId = 'editorial' | 'modern' | 'rounded' | 'mono';

export interface ThemeMeta {
  id: ColorThemeId;
  name: string;
  swatchDark: string;
  swatchLight: string;
}

export interface FontMeta {
  id: FontPresetId;
  name: string;
  sample: string;
}

export const COLOR_THEMES: ThemeMeta[] = [
  { id: 'brass', name: 'Warm Brass', swatchDark: '#C9A45C', swatchLight: '#9A6F22' },
  { id: 'sapphire', name: 'Sapphire', swatchDark: '#74A9F5', swatchLight: '#2563EB' },
  { id: 'sage', name: 'Sage', swatchDark: '#77C2A8', swatchLight: '#1E7A5F' },
  { id: 'rose', name: 'Rose', swatchDark: '#E398A6', swatchLight: '#BE3E5E' },
  { id: 'amethyst', name: 'Amethyst', swatchDark: '#B39CF5', swatchLight: '#6D48D4' },
];

export const FONT_PRESETS: FontMeta[] = [
  { id: 'editorial', name: 'Editorial', sample: 'Cormorant + Jakarta' },
  { id: 'modern', name: 'Modern Sans', sample: 'Plus Jakarta Sans' },
  { id: 'rounded', name: 'One Rounded', sample: 'Outfit + DM Sans' },
  { id: 'mono', name: 'Mono Studio', sample: 'JetBrains Mono' },
];

interface PreferencesContextValue {
  appearance: AppearanceMode;
  resolvedDark: boolean;
  theme: ColorThemeId;
  font: FontPresetId;
  setAppearance: (mode: AppearanceMode) => void;
  setTheme: (theme: ColorThemeId) => void;
  setFont: (font: FontPresetId) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const STORAGE_KEY = 'plurality_preferences_v1';

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<AppearanceMode>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.appearance === 'dark' || saved.appearance === 'light' || saved.appearance === 'system') {
        return saved.appearance;
      }
    } catch {
      // default
    }
    return 'dark';
  });

  const [theme, setTheme] = useState<ColorThemeId>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (COLOR_THEMES.some((t) => t.id === saved.theme)) return saved.theme;
    } catch {
      // default
    }
    return 'brass';
  });

  const [font, setFont] = useState<FontPresetId>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (FONT_PRESETS.some((f) => f.id === saved.font)) return saved.font;
    } catch {
      // default
    }
    return 'editorial';
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedDark = appearance === 'system' ? systemDark : appearance === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedDark);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-font', font);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolvedDark ? '#0D0E12' : '#F4F5F8');
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ appearance, theme, font }));
    } catch {
      // ignore storage quota errors
    }
  }, [appearance, theme, font, resolvedDark]);

  return (
    <PreferencesContext.Provider
      value={{
        appearance,
        resolvedDark,
        theme,
        font,
        setAppearance,
        setTheme,
        setFont,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}
