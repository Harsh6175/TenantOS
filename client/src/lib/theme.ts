import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tenantos_theme';

const listeners = new Set<() => void>();
let transitionTimer: number | undefined;

function readStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

let currentTheme: ThemeMode = readStoredTheme();

function applyTheme(theme: ThemeMode, animate: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (animate) {
    root.classList.add('theme-transition');
    window.clearTimeout(transitionTimer);
    transitionTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 260);
  }

  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  currentTheme = theme;
  listeners.forEach((listener) => listener());
}

// Apply the persisted theme on module load to prevent a light-mode flash on refresh.
applyTheme(currentTheme, false);

export function getTheme(): ThemeMode {
  return currentTheme;
}

export function setTheme(theme: ThemeMode) {
  if (theme === currentTheme) return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors (e.g. private browsing); theme still applies for this session.
  }
  applyTheme(theme, true);
}

export function toggleTheme() {
  setTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => 'light' as ThemeMode);
  return { theme, setTheme, toggleTheme };
}
