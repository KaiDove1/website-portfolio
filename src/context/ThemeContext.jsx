import { createContext, useContext, useEffect, useState } from 'react';

/**
 * The light/dark theme, mirrored as data-theme on <html> so CSS can react to it.
 * Nothing is written to localStorage until the visitor picks something: until then the
 * theme follows the OS setting, live. index.html applies the same logic before first
 * paint to avoid a flash, so the two must stay in sync.
 */
const ThemeContext = createContext(null);

const THEME_KEY = 'portfolio-theme';

function readStored(key, allowed) {
  try {
    const saved = localStorage.getItem(key);
    if (allowed.includes(saved)) return saved;
  } catch {
    /* localStorage unavailable (private mode, etc.) */
  }
  return null;
}

function persist(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

const osPrefersDark = () => Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);

export function ThemeProvider({ children }) {
  const storedTheme = readStored(THEME_KEY, ['light', 'dark']);
  const [theme, setThemeState] = useState(() => storedTheme ?? (osPrefersDark() ? 'dark' : 'light'));
  const [themeChosen, setThemeChosen] = useState(() => storedTheme !== null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    // Phone browsers tint their toolbar from <meta name="theme-color">. index.html sets it per
    // OS theme; follow the theme actually showing by copying the surface color from app.css.
    const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
    if (surface) {
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', surface));
    }
  }, [theme]);

  // Follow the OS until the visitor chooses a theme themselves.
  useEffect(() => {
    if (themeChosen || !window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event) => setThemeState(event.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [themeChosen]);

  const setTheme = (next) => {
    setThemeState(next);
    setThemeChosen(true);
    persist(THEME_KEY, next);
  };

  const value = {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme: () => setTheme(theme === 'light' ? 'dark' : 'light'),
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
