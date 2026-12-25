// Compare identical public operations against the original simhash64-v1 code.
// Requires local Git history containing the baseline commit.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { datasets, fixture, sizes } from './data.js'
import { measure, save } from './measure.js'

const baseline = '55af3c0ad52da43fd6ee9ab2a1deefa400df5aab'
const load = source => import('data:text/javascript;base64,' + source.toString('base64'))
const previous = await load(execFileSync('git', ['show', baseline + ':index.js']))
const current = await load(readFileSync('index.js'))
const config = {
  mode: 'compare64', rounds: 9, targetMs: 8, datasets, sizes, baseline,
  warmup: ['weighted', 'english', 'unicode'],
  currentBlob: execFileSync('git', ['hash-object', 'index.js'], { encoding: 'utf8' }).trim()
}
const rows = []
const pairs = []

// Warm both versions on fractional and unit votes before calibrating. V8
// specializes arithmetic differently when all observed weights are integers.
for (const name of config.warmup) {
  const { tokens, text } = fixture(name, 100)
  for (let i = 0; i < 100; i++) {
    for (const api of [previous, current]) {
      api.simhash64Packed(tokens)
      api.simhash64(tokens)
      api.hashText(text, { packed: true })
    }
  }
}

function compare(dataset, size, operation, run, consume, tokenCount, docs = 1) {
  assert.deepEqual(run(current), run(previous), dataset + ' ' + size + ' ' + operation)
  const cases = [previous, current].map((api, i) => ({
    name: i ? 'current' : 'previous', operation, docs, tokenCount,
    run: () => consume(run(api))
  }))
  const [a, b] = measure(cases, config, { dataset, size })
  rows.push(a, b)
  pairs.push({ dataset, size, operation, before: a.ops, after: b.ops, ratio: b.ops / a.ops })
}

const packed = { packed: true }
for (const dataset of datasets) {
  console.log(dataset)
  for (const size of sizes) {
    const { tokens, text } = fixture(dataset, size)
    compare(dataset, size, 'packed', api => api.simhash64Packed(tokens), p => p[0] ^ p[1], size)
    compare(dataset, size, 'binary', api => api.simhash64(tokens), s => s.charCodeAt(1), size)
    compare(dataset, size, 'text', api => api.hashText(text, packed), p => p[0] ^ p[1], current.tokenize(text).length)
  }
}
const docs = Array.from({ length: 10_000 }, (_, i) => fixture(i % 2 ? 'english' : 'near', 30).text + ' ' + i)
compare('near', docs.length, 'batch', api => api.hashBatch(docs, packed), p => p.at(-1)[0],
  docs.reduce((n, text) => n + current.tokenize(text).length, 0), docs.length)

save(config, rows)
const keys = Object.keys(pairs[0])
const csv = [keys, ...pairs.map(row => keys.map(k => row[k]))]
writeFileSync('bench/results/compare64.csv', csv.map(row => row.join(',')).join('\n') + '\n')
const lines = ['| Features | Packed | Binary | Text to packed |', '| ---: | ---: | ---: | ---: |']
for (const size of sizes) {
  const ratios = ['packed', 'binary', 'text'].map(operation => {
    const values = pairs.filter(p => p.operation === operation && p.size === size)
      .map(p => p.ratio).sort((a, b) => a - b)
    const middle = Math.floor(values.length / 2)
    const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
    return median.toFixed(2) + '×'
  })
  lines.push('| ' + [size, ...ratios].join(' | ') + ' |')
}
lines.push('', 'The packed batch of 10,000 documents ran at ' + pairs.at(-1).ratio.toFixed(2) + '× the previous rate.')
const report = lines.join('\n') + '\n'
writeFileSync('bench/results/compare64.md', report)
console.log(report)
