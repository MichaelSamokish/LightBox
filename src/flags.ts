import gb from './assets/flags/gb.svg?url'
import ru from './assets/flags/ru.svg?url'

// Circle flags by HatScripts (MIT): https://github.com/HatScripts/circle-flags.
// To support a new country: drop its SVG into `src/assets/flags/` and register it here.
export const flagSources = {
  gb,
  ru,
} as const

export type FlagCode = keyof typeof flagSources
