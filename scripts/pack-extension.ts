import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const EXCLUDED_FILES = new Set(['README.md'])

export interface PackExtensionOptions {
  sourceDir: string
  outFile: string
  folderName?: string
}

export interface PackExtensionResult {
  version: string
  files: string[]
  outFile: string
}

/** 列出需要打入扩展压缩包的文件（跳过隐藏文件与文档） */
export function listExtensionFiles(sourceDir: string): string[] {
  const files = readdirSync(sourceDir)
    .filter(name => !name.startsWith('.') && !EXCLUDED_FILES.has(name))
    .sort()

  if (!files.includes('manifest.json')) {
    throw new Error(`扩展目录缺少 manifest.json：${sourceDir}`)
  }

  return files
}

/** 读取并校验 manifest.json 中的版本号 */
export function readExtensionVersion(sourceDir: string): string {
  const manifest: unknown = JSON.parse(readFileSync(join(sourceDir, 'manifest.json'), 'utf8'))
  if (
    typeof manifest !== 'object'
    || manifest === null
    || !('version' in manifest)
    || typeof manifest.version !== 'string'
    || !manifest.version.trim()
  ) {
    throw new Error(`manifest.json 缺少有效的 version 字段：${sourceDir}`)
  }

  return manifest.version.trim()
}

/** 将 Chrome 扩展目录打包为包含单一顶层文件夹的 zip 归档 */
export function packExtension(options: PackExtensionOptions): PackExtensionResult {
  const { sourceDir, outFile, folderName = 'yixuan-start-newtab' } = options
  const version = readExtensionVersion(sourceDir)
  const files = listExtensionFiles(sourceDir)
  const resolvedOut = resolve(outFile)

  mkdirSync(dirname(resolvedOut), { recursive: true })
  const stageRoot = mkdtempSync(join(tmpdir(), 'pack-ext-'))
  const stageDir = join(stageRoot, folderName)

  try {
    mkdirSync(stageDir, { recursive: true })
    for (const file of files) {
      cpSync(join(sourceDir, file), join(stageDir, file), { recursive: true })
    }
    rmSync(resolvedOut, { force: true })
    execFileSync('zip', ['-r', '-q', resolvedOut, folderName], { cwd: stageRoot })
  } finally {
    rmSync(stageRoot, { recursive: true, force: true })
  }

  return { version, files, outFile: resolvedOut }
}

function main(): void {
  const sourceDir = fileURLToPath(new URL('../extensions/newtab', import.meta.url))
  const outFile = fileURLToPath(new URL('../dist/yixuan-start-newtab.zip', import.meta.url))
  const result = packExtension({ sourceDir, outFile })
  console.info(`[extension] 已打包 v${result.version}（${result.files.length} 个文件）-> ${relative(process.cwd(), result.outFile)}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main()
}
