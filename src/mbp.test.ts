import { describe, expect, it } from 'bun:test'

import {
  colorAt,
  colorPoints,
  formatTime,
  isLegacyText,
  parsePreset,
  parseTime,
  presetDuration,
  presetStrip,
  serializePreset,
  textCues,
  textNotes,
} from './mbp.ts'

const sample = `@mbp 1
@song juejiang

# 副歌
01:38.4 skyT
01:38.4 > 副歌！全场举高
01:42.0 blu4
02:04.0 off4
`

describe('MBP times', () => {
  it('parses minute and hour forms', () => {
    expect(parseTime('01:38.4')).toBe(98_400)
    expect(parseTime('1:38.4')).toBe(98_400)
    expect(parseTime('00:05')).toBe(5000)
    expect(parseTime('1:02:03.5')).toBe(3_723_500)
    expect(parseTime('75:00.0')).toBe(4_500_000)
  })

  it('rejects malformed times', () => {
    expect(parseTime('01:60.0')).toBeUndefined()
    expect(parseTime('1:60:00.0')).toBeUndefined()
    expect(parseTime('98400')).toBeUndefined()
    expect(parseTime('a:bc')).toBeUndefined()
  })

  it('formats on the 0.1 s grid', () => {
    expect(formatTime(0)).toBe('00:00.0')
    expect(formatTime(98_400)).toBe('01:38.4')
    expect(formatTime(3_723_500)).toBe('1:02:03.5')
  })
})

describe('parsePreset', () => {
  it('reads headers, points, cues and comments', () => {
    const { document, errors, legacy } = parsePreset(sample)
    expect(errors).toEqual([])
    expect(legacy).toBe(false)
    expect(document.song).toBe('juejiang')
    expect(colorPoints(document).map((p) => p.color)).toEqual([
      'skyT',
      'blu4',
      'off4',
    ])
    expect(textCues(document)).toEqual([
      { kind: 'cue', text: '副歌！全场举高', time: 98_400 },
    ])
    expect(document.entries[0]).toEqual({
      kind: 'comment',
      text: '副歌',
      time: 98_400,
    })
  })

  it('round-trips through serializePreset', () => {
    const { document } = parsePreset(sample)
    expect(serializePreset(document)).toBe(sample)
  })

  it('round-trips a lyric link without embedding lyric lines', () => {
    const source = '@mbp 1\n@song juejiang\n@lyrics juejiang\n\n00:01.0 red4\n'
    const { document, errors } = parsePreset(source)
    expect(errors).toEqual([])
    expect(document.lyrics).toBe('juejiang')
    expect(serializePreset(document)).toBe(source)
    expect(parsePreset('@mbp 1\n@lyrics !').errors).toEqual([
      { line: 2, message: '@lyrics 后面需要歌曲 ID' },
    ])
  })

  it('sorts lines and keeps a comment with the line under it', () => {
    const { document } = parsePreset(
      '@mbp 1\n00:10.0 red4\n# 开场\n00:01.0 blu4\n# 结尾'
    )
    expect(serializePreset(document)).toBe(
      '@mbp 1\n\n# 开场\n00:01.0 blu4\n00:10.0 red4\n# 结尾\n'
    )
  })

  it('reports problems with line numbers', () => {
    const { errors } = parsePreset(
      [
        '@mbp 1',
        '@length 05:00.0',
        '00:01.0 blu5',
        '00:02.05 red4',
        '00:03.0 red4',
        '00:03.1 blu4',
        '00:04.0 >',
        `00:05.0 > ${'字'.repeat(61)}`,
        'abc red4',
      ].join('\n')
    )
    expect(errors.map((error) => error.line)).toEqual([2, 3, 4, 7, 8, 9])
    expect(errors[1]?.message).toBe('blu5 不在场控颜色表里')
    expect(errors[3]?.message).toBe('文字不能为空')
  })

  it('rejects two colours at one time', () => {
    const { errors } = parsePreset('@mbp 1\n00:01.0 red4\n00:01.0 blu4')
    expect(errors).toEqual([{ line: 3, message: '00:01.0 已经有一个颜色' }])
  })

  it('reads timed notes and writes them after cues', () => {
    const text = '@mbp 1\n00:01.0 # 第二拍再闪\n00:01.0 red4\n00:01.0 > 举高'
    const { document, errors } = parsePreset(text)
    expect(errors).toEqual([])
    expect(textNotes(document)).toEqual([
      { kind: 'note', text: '第二拍再闪', time: 1000 },
    ])
    expect(textCues(document)).toHaveLength(1)
    expect(serializePreset(document)).toBe(
      '@mbp 1\n\n00:01.0 red4\n00:01.0 > 举高\n00:01.0 # 第二拍再闪\n'
    )
  })

  it('rejects an empty note', () => {
    const { errors } = parsePreset('@mbp 1\n00:01.0 #')
    expect(errors).toEqual([{ line: 2, message: '文字不能为空' }])
  })

  it('allows a colour and a cue at the same time', () => {
    const { errors } = parsePreset('@mbp 1\n00:01.0 red4\n00:01.0 > 举高')
    expect(errors).toEqual([])
  })
})

