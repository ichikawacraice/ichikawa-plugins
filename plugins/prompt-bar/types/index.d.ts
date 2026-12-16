/** Away mode as `away.json` says it (contract in docs/contratos.md). */
export type Away = { on: boolean; since?: string; until?: string }

/** The theme button's choice, as `theme.json` says it (contract in docs/contratos.md). */
export type ThemeChoice = 'light' | 'dark'

/** How much the sky moves, as `effects.json` says it (contract in docs/contratos.md). */
export type Effects = 'none' | 'some' | 'full'

/** A button from the `bar.json` of an installed and enabled plugin, with `${CLAUDE_PLUGIN_ROOT}` already replaced. */
export type Button = {
  /** `<plugin>/<id>`: unique in the bar. */
  key: string
  plugin: string
  root: string
  label: string
  /** A glyph before the label (`◫`); without it, the bar uses the default. */
  icon?: string
  hint?: string
  command: string[]
  counter?: string[]
  /** Local page the click opens in the app's browser pane, after `command` finishes. */
  url?: string
  order: number
}

/** A background command from `bar.json`: runs every 30 s, with no button and no badge; its output is ignored. */
export type Watcher = { key: string; plugin: string; root: string; command: string[] }

/** A request from the page (`requests/<uuid>.json`). */
export type Request =
  | { type: 'open-session'; session: string; createdAt: string }
  | { type: 'reply'; session: string; text: string; createdAt: string; fallback?: { session: string; text: string } }

/** The cache clock: when it expires (ms) and how many seconds are left; `null` before the first response. */
export type Cache = { expiresAt: number | null; seconds: number | null }

declare module 'claude-code' {
  interface PluginState {
    'prompt-bar': {
      cache: Cache
      /** `null` = not read yet, or the file could not be read. */
      away: Away | null
      /** The away click is saving: another click is ignored. */
      switching: boolean
      /** The theme choice read from `theme.json` (or the last click's). */
      theme: ThemeChoice
      /** The theme click is saving: another click is ignored. */
      switchingTheme: boolean
      /** The app theme (sky behind the conversation and palette) on, as `app-theme.json` says (written by the bar). */
      appTheme: boolean
      /** The app-sky click is saving: another click is ignored. */
      switchingSky: boolean
      /** How much the app's sky and the bar's move, as `effects.json` says (written by the bar). */
      effects: Effects
      /** The effects click is saving: another click is ignored. */
      switchingEffects: boolean
      buttons: Button[]
      /** Each button's badge, by key; `null` = no badge. */
      badges: Record<string, number | null>
      /** The terminal's twinkle frame; `null` = still (less motion requested). */
      frame: number | null
    }
  }
}
