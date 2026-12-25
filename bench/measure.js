import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, release, totalmem } from 'node:os'
import { seed } from './data.js'

let checksum = 0
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const commit = git('rev-parse', 'HEAD')
const dirty = !!git('status', '--porcelain')
function time(run, count) {
  let value = 0
  const start = performance.now()
  for (let i = 0; i < count; ++i) value += run(i)
  const elapsed = performance.now() - start
  if (!Number.isFinite(value)) throw new Error('Non-numeric benchmark result')
  checksum = (checksum + value) % 2147483647
  return elapsed
}

export function stats(samples) {
  const sorted = samples.toSorted((a, b) => a - b)
  const p = q => sorted[Math.ceil(sorted.length * q) - 1]
  return { medianMs: p(0.5), p95Ms: p(0.95), p99Ms: p(0.99), samples }
}

// Calibrate once, then rotate the first implementation on each round.
export function measure(cases, { rounds, targetMs }, metadata) {
  const runs = cases.map(test => {
    let count = test.count || 1
    if (test.count) time(test.run, Math.min(count, 100000))
    else while (time(test.run, count) < targetMs / 2 && count < 1048576) count *= 2
    return { ...test, count, samples: [] }
  })
  for (let round = 0; round < rounds; ++round) {
    for (let j = 0; j < runs.length; ++j) {
      const row = runs[(j + round) % runs.length]
      row.samples.push(time(row.run, row.count) / row.count)
    }
  }
  return runs.map(({ name, operation, count, samples, tokenCount, docs = 1 }) => {
    const summary = stats(samples)
    const ops = 1000 / summary.medianMs
    return { ...metadata, operation, name, count, ...summary, ops,
      tokensPerSecond: tokenCount == null ? null : ops * tokenCount,
      documentsPerSecond: docs ? ops * docs : null }
  })
}

export function save(config, rows, extra = {}) {
  const result = {
    metadata: {
      date: new Date().toISOString(), commit, dirty, cpu: cpus()[0].model, arch: process.arch,
      os: process.platform, release: release(), ram: totalmem(), node: process.version,
      v8: process.versions.v8, config, seed, checksum
    },
    rows, ...extra
  }
  mkdirSync('bench/results', { recursive: true })
  writeFileSync('bench/results/' + config.mode + '.json', JSON.stringify(result, null, 2) + '\n')
  return result
}
