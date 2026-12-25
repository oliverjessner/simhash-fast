import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { hashText, similarity } from '../index.js'
import pkg from '../package.json' with { type: 'json' }
import input from '../schemas/cli-input.json' with { type: 'json' }
import output from '../schemas/cli-output.json' with { type: 'json' }

const cli = fileURLToPath(new URL('../bin/simhash-fast.js', import.meta.url))
const ajv = new Ajv2020({ strict: true })
ajv.addSchema(input, 'input')
const record = ajv.getSchema('input')
const invocation = ajv.getSchema('input#/$defs/invocation')
const validOutput = ajv.compile(output)

function dir(t) {
  const path = mkdtempSync(join(tmpdir(), 'simhash cli-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  return path
}

function parse(line) {
  const value = JSON.parse(line)
  assert.ok(validOutput(value), ajv.errorsText(validOutput.errors))
  return value
}

function run(args, stdin = '', expected = 0) {
  const result = spawnSync(process.execPath, [cli, ...args], { input: stdin, encoding: 'utf8' })
  assert.ifError(result.error)
  assert.equal(result.status, expected, JSON.stringify({ args, stderr: result.stderr }))
  if (expected < 2) assert.equal(result.stderr, '')
  return result.stdout
}

function fails(args, stdin, code, status = 2, prior = '') {
  const result = spawnSync(process.execPath, [cli, ...args], { input: stdin, encoding: 'utf8' })
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr)
  assert.equal(result.stdout, prior)
  const { error } = parse(result.stderr)
  assert.equal(error.code, code)
  return error
}

test('help and version use package metadata and honor machine mode', () => {
  assert.equal(run(['--version']), pkg.version + '\n')
  assert.deepEqual(parse(run(['--json', '-v'])), { version: pkg.version })
  const help = run(['--help'])
  assert.match(help, /simhash-fast batch/)
  assert.equal(parse(run(['-h', '--format=json'])).help + '\n', help)
})

test('hash accepts exactly one UTF-8 input, including empty text and leading dashes', t => {
  const text = 'Köln 東京 💡\nÜber\r\n'
  const file = join(dir(t), 'test.txt')
  writeFileSync(file, text)
  assert.equal(run(['hash', '--file', file]), hashText(text) + '\n')
  assert.deepEqual(parse(run(['hash', '--stdin', '--json', '--quiet'], text)), { hash: hashText(text) })
  assert.equal(run(['hash', '--', '--json']), hashText('--json') + '\n')
  assert.equal(run(['hash', '']), '0'.repeat(64) + '\n')
  assert.equal(run(['hash', '--file', '-'], ''), '0'.repeat(64) + '\n')
  fails(['hash', '--stdin'], Buffer.from([0xff]), 'INPUT')
  fails(['hash', '--file', file + '.missing'], '', 'IO', 3)
})

test('compare and distance accept inclusive thresholds and preserve useful results on exit 1', t => {
  const a = 'News from Vienna'
  const b = '海と風'
  const file = join(dir(t), 'article.txt')
  writeFileSync(file, a)
  const score = similarity(hashText(a), hashText(b))
  const distance = (1 - score) * 64
  const args = ['compare', '--file-a', file, '--file-b', '-', '--json']
  assert.deepEqual(parse(run(args, b)), { similarity: score, distance })
  assert.equal(run(['compare', '-q', a, b]), score + '\n')
  assert.equal(run(['compare', a, a, '--threshold', '1']), 'similarity=1 distance=0 similar=true\n')
  assert.equal(run(['distance', hashText(a), hashText(b)]), distance + '\n')
  const hashes = ['distance', '0'.repeat(64), '1'.repeat(32) + '0'.repeat(32)]
  assert.deepEqual(parse(run([...hashes, '--threshold=.5', '--json'])),
    { distance: 32, similarity: 0.5, threshold: 0.5, similar: true })
  assert.deepEqual(parse(run([...hashes, '--threshold', '0.51', '--json'], '', 1)),
    { distance: 32, similarity: 0.5, threshold: 0.51, similar: false })
  assert.equal(run([...hashes, '--threshold=0', '-q']), '32\n')
})

test('batch handles split UTF-8, CRLF, blank lines, order, IDs and no final newline', t => {
  const file = join(dir(t), 'in.jsonl')
  const rows = [{ text: '💡' }, { id: 0, text: '' }, { id: '連載', text: 'résumé' }]
  const jsonl = ' '.repeat(65535 - '{"text":"'.length) + rows.map(row => JSON.stringify(row)).join('\r\n\r\n')
  writeFileSync(file, jsonl)
  const lines = run(['batch', '--input', file]).trimEnd().split('\n')
  assert.deepEqual(lines.map(parse), rows.map(({ text, ...rest }) => ({ ...rest, hash: hashText(text) })))
  assert.equal(run(['batch', '--stdin', '--format', 'text'], jsonl), rows.map(r => hashText(r.text) + '\n').join(''))
  assert.equal(run(['batch', '--stdin'], '\n\t\n'), '')
  fails(['batch', '--input', file + '.missing'], '', 'IO', 3)
})

test('batch emits complete records before EOF', { timeout: 15000 }, async t => {
  const child = spawn(process.execPath, [cli, 'batch', '--stdin', '--format=jsonl'])
  t.after(() => { if (child.exitCode === null) child.kill() })
  const lines = createInterface({ input: child.stdout })
  const closed = once(child, 'close')
  const first = once(lines, 'line')
  child.stdin.write('{"text":"Hi"}\n')
  assert.deepEqual(parse((await first)[0]), { hash: hashText('Hi') })
  child.stdin.end()
  assert.deepEqual(await closed, [0, null])
})

test('invalid input fails without polluting stdout or silently skipping bad records', () => {
  const prior = JSON.stringify({ hash: hashText('ok') }) + '\n'
  const error = fails(['batch', '--stdin', '--json'], '{"text":"ok"}\n\n{\n{"text":"never"}', 'INPUT', 2, prior)
  assert.equal(error.line, 3)
  for (const row of [null, 4, { text: false }, { id: null, text: '' }, { text: '', extra: 1 }, { id: 2 ** 53, text: '' }]) {
    assert.equal(record(row), false)
    assert.equal(fails(['batch', '--stdin'], JSON.stringify(row), 'INPUT').line, 1)
  }
  fails(['distance', '0'.repeat(63), '0'.repeat(64)], '', 'INPUT')
  fails(['distance', '0'.repeat(64), '9'.repeat(64)], '', 'INPUT')
})

test('unknown, duplicate, contradictory and incomplete arguments are usage errors', () => {
  for (const args of [
    [], ['toString'], ['--version', '--help'], ['-v', 'extra'], ['hash'], ['hash', '--unknown'],
    ['hash', 'test', '--json', '--json'], ['hash', 'test', '--json', '--format=text'],
    ['hash', '--file', ''], ['hash', '--file', 'test', '--stdin'], ['batch', 'test'],
    ['batch', '--file', '-'], ['compare', '--file-a', 'a'], ['compare', '--file-a=-', '--file-b=-'],
    ['distance', 'a'], ['compare', 'x', 'x', '--threshold=1.1'], ['compare', 'x', 'x', '--threshold=0xff'],
    ['compare', 'x', 'x', '--threshold=-1'], ['compare', 'x', 'x', '--threshold=NaN']
  ]) fails(args, '', 'USAGE')
})

test('machine schemas cover normalized arguments and reject malformed responses', () => {
  assert.ok(record({ text: '', id: 0 }))
  for (const request of [
    { command: 'help' }, { command: 'version' }, { command: 'hash', text: 'x' },
    { command: 'hash', file: '-' }, { command: 'batch', input: '-', format: 'jsonl' },
    { command: 'compare', 'file-a': '-', 'file-b': 'b', threshold: 1 },
    { command: 'compare', textA: 'a', textB: 'b' },
    { command: 'distance', hashA: '0'.repeat(64), hashB: '1'.repeat(64) }
  ]) assert.ok(invocation(request), ajv.errorsText(invocation.errors))
  assert.equal(invocation({ command: 'compare', 'file-a': '-', 'file-b': '-' }), false)
  assert.equal(invocation({ command: 'hash', file: '-', text: 'x' }), false)
  assert.equal(invocation({ command: 'hash', text: 'x', threshold: 1 }), false)
  assert.equal(validOutput({ hash: '0' }), false)
  assert.equal(validOutput({ distance: 0, similarity: 1, threshold: 0 }), false)
})
