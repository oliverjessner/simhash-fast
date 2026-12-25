import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { PerformanceObserver } from 'node:perf_hooks'
import { setImmediate } from 'node:timers/promises'
import { getHeapStatistics } from 'node:v8'
import reference from '@biu/simhash'
import { simhash, simhash64Packed } from '../index.js'
import { fixture, sizes } from './data.js'
import { save } from './measure.js'

const implementations = { '@biu': reference.simhash, compatible: simhash, packed: simhash64Packed }
const config = { mode: 'memory', rounds: 3, dataset: 'english', sizes }

if (process.argv[2]) {
  const name = process.argv[2]
  const size = Number(process.argv[3])
  const run = implementations[name]
  const { tokens } = fixture(config.dataset, size)
  const warm = fixture(config.dataset, 100).tokens
  for (let i = 0; i < 200; ++i) run(warm)
  global.gc()
  await setImmediate()
  const gc = []
  const observer = new PerformanceObserver(list => gc.push(...list.getEntries()))
  observer.observe({ entryTypes: ['gc'] })
  const before = getHeapStatistics()
  const start = performance.now()
  const result = run(tokens)
  const end = performance.now()
  const after = getHeapStatistics()
  const peakKiB = process.resourceUsage().maxRSS
  await setImmediate()
  await setImmediate()
  observer.disconnect()
  const events = gc.filter(entry => entry.startTime >= start && entry.startTime <= end)
  console.log(JSON.stringify({ name, size, peakKiB,
    allocatedBytes: after.total_allocated_bytes == null ? null : after.total_allocated_bytes - before.total_allocated_bytes,
    heapDelta: after.used_heap_size - before.used_heap_size, gcCount: events.length,
    gcMs: events.reduce((n, e) => n + e.duration, 0), checksum: result[0] }))
} else {
  const rows = []
  const names = Object.keys(implementations)
  for (const size of sizes) {
    for (let i = 0; i < config.rounds; ++i) {
      for (let j = 0; j < names.length; ++j) {
        const name = names[(i + j) % names.length]
        const data = execFileSync(process.execPath, ['--expose-gc', process.argv[1], name, size])
        rows.push({ round: i + 1, ...JSON.parse(data) })
      }
    }
  }
  save(config, rows)
  const keys = Object.keys(rows[0])
  const values = rows.map(r => keys.map(k => r[k] ?? ''))
  writeFileSync('bench/results/memory.csv', [keys, ...values].map(line => line.join(',')).join('\n') + '\n')
  writeFileSync('bench/results/memory.md', [keys, keys.map(() => '---'), ...values].map(line => '| ' + line.join(' | ') + ' |').join('\n') + '\n')
  console.table(rows.filter(row => row.size >= 10000))
}
