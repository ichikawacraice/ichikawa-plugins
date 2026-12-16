import { makeColors } from './make-colors.js'

/**
 * One palette per sky, each with only its own mode (`only`): the app should follow the kit's theme button, not the system mode.
 * Only the grays change; error, success and git stay the app's. By day, the accent changes too (ICH-F35).
 */

/** Night: almost black, with a thread of purple. */
export const NIGHT_COLORS = makeColors({
  label: 'Starry sky',
  only: 'dark',
  dark: {
    gray: {
      anchors: {
        'surface-0': '#09080e',
        'surface-1': '#0e0c14',
        'surface-2': '#13111a',
        'surface-3': '#191621',
        'text-primary': '#ecebf1',
        'text-secondary': '#c9c6d3',
        'text-muted': '#a3a0b0',
      },
    },
  },
})

/** Day: almost white, with a thread of the sky's blue. In light mode, `surface-2` and `surface-3` must be equal. */
export const DAY_COLORS = makeColors({
  label: 'Day sky',
  only: 'light',
  light: {
    // The day accent is the pages' baby blue (the Painel's primary, #b8dcf7, hover #a6d2f4), with navy text on top:
    // only the filled controls (fillShade 200); accent text and links keep the ramp's dark tone.
    roles: { accent: { seed: '#b8dcf7', stops: { 200: '#b8dcf7', 250: '#a6d2f4' }, fillShade: 200 } },
    gray: {
      anchors: {
        'surface-0': '#edf2f8',
        'surface-1': '#f3f6fa',
        'surface-2': '#f9fbfd',
        'surface-3': '#f9fbfd',
        'text-primary': '#1f3a5f',
        'text-secondary': '#3a4d66',
        'text-muted': '#556579',
      },
    },
  },
})