describe('legacy text', () => {
  const legacy = `0,off4
// 前奏
800,red2
850,blu4
18500,skyT
19000,off4`

  it('is detected', () => {
    expect(isLegacyText(legacy)).toBe(true)
    expect(isLegacyText(sample)).toBe(false)
    expect(isLegacyText('')).toBe(false)
  })

  it('converts to MBP, retaining points on the 0.1 s grid', () => {
    const { document, legacy: wasLegacy, errors } = parsePreset(legacy)
    expect(wasLegacy).toBe(true)
    expect(errors).toEqual([])
    expect(serializePreset(document)).toBe(
      '@mbp 1\n\n00:00.0 off4\n# 前奏\n00:00.8 red2\n00:00.9 blu4\n00:18.5 skyT\n00:19.0 off4\n'
    )
  })

  it('imports copied legacy text with a Markdown code fence', () => {
    const copied = '```yaml\n0,off4\n4800,pur1\n5000,pur2\n5400,off4\n```'
    expect(isLegacyText(copied)).toBe(true)
    const { document, errors, legacy: wasLegacy } = parsePreset(copied)
    expect(errors).toEqual([])
    expect(wasLegacy).toBe(true)
    expect(
      colorPoints(document).map(({ time, color }) => [time, color])
    ).toEqual([
      [0, 'off4'],
      [4800, 'pur1'],
      [5000, 'pur2'],
      [5400, 'off4'],
    ])
  })

  it('converts a period accidentally used as the final colour separator', () => {
    const copied =
      '```yaml\n250200,whi4\n251800.whiT\n253000,pur4\n254800,off4\n```'
    expect(isLegacyText(copied)).toBe(true)
    const { document, errors, legacy: wasLegacy } = parsePreset(copied)
    expect(errors).toEqual([])
    expect(wasLegacy).toBe(true)
    expect(colorPoints(document).map(({ color }) => color)).toEqual([
      'whi4',
      'whiT',
      'pur4',
      'off4',
    ])
  })

  it('reports the line number of another malformed legacy line', () => {
    const copied = '0,off4\n4800,pur1\n5000 pur2\n5400,off4'
    expect(isLegacyText(copied)).toBe(true)
    expect(parsePreset(copied).errors).toEqual([
      { line: 3, message: '旧版格式应为「毫秒,颜色名」' },
    ])
  })
})

describe('derived values', () => {
  const { document } = parsePreset(
    '@mbp 1\n00:01.0 red4\n00:03.0 blu4\n00:04.0 off4\n00:04.0 > 收'
  )

  it('ends at the last light point', () => {
    expect(presetDuration(document)).toBe(4000)
    expect(presetDuration({ entries: [] })).toBe(0)
  })

  it('finds the colour lit at a time', () => {
    const points = colorPoints(document)
    expect(colorAt(points, 500)).toBe('off4')
    expect(colorAt(points, 1000)).toBe('red4')
    expect(colorAt(points, 3999)).toBe('blu4')
    expect(colorAt(points, 9000)).toBe('off4')
  })

  it('builds a strip across the preset duration', () => {
    expect(presetStrip(document, 4)).toEqual(['off4', 'red4', 'red4', 'blu4'])
    expect(presetStrip(document)).toHaveLength(48)
    expect(presetStrip({ entries: [] }, 2)).toEqual(['off4', 'off4'])
  })

  it('weights off at half duration inside each strip segment', () => {
    const { document: flashing } = parsePreset(
      [
        '@mbp 1',
        '00:00.0 red4',
        '00:00.4 off4',
        '00:01.0 blu2',
        '00:01.2 off4',
        '00:03.0 off4',
      ].join('\n')
    )
    expect(presetStrip(flashing, 3)).toEqual(['red4', 'off4', 'off4'])
  })
})
