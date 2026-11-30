import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { listExtensionFiles, packExtension, readExtensionVersion } from '~~/scripts/pack-extension'

const tempDirs: string[] = []

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ext-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('listExtensionFiles', () => {
  it('排除 README.md 与隐藏文件并按字母序返回', () => {
    const dir = createTempDir()
    writeFileSync(join(dir, 'manifest.json'), '{"version":"1.0.0"}')
    writeFileSync(join(dir, 'newtab.js'), '')
    writeFileSync(join(dir, 'README.md'), '# ignore')
    writeFileSync(join(dir, '.DS_Store'), '')

    expect(listExtensionFiles(dir)).toEqual(['manifest.json', 'newtab.js'])
  })

  it('缺少 manifest.json 时抛出错误', () => {
    const dir = createTempDir()
    writeFileSync(join(dir, 'newtab.js'), '')

    expect(() => listExtensionFiles(dir)).toThrow(/manifest\.json/)
  })
})

describe('readExtensionVersion', () => {
  it('读取并去除首尾空白的 version', () => {
    const dir = createTempDir()
    writeFileSync(join(dir, 'manifest.json'), '{"version":" 1.2.3 "}')

    expect(readExtensionVersion(dir)).toBe('1.2.3')
  })

  it('version 缺失或为空白时抛出错误', () => {
    const dir = createTempDir()
    writeFileSync(join(dir, 'manifest.json'), '{}')
    expect(() => readExtensionVersion(dir)).toThrow(/version/)

    writeFileSync(join(dir, 'manifest.json'), '{"version":"   "}')
    expect(() => readExtensionVersion(dir)).toThrow(/version/)
  })
})

describe('packExtension', () => {
  it('打包真实扩展目录并包含在单一顶层目录中', () => {
    const outDir = createTempDir()
    const outFile = join(outDir, 'yixuan-start-newtab.zip')
    const result = packExtension({
      sourceDir: join(process.cwd(), 'extensions/newtab'),
      outFile
    })

    expect(result.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(result.files).toEqual(['icon.png', 'manifest.json', 'newtab.css', 'newtab.html', 'newtab.js'])

    const entries = execFileSync('unzip', ['-Z1', result.outFile], { encoding: 'utf8' })
      .trim()
      .split('\n')

    expect(entries).toContain('yixuan-start-newtab/manifest.json')
    expect(entries).toContain('yixuan-start-newtab/newtab.js')
    expect(entries.some(entry => entry.endsWith('README.md'))).toBe(false)
  })
})
