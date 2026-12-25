import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import reference from '@biu/simhash'
import upstream from 'simhash-upstream'
import makeCRC from 'simhash'
import js from 'simhash-js/SimHash.js'
import ts from 'simhash-ts'
import * as fast from '../index.js'
import { datasets, fixture, random, sizes } from './data.js'
import { measure, save, stats } from './measure.js'
import { report } from './report.js'

const mode = process.argv[2] ?? 'standard'
const config = {
  mode, rounds: mode === 'quick' ? 3 : 5, targetMs: mode === 'quick' ? 3 : 12,
  datasets: mode === 'quick' ? ['english', 'unicode', 'weighted'] : datasets,
  sizes: mode === 'full' ? sizes : mode === 'quick' ? [10, 100] : [1, 100, 1000],
  comparisons: mode === 'full' ? [1e6, 1e7] : [mode === 'quick' ? 10000 : 1e6],
  batch: mode === 'quick' ? 100 : 10000,
  alternatives: mode !== 'standard', maxAlternativeChars: 1000000
}
const args = ['pack', '--dry-run', '--json', '--ignore-scripts', '--offline']
const tar = Object.values(JSON.parse(process.env.npm_execpath
  ? execFileSync(process.execPath, [process.env.npm_execpath, ...args])
  : execFileSync('npm', args)))[0]
const packageBytes = { packed: tar.size, unpacked: tar.unpackedSize, core: tar.files.find(f => f.path === 'index.js').size }
const rows = []
const skipped = []
const crc = makeCRC()
const shingles = new js.SimHash()

for (const dataset of config.datasets) {
  console.log(mode, dataset)
  for (const size of config.sizes) {
    const { tokens, text, strings } = fixture(dataset, size)
    const actualTokens = fast.tokenize(text).length
    const cases = []
    function add(operation, name, run, tokenCount = size) {
      cases.push({ operation, name, run, tokenCount })
    }
    const expected = fast.simhash(tokens)
    for (const [name, api] of [['@biu', reference], ['github', upstream], ['compatible', fast]]) {
      assert.equal(api.simhash(tokens), expected)
      add('hash', name, () => api.simhash(tokens).charCodeAt(1))
    }
    add('hash', 'v1-binary', () => fast.simhash64(tokens).charCodeAt(1))
    add('hash', 'v1-packed', () => fast.simhash64Packed(tokens)[0])
    add('tokenize', 'default', () => fast.tokenize(text).length, actualTokens)
    add('text', 'v1-default', () => fast.hashText(text).charCodeAt(1), actualTokens)
    if (config.alternatives && dataset !== 'weighted') {
      add('alt-tokens', 'simhash CRC32', () => crc(strings)[0])
      if (text.length <= config.maxAlternativeChars) {
        add('alt-text', 'simhash-js 32', () => shingles.hash(text), null)
        add('alt-text', 'simhash-ts 256', () => ts.simhash(text).bin[0], null)
      } else skipped.push({ dataset, size, reason: 'alt-text exceeds code unit cap', length: text.length })
    }
    rows.push(...measure(cases, config, { dataset, size }))
  }
}

// Identical 64-bit patterns in both representations. Prepare outside timing.
const next = random()
const packed = Array.from({ length: 4096 }, () => [next(), next()])
const bits = packed.map(pair => pair.map(w => w.toString(2).padStart(32, '0')).join(''))
const comparisons = [
  ['@biu', reference.similarity, bits], ['github', upstream.similarity, bits],
  ['string', fast.similarity, bits], ['packed', fast.similarityPacked, packed],
  ['hamming', fast.hammingPacked, packed]
]
for (const count of config.comparisons) {
  console.log('Comparisons per round', count)
  const cases = comparisons.map(([name, fn, values]) => ({
    name, count, docs: 0, operation: name === 'hamming' ? 'distance' : 'compare',
    run: i => fn(values[i & 4095], values[(i + 1) & 4095])
  }))
  for (let i = 0; i < packed.length; i++) assert.equal(cases[3].run(i), cases[0].run(i))
  rows.push(...measure(cases, config, { dataset: 'random-pairs', size: count }))
}

const docs = Array.from({ length: config.batch }, (_, i) => fixture(i % 2 ? 'english' : 'near', 30).text + ' ' + i)
const tokenCount = docs.reduce((sum, doc) => sum + fast.tokenize(doc).length, 0)
const options = { packed: true }
rows.push(...measure([
  { name: 'hashBatch', run: () => fast.hashBatch(docs, options).at(-1)[0] },
  { name: 'map', run: () => docs.map(doc => fast.hashText(doc, options)).at(-1)[0] }
].map(test => ({ ...test, operation: 'batch', docs: docs.length, tokenCount })), config,
{ dataset: 'near', size: config.batch }))

// Includes process creation and module evaluation in separate fresh processes.
const startup = []
const imports = []
for (let i = 0; i <= config.rounds; i++) {
  const start = performance.now()
  const elapsed = execFileSync(process.execPath, ['--input-type=module', '-e',
    "const t=performance.now(); await import('./index.js'); console.log(performance.now()-t)"])
  if (i) {
    startup.push(performance.now() - start)
    imports.push(Number(elapsed))
  }
}
for (const [name, values] of [['startup', startup], ['import', imports]]) {
  const summary = stats(values)
  rows.push({ dataset: 'cold', size: 1, name, operation: 'load', count: 1, ...summary,
    ops: 1000 / summary.medianMs, documentsPerSecond: null, tokensPerSecond: null })
}
const result = save(config, rows, { size: packageBytes, skipped })
report(result)
