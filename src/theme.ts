import { ref } from 'vue'

export type Theme = 'dark' | 'light'

const THEME_KEY = 'lightbox.theme'

function getStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

const theme = ref<Theme>(getStoredTheme() ?? 'dark')

function applyTheme(next: Theme) {
  theme.value = next
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next
  }
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Storage can be unavailable in private mode; keep the in-memory theme.
  }
}

applyTheme(theme.value)

export function useTheme() {
  function setTheme(next: Theme) {
    applyTheme(next)
  }

  function toggleTheme() {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return { theme, setTheme, toggleTheme }
}
