/**
 * Fails when the published package could carry field-control secrets: a
 * 16-byte colour packet written as hex, the packet generator, or any file
 * outside dist/. Run after `bun run build`; prepublishOnly and CI run it.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const ALLOWED_FILES = /^(?:dist\/.+\.(?:js|d\.ts)|package\.json|README\.md)$/u
const FORBIDDEN = [
  { pattern: /[0-9a-f]{32}/iu, reason: '16 字节颜色包（32 位十六进制）' },
  {
    pattern: /encryptBlock|WebAssembly|packet-engine/u,
    reason: '颜色包生成代码',
  },
  {
    pattern: /(?:from|import)\s*\(?\s*['"][^'"]*(?:lightstick|\.wasm)/u,
    reason: '引用了场控或 wasm 模块',
  },
]

const [pack] = JSON.parse(
  execFileSync('npm', ['pack', '--dry-run', '--json'], { encoding: 'utf8' })
) as [{ files: { path: string }[] }]
const problems: string[] = []
for (const { path } of pack.files) {
  if (!ALLOWED_FILES.test(path)) {
    problems.push(`${path}：不应发布`)
    continue
  }
  // The README names the forbidden things on purpose; only code is scanned.
  if (!path.startsWith('dist/')) {
    continue
  }
  const text = readFileSync(path, 'utf8')
  for (const { pattern, reason } of FORBIDDEN) {
    if (pattern.test(text)) {
      problems.push(`${path}：${reason}`)
    }
  }
}
if (problems.length > 0) {
  process.stderr.write(`发布内容检查失败：\n${problems.join('\n')}\n`)
  process.exit(1)
}
process.stdout.write(`发布内容检查通过，共 ${pack.files.length} 个文件。\n`)
