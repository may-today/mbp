import { describe, expect, it } from 'bun:test'

import {
  colorStartsAt,
  emptyDocument,
  importLyrics,
  removeColorAt,
  paintFrom,
  setColorAt,
  moveTextAt,
  setCueAt,
  setSong,
  unlinkLyrics,
  setTextAt,
} from './editor.ts'
import { colorPoints, serializePreset, textCues, textNotes } from './mbp.ts'
import type { PresetDocument } from './mbp.ts'

const unwrap = (result: ReturnType<typeof setColorAt>): PresetDocument => {
  if (!result.ok) {
    throw new Error(result.message)
  }
  return result.document
}

const times = (doc: PresetDocument): string[] =>
  colorPoints(doc).map((point) => `${point.time} ${point.color}`)

describe('preset editor', () => {
  it('keeps 时间轴 and 注释 at one time apart, and moves either', () => {
    let doc = setTextAt(emptyDocument(), 1000, '副歌', 'cue')
    doc = setTextAt(doc, 1000, '  跟鼓  闪 ', 'note')
    expect(textCues(doc)).toEqual([{ kind: 'cue', text: '副歌', time: 1000 }])
    expect(textNotes(doc)).toEqual([
      { kind: 'note', text: '跟鼓 闪', time: 1000 },
    ])
    doc = moveTextAt(doc, 1000, 1100, 'note')
    expect(textNotes(doc).map((note) => note.time)).toEqual([1100])
    expect(textCues(doc).map((cue) => cue.time)).toEqual([1000])
    doc = setTextAt(doc, 1100, '', 'note')
    expect(textNotes(doc)).toEqual([])
  })

  it('adds, recolours and removes points in order', () => {
    let doc = unwrap(setColorAt(emptyDocument(), 1000, 'red4'))
    doc = unwrap(setColorAt(doc, 230, 'blu4'))
    doc = unwrap(setColorAt(doc, 1000, 'sky4'))
    expect(colorPoints(doc)).toEqual([
      { color: 'blu4', kind: 'color', time: 200 },
      { color: 'sky4', kind: 'color', time: 1000 },
    ])
    expect(colorStartsAt(doc, 1000)).toBe(true)
    doc = removeColorAt(doc, 1000)
    expect(colorPoints(doc)).toHaveLength(1)
  })

  it('keeps points 0.1 s apart', () => {
    const doc = unwrap(setColorAt(emptyDocument(), 1000, 'red4'))
    expect(setColorAt(doc, 1100, 'blu4').ok).toBe(true)
  })

  it('paints forward from the picked cell', () => {
    // At the end: the colour fills the grid, then the last cell is off.
    let doc = unwrap(paintFrom(emptyDocument(), 2000, 'red4', 9900))
    expect(times(doc)).toEqual(['2000 red4', '9900 off4'])
    // Later cells fill up to the end marker, which stays put.
    doc = unwrap(paintFrom(doc, 3000, 'blu4', 9900))
    expect(times(doc)).toEqual(['2000 red4', '3000 blu4', '9900 off4'])
    // An end marker earlier than the grid end stays where it is.
    doc = unwrap(paintFrom(doc, 5000, 'sky4', 14_900))
    expect(times(doc).slice(-2)).toEqual(['5000 sky4', '9900 off4'])
    // Past the end marker it fills to the grid end again.
    doc = unwrap(paintFrom(removeColorAt(doc, 9900), 6000, 'off4', 14_900))
    doc = unwrap(paintFrom(doc, 8000, 'grn4', 14_900))
    expect(times(doc).slice(-3)).toEqual([
      '6000 off4',
      '8000 grn4',
      '14900 off4',
    ])
    // In the middle it only recolours up to the next point.
    doc = unwrap(paintFrom(doc, 2500, 'whi4', 14_900))
    expect(times(doc)).toContain('2500 whi4')
    expect(times(doc)).toHaveLength(7)
    // Lights off before the end marker ends the timeline there.
    expect(times(unwrap(paintFrom(doc, 10_000, 'off4', 14_900))).at(-1)).toBe(
      '10000 off4'
    )
    expect(times(unwrap(paintFrom(doc, 10_000, 'off4', 14_900)))).toHaveLength(
      7
    )
    // Lights off in the middle keeps what follows.
    expect(times(unwrap(paintFrom(doc, 4000, 'off4', 14_900)))).toHaveLength(8)
    // Painting off at the end just ends there.
    expect(
      times(unwrap(paintFrom(emptyDocument(), 1000, 'off4', 9900)))
    ).toEqual(['1000 off4'])
    // The last cell still gets a short tail.
    expect(
      times(unwrap(paintFrom(emptyDocument(), 9900, 'red4', 9900)))
    ).toEqual(['9900 red4', '10000 off4'])
  })

  it('sets, trims and clears text cues', () => {
    let doc = setCueAt(emptyDocument(), 2000, '  副歌  全场 ')
    expect(textCues(doc)).toEqual([
      { kind: 'cue', text: '副歌 全场', time: 2000 },
    ])
    doc = setCueAt(doc, 2000, '')
    expect(textCues(doc)).toEqual([])
    doc = setCueAt(doc, 0, 'x'.repeat(50))
    expect(textCues(doc)[0]?.text).toHaveLength(50)
  })

  it('links lyrics without copying or replacing cues', () => {
    const doc = importLyrics(
      setCueAt(
        setCueAt(emptyDocument('juejiang'), 1000, '自己的'),
        2000,
        '保留这句'
      ),
      'juejiang'
    )
    expect(doc.lyrics).toBe('juejiang')
    expect(textCues(doc).map(({ time, text }) => [time, text])).toEqual([
      [1000, '自己的'],
      [2000, '保留这句'],
    ])
    expect(serializePreset(doc)).toContain('@lyrics juejiang\n')
    const unlinked = unlinkLyrics(doc)
    expect(unlinked.lyrics).toBeUndefined()
    expect(unlinked.song).toBe('juejiang')
    expect(unlinked.entries).toEqual(doc.entries)
    expect(serializePreset(unlinked)).not.toContain('@lyrics')
  })

  it('links and unlinks the song', () => {
    const doc = setSong(emptyDocument(), 'juejiang')
    expect(serializePreset(doc)).toBe('@mbp 1\n@song juejiang\n\n')
    expect(serializePreset(setSong(doc, undefined))).toBe('@mbp 1\n\n')
    const linked = importLyrics(doc, 'juejiang')
    expect(setSong(linked, 'wenrou').lyrics).toBe('wenrou')
    expect(setSong(linked, undefined).lyrics).toBeUndefined()
  })
})
