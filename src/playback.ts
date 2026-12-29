import { flashColors, solidColumns, specialColors } from './field-colors.ts'
import type { FieldColor } from './field-colors.ts'
import {
  indexAtTime,
  MAX_CUE_LENGTH,
  OFF_COLOR,
  TIME_STEP_MS,
  textCues,
} from './mbp.ts'
import type { ColorPoint, PresetDocument } from './mbp.ts'

/** Clock resolution: the preset grid is 0.1 s. */
export { TIME_STEP_MS as TICK_MS } from './mbp.ts'

/** One tap of −0.5 / +0.5. */
export const NUDGE_MS = 500
export const CELLS_PER_ROW = 10
export const ROW_MS = CELLS_PER_ROW * TIME_STEP_MS

const fieldColors = new Map<string, FieldColor>(
  [...solidColumns.flat(), ...flashColors, ...specialColors].map((color) => [
    color.name,
    color,
  ])
)

/** The broadcast packet and preview for a colour name. */
export const fieldColorByName = (name: string): FieldColor | undefined =>
  fieldColors.get(name) ??
  (/^[0-9a-f]{32}$/iu.test(name)
    ? { color: '#333333', id: name, name }
    : undefined)

export interface TimedLine {
  time: number
  text: string
}

/** Merges linked lyrics with authored cues; authored text wins at the same tick. */
export const presetLines = (
  document: PresetDocument,
  lyrics: readonly TimedLine[] = []
): TimedLine[] => {
  const merged = new Map<number, string>()
  if (document.lyrics) {
    for (const line of lyrics) {
      const time = Math.max(
        0,
        Math.round(line.time / TIME_STEP_MS) * TIME_STEP_MS
      )
      const text = [...line.text.replaceAll(/\s+/gu, ' ').trim()]
        .slice(0, MAX_CUE_LENGTH)
        .join('')
      if (text) {
        merged.set(time, text)
      }
    }
  }
  for (const { time, text } of textCues(document)) {
    merged.set(time, text)
  }
  return [...merged]
    .map(([time, text]) => ({ text, time }))
    .toSorted((a, b) => a.time - b.time)
}

/** The last line at or before `time`, or -1 before the first one. */
export const lineIndexAt = (
  lines: readonly TimedLine[],
  time: number
): number => indexAtTime(lines, time)

/** Grid rows (one second each) needed to show up to `durationMs`. */
export const gridRowCount = (durationMs: number): number =>
  Math.floor(durationMs / ROW_MS) + 1

/** Keep a timeline page small enough for the mini program view layer. */
export const TIMELINE_PAGE_ROWS = 30

export const timelinePage = (
  total: number,
  current: number
): { start: number; end: number } => {
  const start =
    Math.floor(Math.max(0, current) / TIMELINE_PAGE_ROWS) * TIMELINE_PAGE_ROWS
  return { end: Math.min(start + TIMELINE_PAGE_ROWS, total), start }
}

/** Snaps a time to the grid and keeps it within the preset. */
export const clampTime = (time: number, durationMs: number): number =>
  Math.min(
    Math.max(Math.round(time / TIME_STEP_MS) * TIME_STEP_MS, 0),
    durationMs
  )

/** Show only tenths that have begun, including on a mid-tick sync. */
export const playbackTimeAt = (elapsed: number, durationMs: number): number =>
  elapsed >= durationMs
    ? durationMs
    : Math.floor(Math.max(0, elapsed) / TIME_STEP_MS) * TIME_STEP_MS

/** Wake at the next displayed boundary, immediately if rendering missed it. */
export const nextTickDelay = (
  displayed: number,
  elapsed: number,
  durationMs: number
): number => {
  const next = Math.min(displayed + TIME_STEP_MS, durationMs)
  return Math.max(0, Math.ceil(next - elapsed))
}

const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60 * MS_PER_SECOND
const MS_PER_HOUR = 60 * MS_PER_MINUTE
const MAX_PLAIN_FIELD = 59
const CLOCK_COLON_PATTERN =
  /^(?:(?<hours>\d{1,2}):)?(?<minutes>\d{1,2}):(?<seconds>\d{2})(?:\.(?<tenth>\d))?$/u
const CLOCK_DIGITS_PATTERN = /^(?<digits>\d{1,6})(?:\.(?<tenth>\d))?$/u

const pad2 = (value: number): string => String(value).padStart(2, '0')

/** True when the player shows hours: the preset runs an hour or more. */
export const clockHasHours = (durationMs: number): boolean =>
  Math.round(durationMs / TIME_STEP_MS) * TIME_STEP_MS >= MS_PER_HOUR

/** The player shows tenths. Sync diagnostics retain millisecond precision. */
export const formatClock = (
  ms: number,
  hours: boolean,
  precision: 'tenths' | 'ms' = 'tenths'
): string => {
  const step = precision === 'ms' ? 1 : TIME_STEP_MS
  const rounded = Math.round(ms / step) * step
  const hh = Math.floor(rounded / MS_PER_HOUR)
  const mm = Math.floor((rounded % MS_PER_HOUR) / MS_PER_MINUTE)
  const ss = Math.floor((rounded % MS_PER_MINUTE) / MS_PER_SECOND)
  const fraction = String((rounded % MS_PER_SECOND) / step).padStart(
    precision === 'ms' ? 3 : 1,
    '0'
  )
  const rest = `${pad2(mm)}:${pad2(ss)}.${fraction}`
  return hours || hh > 0 ? `${pad2(hh)}:${rest}` : rest
}

