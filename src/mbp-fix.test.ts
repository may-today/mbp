import { describe, expect, it } from 'bun:test'

import { fixPresetText } from './mbp-fix.ts'
import { parsePreset } from './mbp.ts'

const messages = (text: string): string[] =>
  parsePreset(text).errors.map((issue) => issue.message)

describe('fixPresetText', () => {
  it('repairs a comma after the time and upper-case codes', () => {
    const result = fixPresetText('@mbp 1\n00:03.5, pur3\n00:05.4，BLU3\n')
    expect(result).toEqual({
      count: 2,
      text: '@mbp 1\n00:03.5 pur3\n00:05.4 blu3\n',
    })
  })

  it('joins a time with the colour left alone on the next line', () => {
    const result = fixPresetText('00:01.6,\nblu3\n00:03.2 skyT')
    expect(result).toEqual({ count: 1, text: '00:01.6 blu3\n00:03.2 skyT' })
  })

  it('turns full-width punctuation in the time into ASCII only', () => {
    const result = fixPresetText('00：11．6 off4\n00:12.0 > 你好，世界')
    expect(result.text).toBe('00:11.6 off4\n00:12.0 > 你好，世界')
    expect(result.count).toBe(1)
  })

  it('leaves lines it cannot be sure about', () => {
    const text = '00:01.6 nope\nblu3\n# 注释'
    expect(fixPresetText(text)).toEqual({ count: 0, text })
  })

  it('makes the screenshot text parse', () => {
    const text =
      '@mbp 1\n\n00:01.4 gre4\n00:01.6,\nblu3\n00:03.2 skyT\n00:03.5, pur3\n00:05.4, blu3\n00:11.6, off4\n'
    expect(parsePreset(fixPresetText(text).text).errors).toEqual([])
  })
})

describe('time messages', () => {
  it('names a comma after the time', () => {
    expect(messages('00:01.6, blu3')).toEqual(['时间后面不用逗号'])
  })

  it('names a line without a time', () => {
    expect(messages('blu3')).toEqual(['这一行缺少时间'])
  })

  it('names full-width punctuation', () => {
    expect(messages('00：01.6 blu3')).toEqual(['时间里用了中文标点'])
  })
})
