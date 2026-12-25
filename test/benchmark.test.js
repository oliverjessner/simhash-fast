import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { datasets, fixture, sizes } from '../bench/data.js'
import { summary } from '../bench/report.js'
import full from '../bench/reference/full.json' with { type: 'json' }

test('README uses the complete checked-in comparison, including the slow cases', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const marked = readme.split('<!-- bench:start -->')[1].split('<!-- bench:end -->')[0].trim()
  assert.equal(marked, summary(full))
  assert.deepEqual(full.metadata.config.sizes, sizes)
  assert.deepEqual(full.metadata.config.datasets, datasets)
  for (const dataset of datasets) {
    for (const size of sizes) {
      const rows = full.rows.filter(row => row.size === size && row.dataset === dataset)
      const names = rows.map(row => row.name)
      for (const name of ['@biu', 'github', 'compatible', 'v1-packed', 'v1-binary', 'default', 'v1-default']) {
        assert.ok(names.includes(name), [dataset, size, name].join(' '))
      }
      if (dataset !== 'weighted') {
        assert.ok(names.includes('simhash CRC32'))
        if (!full.skipped.some(item => item.size === size && item.dataset === dataset)) {
          assert.ok(names.includes('simhash-js 32') && names.includes('simhash-ts 256'))
        }
      }
    }
  }
  for (const row of full.rows) {
    const sorted = row.samples.toSorted((a, b) => a - b)
    assert.equal(sorted.length, full.metadata.config.rounds)
    assert.ok(sorted.every(ms => Number.isFinite(ms) && ms > 0))
    assert.equal(row.medianMs, sorted[Math.ceil(sorted.length / 2) - 1])
    assert.equal(row.p95Ms, sorted[Math.ceil(sorted.length * 0.95) - 1])
    assert.equal(row.p99Ms, sorted[Math.ceil(sorted.length * 0.99) - 1])
    assert.equal(row.ops, 1000 / row.medianMs)
  }
})

test('seeded workloads reproduce token order, weights and edits', () => {
  for (const name of datasets) {
    const input = fixture(name, 100)
    assert.deepEqual(input, fixture(name, 100))
    assert.equal(input.tokens.length, 100)
    assert.deepEqual(input.tokens.map(t => t.text), input.strings)
    assert.equal(input.tokens.some(t => t.weight !== 1), name === 'weighted')
  }
  assert.equal(new Set(fixture('unique', 100).strings).size, 100)
  assert.equal(new Set(fixture('repeated', 100).strings).size, 1)
  assert.equal(fixture('near', 100).text, fixture('english', 100).text.replaceAll('Tuesday', 'Wednesday'))
})