const clockMs = (
  hours: number | undefined,
  minutes: number,
  seconds: number,
  tenth: number
): number | undefined => {
  // Minutes run past 59 only when no hours were typed.
  if (
    seconds > MAX_PLAIN_FIELD ||
    (hours !== undefined && minutes > MAX_PLAIN_FIELD)
  ) {
    return undefined
  }
  return (
    (((hours ?? 0) * 60 + minutes) * 60 + seconds) * MS_PER_SECOND +
    tenth * TIME_STEP_MS
  )
}

/**
 * A typed jump target in ms, or undefined when malformed. Takes
 * `(h:)mm:ss(.d)`, or digits read from the right as seconds, minutes, then
 * hours, since the number keyboard has no colon: `325.4` is 03:25.4 and
 * `14650` is 01:46:50.0.
 */
export const parseClock = (text: string): number | undefined => {
  const value = text.trim().replaceAll('：', ':').replaceAll('。', '.')
  const colon = CLOCK_COLON_PATTERN.exec(value)?.groups
  if (colon) {
    return clockMs(
      colon.hours === undefined ? undefined : Number(colon.hours),
      Number(colon.minutes),
      Number(colon.seconds),
      Number(colon.tenth ?? 0)
    )
  }
  const plain = CLOCK_DIGITS_PATTERN.exec(value)?.groups
  if (!plain) {
    return undefined
  }
  const digits = plain.digits.padStart(6, '0')
  return clockMs(
    plain.digits.length > 4 ? Number(digits.slice(0, 2)) : undefined,
    Number(digits.slice(2, 4)),
    Number(digits.slice(4)),
    Number(plain.tenth ?? 0)
  )
}

/** Song lyrics (times in seconds in the song data) as timed lines in ms. */
export const songLyricLines = (
  detail: readonly { time: number; text: string }[] = []
): TimedLine[] =>
  detail.map(({ time, text }) => ({
    text: text.trim(),
    time: Math.round(time * MS_PER_SECOND),
  }))

/** A stretch of the 时间轴 view: from one line to the next. */
export interface TimelineRow {
  start: number
  end: number
  /** Empty for a gap (前奏 / 间奏) or for an automatic 10 s stretch. */
  text: string
  /** True when the preset has no lines and the row is a fixed 10 s stretch. */
  auto: boolean
}

/** Length of the automatic stretches when a preset has no 时间轴. */
export const AUTO_ROW_MS = 10_000
const MIN_GAP_ROW_MS = 1000

/**
 * Rows of the 时间轴 view. Each line lasts until the next one; blank song
 * lines become gaps, and a gap before the first line becomes a row of its
 * own. Without any line, the preset is cut into 10 s stretches.
 */
export const timelineRows = (
  lines: readonly TimedLine[],
  durationMs: number
): TimelineRow[] => {
  const sorted = lines
    .filter((line) => line.time < Math.max(durationMs, 1))
    .toSorted((a, b) => a.time - b.time)
  if (!sorted.some((line) => line.text)) {
    const rows: TimelineRow[] = []
    for (let start = 0; start < durationMs; start += AUTO_ROW_MS) {
      rows.push({
        auto: true,
        end: Math.min(start + AUTO_ROW_MS, durationMs),
        start,
        text: '',
      })
    }
    return rows
  }
  // Drop repeated blanks so a gap is one row.
  const kept = sorted.filter(
    (line, index) => line.text || (index > 0 && sorted[index - 1]?.text)
  )
  const rows: TimelineRow[] = kept.map((line, index) => ({
    auto: false,
    end: kept[index + 1]?.time ?? durationMs,
    start: line.time,
    text: line.text,
  }))
  const [first] = rows
  if (first && first.start >= MIN_GAP_ROW_MS) {
    rows.unshift({ auto: false, end: first.start, start: 0, text: '' })
  }
  return rows.filter((row) => row.end > row.start)
}

/** The row at `time`, or -1 before the first one. */
export const rowIndexAt = (
  rows: readonly TimelineRow[],
  time: number
): number => rows.findLastIndex((row) => row.start <= time)

/** A stretch of one colour: [start, end). */
export interface ColorRun {
  color: string
  start: number
  end: number
  /** A colour point starts the run (not just the edge of a window). */
  starts: boolean
}

/** The colours lit inside [start, end), in order. */
export const runsBetween = (
  points: readonly ColorPoint[],
  start: number,
  end: number
): ColorRun[] => {
  const runs: ColorRun[] = []
  let from = start
  const first = indexAtTime(points, start)
  let color = points[first]?.color ?? OFF_COLOR
  let starts = points[first]?.time === start
  for (let index = first + 1; index < points.length; index += 1) {
    const point = points[index]
    if (!point || point.time >= end) {
      break
    }
    runs.push({ color, end: point.time, start: from, starts })
    ;({ color, time: from } = point)
    starts = true
  }
  runs.push({ color, end, start: from, starts })
  return runs
}
