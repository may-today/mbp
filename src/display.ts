import { flashColors, solidColumns, specialColors } from './field-colors.ts'
import { OFF_COLOR } from './mbp.ts'

const SECONDS_PER_MINUTE = 60
const MS_PER_SECOND = 1000

const swatches = new Map<string, string>(
  [...solidColumns.flat(), ...flashColors, ...specialColors].map(
    ({ name, color }) => [name, color]
  )
)

export type Swatch =
  | { kind: 'off' }
  | { kind: 'rainbow' }
  | { kind: 'color'; color: string }

/** How a field colour is drawn in previews; colour names are never shown. */
export const presetSwatch = (name: string): Swatch => {
  if (name === OFF_COLOR) {
    return { kind: 'off' }
  }
  const color = swatches.get(name)
  if (color === undefined) {
    return { kind: 'off' }
  }
  return color === 'rainbow' ? { kind: 'rainbow' } : { color, kind: 'color' }
}

/** `m:ss` for list labels; presets run minutes, not hours. */
export const formatDuration = (ms: number): string => {
  const total = Math.round(ms / MS_PER_SECOND)
  const minutes = Math.floor(total / SECONDS_PER_MINUTE)
  const seconds = total % SECONDS_PER_MINUTE
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/** Neighbouring equal segments of a strip, merged. */
export const stripRuns = (
  strip: readonly string[]
): { name: string; start: number; length: number }[] => {
  const runs: { name: string; start: number; length: number }[] = []
  for (const [index, name] of strip.entries()) {
    const last = runs.at(-1)
    if (last?.name === name) {
      last.length += 1
    } else {
      runs.push({ length: 1, name, start: index })
    }
  }
  return runs
}

export interface SongShelfItem {
  song: string
  count: number
  /** Strips of the song's newest presets, for the tile preview. */
  strips: string[][]
}

/**
 * Songs with presets in `presets` (newest first), most presets first; ties
 * keep the song whose preset is newer. Presets without a song are left out.
 */
export const songShelf = (
  presets: readonly { song: string | null; strip: string[] | string }[],
  stripsPerSong = 3
): SongShelfItem[] => {
  const shelf = new Map<string, SongShelfItem>()
  for (const { song, strip } of presets) {
    if (!song) {
      continue
    }
    const item = shelf.get(song) ?? { count: 0, song, strips: [] }
    item.count += 1
    if (item.strips.length < stripsPerSong) {
      item.strips.push(
        typeof strip === 'string' ? strip.split(' ').filter(Boolean) : strip
      )
    }
    shelf.set(song, item)
  }
  // Map keeps first-seen order (newest), and toSorted is stable.
  return [...shelf.values()].toSorted((a, b) => b.count - a.count)
}
