import assert from 'node:assert/strict'
import { random } from './data.js'
import { measure, save } from './measure.js'

const next = random()
const words = Uint32Array.from({ length: 4096 }, next)
const table = Int8Array.from({ length: 2048 }, (_, j) => ((j >> 3) >>> (7 - (j & 7)) & 1) * 2 - 1)
const counts = Uint8Array.from({ length: 256 }, (_, x) => kernighan(x))

function scalar(a, x, w) {
  for (let j = 0; j < 32; j++) a[j] += (((x >>> (31 - j)) & 1) * 2 - 1) * w
}
function unrolled(a, x, w) {
  for (let j = 0; j < 32; j += 4) {
    a[j] += ((x >>> 31) * 2 - 1) * w
    a[j + 1] += (((x >>> 30) & 1) * 2 - 1) * w
    a[j + 2] += (((x >>> 29) & 1) * 2 - 1) * w
    a[j + 3] += (((x >>> 28) & 1) * 2 - 1) * w
    x <<= 4
  }
}
function lookup(a, x, w) {
  for (let j = 0; j < 32; j += 8) {
    const pos = (x >>> 24) * 8
    for (let k = 0; k < 8; k++) a[j + k] += table[pos + k] * w
    x <<= 8
  }
}
function branched(a, x, w) {
  for (let j = 0; j < 32; j++) a[j] += x & (1 << (31 - j)) ? w : -w
}
function kernighan(x) {
  let bits = 0
  while (x) { x &= x - 1; bits++ }
  return bits
}
function swar(x) {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}
function bytes(x) {
  return counts[x & 255] + counts[(x >>> 8) & 255] + counts[(x >>> 16) & 255] + counts[x >>> 24]
}
const config = { mode: 'variants', rounds: 11, targetMs: 16 }
const options = { dataset: 'random-words', size: words.length }
const votes = [scalar, unrolled, lookup, branched].map(fn => {
  const sums = new Float64Array(32)
  const expected = new Float64Array(32)
  for (const word of words) {
    scalar(expected, word, 1.25)
    fn(sums, word, 1.25)
  }
  assert.deepEqual(sums, expected)
  return { name: fn.name, operation: 'vote', docs: 0, run(i) {
    fn(sums, words[i & 4095], 1.25)
    return sums[i & 31]
  } }
})
const countsBench = [swar, kernighan, bytes].map(fn => {
  for (const x of words) assert.equal(fn(x), kernighan(x))
  return { name: fn.name, operation: 'popcount', docs: 0, run: i => fn(words[i & 4095]) }
})
const rows = [...measure(votes, config, options), ...measure(countsBench, config, options)]
save(config, rows)
console.table(rows.map(({ name, ops }) => ({ name, ops })))
