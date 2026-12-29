import { describe, expect, it } from 'bun:test'

import {
  formatDuration,
  presetSwatch,
  songShelf,
  stripRuns,
} from './display.ts'

describe('preset display', () => {
  it('formats durations as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(65_400)).toBe('1:05')
    expect(formatDuration(272_000)).toBe('4:32')
  })

  it('maps colour names to swatches', () => {
    expect(presetSwatch('red4')).toEqual({ color: '#ef4444', kind: 'color' })
    expect(presetSwatch('off4')).toEqual({ kind: 'off' })
    expect(presetSwatch('rai4')).toEqual({ kind: 'rainbow' })
    expect(presetSwatch('nope')).toEqual({ kind: 'off' })
  })

  it('merges equal neighbours in a strip', () => {
    expect(stripRuns(['off4', 'red4', 'red4', 'blu4', 'red4'])).toEqual([
      { length: 1, name: 'off4', start: 0 },
      { length: 2, name: 'red4', start: 1 },
      { length: 1, name: 'blu4', start: 3 },
      { length: 1, name: 'red4', start: 4 },
    ])
  })
})

describe('songShelf', () => {
  it('groups presets by song, most first, newest first on ties', () => {
    const shelf = songShelf(
      [
        { song: 'a', strip: ['red4'] },
        { song: null, strip: [] },
        { song: 'b', strip: ['blu4'] },
        { song: 'b', strip: ['sky4'] },
        { song: 'c', strip: ['pur4'] },
        { song: 'b', strip: ['off4'] },
      ],
      2
    )
    expect(shelf).toEqual([
      { count: 3, song: 'b', strips: [['blu4'], ['sky4']] },
      { count: 1, song: 'a', strips: [['red4']] },
      { count: 1, song: 'c', strips: [['pur4']] },
    ])
  })
})
