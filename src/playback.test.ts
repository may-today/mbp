import { describe, expect, it } from 'bun:test'

import { parsePreset } from './mbp.ts'
import {
  clampTime,
  clockHasHours,
  fieldColorByName,
  formatClock,
  gridRowCount,
  lineIndexAt,
  nextTickDelay,
  parseClock,
  playbackTimeAt,
  presetLines,
  rowIndexAt,
  runsBetween,
  songLyricLines,
  timelinePage,
  timelineRows,
} from './playback.ts'

const lyrics = [
  { text: '第一句', time: 1000 },
  { text: ' ', time: 2000 },
  { text: '第二句', time: 3000 },
]

describe('preset playback', () => {
  it('shows the preset text cues', () => {
    const { document } = parsePreset(
      '@mbp 1\n00:00.5 red4\n00:02.0 > 举高\n00:04.0 off4\n'
    )
    expect(presetLines(document)).toEqual([{ text: '举高', time: 2000 }])
  })

  it('shows no text when the preset has no cues', () => {
    const { document } = parsePreset('@mbp 1\n00:00.5 red4\n')
    expect(presetLines(document)).toEqual([])
  })

  it('merges current linked lyrics and gives authored cues priority', () => {
    const { document } = parsePreset(
      '@mbp 1\n@lyrics juejiang\n00:01.0 > 自己的\n'
    )
    expect(
      presetLines(document, [
        { text: '旧歌词', time: 1000 },
        { text: ' 第二句 ', time: 2049 },
      ])
    ).toEqual([
      { text: '自己的', time: 1000 },
      { text: '第二句', time: 2000 },
    ])
    expect(
      presetLines(document, [
        { text: '新歌词', time: 1000 },
        { text: '更新后的第二句', time: 3000 },
      ])
    ).toEqual([
      { text: '自己的', time: 1000 },
      { text: '更新后的第二句', time: 3000 },
    ])
    const unlinked = parsePreset('@mbp 1\n00:01.0 > 自己的\n').document
    expect(presetLines(unlinked, lyrics)).toEqual([
      { text: '自己的', time: 1000 },
    ])
  })

  it('finds the current line', () => {
    expect(lineIndexAt(lyrics, 500)).toBe(-1)
    expect(lineIndexAt(lyrics, 1000)).toBe(0)
    expect(lineIndexAt(lyrics, 9000)).toBe(2)
  })

  it('sizes and clamps the grid', () => {
    expect(gridRowCount(0)).toBe(1)
    expect(gridRowCount(4300)).toBe(5)
    expect(clampTime(-300, 4300)).toBe(0)
    expect(clampTime(1234, 4300)).toBe(1200)
    expect(clampTime(9000, 4300)).toBe(4300)
  })

  it('keeps a long timeline on bounded pages', () => {
    expect(timelinePage(900, 0)).toEqual({ end: 30, start: 0 })
    expect(timelinePage(900, 30)).toEqual({ end: 60, start: 30 })
    expect(timelinePage(125, 124)).toEqual({ end: 125, start: 120 })
  })

  it('looks up broadcast packets by name', () => {
    expect(fieldColorByName('red4')?.id).toBe('0')
    expect(fieldColorByName('nope')).toBeUndefined()
  })

  it('reads song lyric times in seconds', () => {
    expect(songLyricLines([{ text: ' 当 ', time: 41.5 }])).toEqual([
      { text: '当', time: 41_500 },
    ])
  })

  it('builds 时间轴 rows with a leading gap and one row per blank run', () => {
    const rows = timelineRows(
      [
        { text: '第一句', time: 3000 },
        { text: '', time: 5000 },
        { text: '', time: 6000 },
        { text: '第二句', time: 8000 },
      ],
      10_000
    )
    expect(rows).toEqual([
      { auto: false, end: 3000, start: 0, text: '' },
      { auto: false, end: 5000, start: 3000, text: '第一句' },
      { auto: false, end: 8000, start: 5000, text: '' },
      { auto: false, end: 10_000, start: 8000, text: '第二句' },
    ])
    expect(rowIndexAt(rows, 5200)).toBe(2)
  })

  it('cuts a preset without lines into 10 s rows', () => {
    const rows = timelineRows([], 25_000)
    expect(rows.map((row) => [row.start, row.end, row.auto])).toEqual([
      [0, 10_000, true],
      [10_000, 20_000, true],
      [20_000, 25_000, true],
    ])
  })
})

