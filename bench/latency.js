import reference from '@biu/simhash'
import { simhash, simhash64Packed, tokenize } from '../index.js'
import { fixture } from './data.js'
import { measure, save } from './measure.js'
import { writeFileSync } from 'node:fs'

const config = { mode: 'latency', rounds: 201, sizes: [100, 1000], dataset: 'english', warmup: 100 }
const rows = []
for (const size of config.sizes) {
  const { tokens, text } = fixture(config.dataset, size)
  const cases = [
    { name: '@biu', run: () => reference.simhash(tokens).charCodeAt(1) },
    { name: 'compatible', run: () => simhash(tokens).charCodeAt(1) },
    { name: 'v1-packed', run: () => simhash64Packed(tokens)[0] },
    { name: 'default', run: () => tokenize(text).length }
  ].map(c => ({ ...c, count: 1, operation: c.name === 'default' ? 'tokenize' : 'hash', tokenCount: size }))
  for (const { run } of cases) for (let i = 0; i < config.warmup; i++) run()
  rows.push(...measure(cases, config, { dataset: config.dataset, size }))
}
save(config, rows)
const keys = ['size', 'operation', 'name', 'medianMs', 'p95Ms', 'p99Ms']
const table = rows.map(r => keys.map(k => typeof r[k] === 'number' && k.endsWith('Ms') ? r[k].toFixed(6) : r[k]))
writeFileSync('bench/results/latency.csv', [keys, ...table].map(row => row.join(',')).join('\n') + '\n')
writeFileSync('bench/results/latency.md', [keys, keys.map(() => '---'), ...table].map(row => '| ' + row.join(' | ') + ' |').join('\n') + '\n')
console.table(table)
