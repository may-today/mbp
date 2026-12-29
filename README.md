# @may-today/mbp

Parser, serializer and timing helpers for MBP 1 (Mayday Blue Preset), the text format Mayday Blue uses for lightstick presets.

```sh
npm install @may-today/mbp
```

The package ships ES modules with TypeScript types and has no dependencies.

## The format

An MBP 1 preset is plain text, one entry per line:

```text
@mbp 1
@song juejiang
@lyrics juejiang
# 副歌
01:38.4 skyT
01:38.4 > 副歌！全场举高
01:38.6 # 第二拍再闪一次
```

- `@mbp 1` declares the version. `@song` links a song by slug, and `@lyrics` merges that song's lyrics into the timeline.
- Times are `mm:ss.d` or `h:mm:ss.d`, on a 0.1 s grid. Two colours must be at least 0.1 s apart.
- After the time comes a colour name such as `red4` or `skyT`, a cue after `> ` that is shown while playing, or a note after `# ` that only editors show.
- A line starting with `#` is a comment; it stays attached to the next timed line.
- Each colour holds until the next one, and the preset ends at its last colour. Before the first colour the lights are off (`off4`).
- The legacy `milliseconds,colour` format is converted when parsed.

## Parse and play

```ts
import {
  colorAt,
  colorPoints,
  parsePreset,
  presetDuration,
  serializePreset,
} from '@may-today/mbp'

const { document, errors, legacy } = parsePreset(text)
if (errors.length > 0) {
  // Each error has a 1-based `line` and a `message` in Chinese, ready to show.
  console.error(errors)
}

const points = colorPoints(document)
colorAt(points, 98_400) // 'skyT'
presetDuration(document) // ms of the last colour point

serializePreset(document) // normalized MBP 1 text, sorted, one entry per line
```

`parsePreset` never throws: it returns the entries it could read together with every problem it found.

## Modules

| Import | Contents |
| --- | --- |
| `@may-today/mbp` | Types (`PresetDocument`, `Entry`, `ColorPoint`, `TextCue`, `TextNote`, `ParseIssue`), `parsePreset`, `serializePreset`, `parseTime`, `formatTime`, `sortEntries`, `colorPoints`, `textCues`, `textNotes`, `presetDuration`, `colorAt`, `indexAtTime`, `presetStrip`, `isColorName`, and constants such as `TIME_STEP_MS`, `MIN_POINT_GAP_MS`, `MAX_CUE_LENGTH`, `OFF_COLOR` |
| `@may-today/mbp/fix` | `fixPresetText`: repairs common typing slips (full-width punctuation, a comma after the time, upper-case colour names, a colour on the line below its time) |
| `@may-today/mbp/editor` | Immutable edits: `setColorAt`, `removeColorAt`, `paintFrom`, `setTextAt`, `setCueAt`, `moveTextAt`, `importLyrics`, `unlinkLyrics`, `setSong`, `emptyDocument`, `snapTime` |
| `@may-today/mbp/field-colors` | The colour names with preview colours: `solidColumns` (seven hues, four steps), `flashColors`, `specialColors` |
| `@may-today/mbp/playback` | Player and view helpers: `presetLines` (cues merged with lyrics), `songLyricLines`, `lineIndexAt`, `timelineRows`, `rowIndexAt`, `runsBetween`, `timelinePage`, `gridRowCount`, `clampTime`, `fieldColorByName`, and the player clock: `playbackTimeAt`, `nextTickDelay`, `clockHasHours`, `formatClock`, `parseClock` |
| `@may-today/mbp/display` | List previews: `presetSwatch`, `formatDuration`, `stripRuns`, `songShelf` |

### Editing

Edits return a new document. Colour edits return `{ ok: false, message }` when they would break the 0.1 s gap:

```ts
import { setColorAt, setCueAt } from '@may-today/mbp/editor'

const result = setColorAt(document, 12_000, 'blu4')
if (result.ok) {
  const next = setCueAt(result.document, 12_000, '主歌')
}
```

### Timeline views

```ts
import {
  presetLines,
  runsBetween,
  songLyricLines,
  timelineRows,
} from '@may-today/mbp/playback'

const lines = presetLines(document, songLyricLines(song.lyrics)) // lyrics only merge when @lyrics is set
const rows = timelineRows(lines, presetDuration(document)) // one row per line, or 10 s stretches without lines
const runs = runsBetween(colorPoints(document), rows[0].start, rows[0].end) // colours within a row
```

## Development

```sh
bun install
bun test
bun run typecheck
bun run build        # writes dist/
bun run check:dist   # checks the files that would be published
```

To try a change in an app before releasing, install the local checkout there with `bun add file:../mbp`, then switch back to the version.

## Releasing

Apps pin exact versions. A change to the format or its validation rules is a major release, and every app that parses presets, including the `preset` cloud function that validates uploads, should be upgraded together.

Older mini program builds treat an unknown `@` header as an error. Before adding a new header, release a version that only warns about unknown headers and wait for it to roll out.

```sh
npm version patch    # or minor / major
npm publish          # prepublishOnly runs typecheck, tests, build and check:dist
git push --follow-tags
```