describe('player clock', () => {
  it('waits only for the remaining part of the first tenth after sync', () => {
    const time = playbackTimeAt(90_075, 120_000)
    expect(time).toBe(90_000)
    expect(nextTickDelay(time, 90_075, 120_000)).toBe(25)
    expect(nextTickDelay(time, 90_099.5, 120_000)).toBe(1)
    expect(playbackTimeAt(90_100, 120_000)).toBe(90_100)
  })

  it('skips missed ticks and realigns after a late render or a page hide', () => {
    expect(nextTickDelay(90_000, 90_487, 120_000)).toBe(0)
    const time = playbackTimeAt(90_487, 120_000)
    expect(time).toBe(90_400)
    expect(nextTickDelay(time, 90_487, 120_000)).toBe(13)
    expect(nextTickDelay(90_500, 90_500, 120_000)).toBe(100)
  })

  it('stops at the exact end even if the last tenth is incomplete', () => {
    expect(nextTickDelay(120_000, 120_022, 120_063)).toBe(41)
    expect(playbackTimeAt(120_062, 120_063)).toBe(120_000)
    expect(playbackTimeAt(120_063, 120_063)).toBe(120_063)
    expect(playbackTimeAt(120_200, 120_063)).toBe(120_063)
  })

  it('keeps the compensation visible in sync diagnostics without rounding to tenths', () => {
    expect(formatClock(2_238_136, true, 'ms')).toBe('00:37:18.136')
    expect(formatClock(2_238_136 + 321, true, 'ms')).toBe('00:37:18.457')
    expect(formatClock(3_600_005, true, 'ms')).toBe('01:00:00.005')
  })

  it('shows tenths, with hours for presets of an hour or more', () => {
    expect(formatClock(205_400, false)).toBe('03:25.4')
    expect(formatClock(205_400, true)).toBe('00:03:25.4')
    expect(formatClock(6_410_000, false)).toBe('01:46:50.0')
    expect(clockHasHours(3_599_900)).toBe(false)
    expect(clockHasHours(3_599_960)).toBe(true)
  })

  it('reads typed times with or without colons', () => {
    expect(parseClock('03:25.4')).toBe(205_400)
    expect(parseClock('3:25')).toBe(205_000)
    expect(parseClock('01:46:50.0')).toBe(6_410_000)
    expect(parseClock('1：46：50。3')).toBe(6_410_300)
    expect(parseClock('325.4')).toBe(205_400)
    expect(parseClock('14650')).toBe(6_410_000)
    expect(parseClock('7.5')).toBe(7500)
    expect(parseClock('75:00')).toBe(4_500_000)
  })

  it('rejects malformed times', () => {
    for (const text of [
      '',
      '90',
      '3:5',
      '3:25.45',
      '1:75:00',
      '17500',
      '12a',
      '1234567',
      '.5',
    ]) {
      expect(parseClock(text)).toBeUndefined()
    }
  })
})

describe('runsBetween', () => {
  const { document } = parsePreset(
    '@mbp 1\n00:01.0 red4\n00:02.0 blu4\n00:03.0 off4\n'
  )
  const points = document.entries.filter((entry) => entry.kind === 'color')

  it('cuts runs at the window edges, marking only those a point starts', () => {
    expect(runsBetween(points, 1500, 2500)).toEqual([
      { color: 'red4', end: 2000, start: 1500, starts: false },
      { color: 'blu4', end: 2500, start: 2000, starts: true },
    ])
    expect(runsBetween(points, 2000, 4000)).toEqual([
      { color: 'blu4', end: 3000, start: 2000, starts: true },
      { color: 'off4', end: 4000, start: 3000, starts: true },
    ])
  })

  it('is off before the first point', () => {
    expect(runsBetween(points, 0, 1000)).toEqual([
      { color: 'off4', end: 1000, start: 0, starts: false },
    ])
  })
})
