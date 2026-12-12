import { useContext } from 'react';
import { ThemeContext } from './ThemeContext.js';

const FALLBACK_THEME = {
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
};

export function useTheme() {
  return useContext(ThemeContext) ?? FALLBACK_THEME;
}
