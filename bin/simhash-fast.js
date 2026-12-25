#!/usr/bin/env node
import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { parseArgs } from 'node:util'
import { hashText, similarity, hammingPacked } from '../index.js'
import pkg from '../package.json' with { type: 'json' }

const help = `Usage:
  simhash-fast hash TEXT | --file PATH | --stdin
  simhash-fast compare TEXT_A TEXT_B | --file-a PATH --file-b PATH
  simhash-fast distance HASH_A HASH_B
  simhash-fast batch --input PATH | --stdin
  simhash-fast --help | --version

Use UTF-8 files or - for stdin. Hashes are 64 binary digits.
Batch reads one JSON object per line with text and optional id.

  --format text|json|jsonl   Default text, JSONL for batch
  --json                     JSON output (one object per batch record)
  --quiet                    Only the primary value in text mode
  --threshold NUMBER         Minimum similarity [0,1] for compare or distance
  --                         End options before text starting with a dash

Exit codes: 0 success, 1 below threshold, 2 invalid input, 3 I/O, 4 internal`

class CliError extends Error {
  constructor(code, message, line) {
    super(message)
    this.code = code
    this.line = line
  }
}

function usage(message) {
  throw new CliError('USAGE', message)
}

function parse() {
  let parsed
  try {
    parsed = parseArgs({
      allowPositionals: true,
      tokens: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        json: { type: 'boolean' },
        quiet: { type: 'boolean', short: 'q' },
        stdin: { type: 'boolean' },
        format: { type: 'string' },
        threshold: { type: 'string' },
        file: { type: 'string' },
        'file-a': { type: 'string' },
        'file-b': { type: 'string' },
        input: { type: 'string' }
      }
    })
  } catch (error) {
    usage(error.message)
  }

  const { values, positionals, tokens } = parsed
  if (tokens.filter(t => t.kind === 'option').length !== Object.keys(values).length) {
    usage('Options must be specified at most once')
  }
  const command = values.help ? 'help' : values.version ? 'version' : positionals.shift()
  const allowed = {
    help: ['help'],
    version: ['version'],
    hash: ['file', 'stdin'],
    compare: ['file-a', 'file-b', 'threshold'],
    distance: ['threshold'],
    batch: ['input', 'stdin']
  }
  if (!Object.hasOwn(allowed, command)) usage('Expected a command. See --help')
  for (const key of Object.keys(values)) {
    if (!['format', 'json', 'quiet', ...allowed[command]].includes(key)) {
      usage(`Unexpected option --${key} for ${command}`)
    }
    if (values[key] === '') usage(`Missing value for --${key}`)
  }
  const format = values.format ?? (values.json || command === 'batch' ? 'jsonl' : 'text')
  if (!['json', 'jsonl', 'text'].includes(format) || (values.json && format === 'text')) {
    usage('Choose one output format from text, json, jsonl')
  }
  return { command, values, args: positionals, machine: format !== 'text' }
}

// Keep stdin and file decoding identical, including split multibyte characters.
async function* chunks(path) {
  const input = path === '-' ? process.stdin : createReadStream(path)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  try {
    for await (const chunk of input) yield decoder.decode(chunk, { stream: true })
    yield decoder.decode()
  } catch (error) {
    if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') {
      throw new CliError('INPUT', 'Invalid UTF-8')
    }
    throw new CliError('IO', error.message)
  }
}

async function read(path) {
  let text = ''
  for await (const part of chunks(path)) text += part
  return text
}

async function* lines(path) {
  let pending = ''
  for await (const chunk of chunks(path)) {
    let start = 0
    let end
    while ((end = chunk.indexOf('\n', start)) !== -1) {
      yield pending + chunk.slice(start, end)
      pending = ''
      start = end + 1
    }
    pending += chunk.slice(start)
  }
  if (pending) yield pending
}

async function batch(path, machine) {
  let line = 0
  for await (const raw of lines(path)) {
    line++
    if (!raw.trim()) continue
    let record
    try {
      record = JSON.parse(raw)
    } catch {
      throw new CliError('INPUT', 'Invalid JSON', line)
    }
    if (typeof record?.text !== 'string' ||
        Object.keys(record).some(key => key !== 'text' && key !== 'id') ||
        (record.id !== undefined && typeof record.id !== 'string' && !Number.isSafeInteger(record.id))) {
      throw new CliError('INPUT', 'Expected text and optional string or safe integer id', line)
    }
    const hash = hashText(record.text)
    const output = machine ? JSON.stringify({ id: record.id, hash }) : hash
    if (!process.stdout.write(output + '\n')) await once(process.stdout, 'drain')
  }
}

function packed(hash) {
  if (!/^[01]{64}$/.test(hash)) throw new CliError('INPUT', 'Expected 64 binary digits per hash')
  return [Number('0b' + hash.slice(0, 32)), Number('0b' + hash.slice(32))]
}

async function main() {
  const { command, values, args, machine } = parse()
  function print(data, text) {
    process.stdout.write((machine ? JSON.stringify(data) : text) + '\n')
  }

  if (command === 'help' || command === 'version') {
    if (args.length) usage('Unexpected positional arguments')
    const value = command === 'help' ? help : pkg.version
    return print({ [command]: value }, value)
  }
  if (command === 'hash' || command === 'batch') {
    const path = values.file ?? values.input
    const sources = args.length + Number(!!path) + Number(!!values.stdin)
    if (sources !== 1 || (command === 'batch' && args.length)) usage('Expected one input source')
    if (command === 'batch') return batch(path ?? '-', machine)
    const hash = hashText(args[0] ?? await read(path ?? '-'))
    return print({ hash }, hash)
  }

  const threshold = Number(values.threshold)
  if (values.threshold !== undefined &&
      (!/^(?:\d+\.?\d*|\.\d+)$/.test(values.threshold) || threshold > 1)) {
    usage('Threshold must be a decimal number from 0 to 1')
  }
  const fileA = values['file-a']
  const fileB = values['file-b']
  let [a, b] = args
  if (fileA || fileB) {
    if (args.length || !fileA || !fileB || (fileA === '-' && fileB === '-')) {
      usage('Provide both file paths and use stdin at most once')
    }
    a = hashText(await read(fileA))
    b = hashText(await read(fileB))
  } else {
    if (args.length !== 2) usage('Expected two arguments')
    if (command === 'compare') {
      a = hashText(a)
      b = hashText(b)
    }
  }
  const distance = hammingPacked(packed(a), packed(b))
  const score = similarity(a, b)
  const result = { distance, similarity: score }
  let text = command === 'distance' ? String(distance) : `similarity=${score} distance=${distance}`
  if (values.threshold !== undefined) {
    result.threshold = threshold
    result.similar = score >= threshold
    if (!result.similar) process.exitCode = 1
    text += ` similar=${result.similar}`
  }
  print(result, values.quiet ? String(command === 'distance' ? distance : score) : text)
}

process.stdout.on('error', error => {
  if (error.code === 'EPIPE') process.exit(0)
  process.stderr.write(JSON.stringify({ error: { code: 'IO', message: error.message } }) + '\n')
  process.exit(3)
})

try {
  await main()
} catch (error) {
  const code = error instanceof CliError ? error.code : 'INTERNAL'
  process.exitCode = { USAGE: 2, INPUT: 2, IO: 3, INTERNAL: 4 }[code]
  process.stderr.write(JSON.stringify({ error: { code, message: error.message, line: error.line } }) + '\n')
}
