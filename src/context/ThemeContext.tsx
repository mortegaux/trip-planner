import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { themeStorageKey, themeLegacyKey } from '../utils/themeStorage';

export const THEMES = ['horizon', 'fieldnotes', 'signal'] as const;
export type Theme = (typeof THEMES)[number];

/* One-time migration from the old light/dark/system toggle:
 * dark and system map to the Horizon default; light maps to Field Notes,
 * the closest light theme in character. */
const LEGACY_MAP: Record<string, Theme> = {
  dark: 'horizon',
  system: 'horizon',
  light: 'fieldnotes',
};

function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

function initialTheme(): Theme {
  const stored = window.localStorage.getItem(themeStorageKey);
  if (isTheme(stored)) return stored;
  const legacy = window.localStorage.getItem(themeLegacyKey);
  if (legacy && legacy in LEGACY_MAP) return LEGACY_MAP[legacy];
  return 'horizon';
}

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    window.localStorage.setItem(themeStorageKey, newTheme);
    window.localStorage.removeItem(themeLegacyKey);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}