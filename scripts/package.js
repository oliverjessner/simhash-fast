import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hashText } from '../index.js'
import pkg from '../package.json' with { type: 'json' }

const project = mkdtempSync(join(tmpdir(), 'simhash-consumer-'))
const node = (args, cwd = project) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }).trim()
const npm = (args, cwd) => node([process.env.npm_execpath, ...args,
  '--offline', '--ignore-scripts', '--no-fund', '--no-audit'], cwd)

try {
  const output = npm(['pack', '--json', '--pack-destination', project], process.cwd())
  const [tar] = Object.values(JSON.parse(output))
  const files = ['LICENSE', 'README.md', 'bin/simhash-fast.js', 'index.d.ts', 'index.js',
    'llms.txt', 'llms-full.txt', 'package.json', 'schemas/cli-input.json', 'schemas/cli-output.json']
  assert.deepEqual(tar.files.map(file => file.path).sort(), files.sort())
  assert.equal(tar.version, pkg.version)
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'consumer', private: true }))
  npm(['install', './' + tar.filename])
  const installed = JSON.parse(node(['-p', "JSON.stringify(require('simhash-fast/package.json'))"]))
  assert.equal(installed.version, pkg.version)
  assert.deepEqual(installed.dependencies ?? {}, {})
  const hash = hashText('Hello world')
  assert.equal(node(['--input-type=module', '-e',
    "import { hashText } from 'simhash-fast'; console.log(hashText('Hello world'))"]), hash)
  assert.equal(node(['--input-type=commonjs', '-e',
    "console.log(require('simhash-fast').hashText('Hello world'))"]), hash)
  const bin = join(project, 'node_modules', '.bin', 'simhash-fast')
  assert.ok(existsSync(process.platform === 'win32' ? bin + '.cmd' : bin))
  const cli = process.platform === 'win32' ? 'node_modules/simhash-fast/bin/simhash-fast.js' : bin
  assert.equal(node([cli, '--version']), pkg.version)
  assert.deepEqual(JSON.parse(node([cli, 'hash', '--json', 'Hello world'])), { hash })
  writeFileSync(join(project, 'consumer.mts'), [
    "import { hashText, type Packed } from 'simhash-fast'",
    "const fp: Packed = hashText('news', { packed: true })"
  ].join('\n'))
  node([join(process.cwd(), 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
    '--module', 'nodenext', '--target', 'esnext', 'consumer.mts'])
  console.log(JSON.stringify({ package: tar.id, packedBytes: tar.size, unpackedBytes: tar.unpackedSize,
    files: tar.entryCount, integrity: tar.integrity, installed: true }))
} finally {
  rmSync(project, { recursive: true, force: true })
}
