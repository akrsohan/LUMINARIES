import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { savePreferences, useAuth } from './AuthContext';

type Theme = 'light' | 'dark';
type ThemeContextValue = { theme: Theme; toggle: () => void; setTheme: (theme: Theme) => void; error: string };
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, preferences } = useAuth();
  const [theme, setThemeState] = useState<Theme>(() => localStorage.getItem('luminaries-theme') === 'dark' ? 'dark' : 'light');
  const [error, setError] = useState('');
  const setTheme = (next: Theme) => {
    setError('');
    setThemeState(next);
    localStorage.setItem('luminaries-theme', next);
    if (user) savePreferences({ theme: next }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Unable to save the theme preference.'));
  };
  useEffect(() => {
    document.body.classList.toggle('dark-theme', theme === 'dark');
    localStorage.setItem('luminaries-theme', theme);
  }, [theme]);
  useEffect(() => { if (user && preferences?.theme) setThemeState(preferences.theme); }, [user?.id, preferences?.theme]);
  const value = useMemo(() => ({ theme, setTheme, error, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }), [theme, user?.id, error]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
