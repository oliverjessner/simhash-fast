import assert from 'node:assert/strict'
import test from 'node:test'
import { simhash64, simhash64Packed } from '../index.js'
import { reference64 } from './helpers/reference.js'
import { randomSource, randomTokens } from './helpers/corpus.js'

const weighted = (text, weight) => ({ text, weight })
const boundaries = [254, 255, 256, 509, 510, 511]

function check(tokens, bits = reference64(tokens)) {
  assert.equal(simhash64(tokens), bits, 'binary, ' + tokens.length + ' tokens')
  assert.deepEqual(simhash64Packed(tokens), [
    Number('0b' + bits.slice(0, 32)), Number('0b' + bits.slice(32))
  ], 'packed, ' + tokens.length + ' tokens')
}

test('unit votes preserve every bit across byte counter boundaries', () => {
  for (const n of boundaries) {
    check(Array(n).fill('a'), reference64(['a']))
    check(Array.from({ length: n }, (_, i) => i % 2 ? weighted('東京', 1) : 'a'))
  }
})

test('all byte thresholds and multiple flushes match independent weighted voting', () => {
  const next = randomSource(0x64ff)
  const pool = randomTokens(next, 127).map(token => token.text)
  const tokens = []
  for (let n = 1; n <= 1024; n++) {
    const text = pool[next() % pool.length]
    tokens.push(n % 2 ? text : weighted(text, 1))
    if (n <= 256 || n % 127 === 0 || boundaries.includes(n)) check(tokens)
  }
})

test('long documents preserve a one-vote majority after many flushes', () => {
  const tokens = Array(131071).fill('a').fill('b', 65536)
  check(tokens, reference64(['a']))
  tokens.push('b')
  check(tokens, reference64(['a', 'b']))
})

test('a change in weight preserves earlier votes and binary64 addition order', () => {
  for (const n of boundaries) {
    const prefix = Array(n).fill('a')
    check([...prefix, weighted('a', -n), weighted('b', 0), weighted('東京', 0.25), 'c'])
    check([...prefix, weighted('b', 0.5), weighted('a', -n), 'c', weighted('c', -1)])
    // Both the prefix and intervening unit vote round away before cancellation.
    check([...prefix, weighted('a', 1e20), 'a', weighted('a', -1e20)], '0'.repeat(64))
  }
})

test('weighted fallback reads getters once and keeps nested votes separate', () => {
  for (const hash of [simhash64, simhash64Packed]) {
    let texts = 0
    let weights = 0
    const token = {
      get text() {
        texts++
        hash(Array(256).fill('nested'))
        return 'a'
      },
      get weight() {
        weights++
        return -254.5
      }
    }
    assert.deepEqual(hash([...Array(255).fill('a'), token]), hash(['a']))
    assert.equal(texts, 1)
    assert.equal(weights, 1)
  }
})
