import assert from 'node:assert/strict'
import test from 'node:test'
import release from '@biu/simhash'
import upstream from 'simhash-upstream'
import { simhash, similarity } from '../index.js'
import { randomSource, randomTokens } from './helpers/corpus.js'

const weighted = (text, weight = 1) => ({ text, weight })
const fromHex = hex => BigInt('0x' + hex).toString(2).padStart(hex.length * 4, '0')

test('upstream README example and empty documents', () => {
  const a = simhash([weighted('你'), weighted('好'), weighted('世界', 2)])
  const b = simhash([weighted('你'), weighted('呀'), weighted('世界')])
  assert.equal(a, '1001011101000110010000010000010100001101010000001101000111100010')
  assert.equal(b, '1001001111000110010011010000001101001111011100000101000111101111')
  assert.equal(similarity(a, b), 0.78125)
  assert.equal(simhash(), '0'.repeat(64))
  assert.equal(simhash([]), simhash())
  assert.equal(simhash(['你', '呀', '世界']), b)
})

test('legacy vectors retain signed rotations, UTF-16 packing and unpadded hex halves', () => {
  // Captured from @biu/simhash 0.1.1. A leading zero nibble in either word
  // disappears before voting. Retain the width of each hex literal here.
  const vectors = [
    ['', 'deadbeefdeadbeef'],
    ['a', 'a91284048c7843fa'],
    ['世界', 'b74645451dc0d1eb'],
    ['👩‍💻', '232e957067ee3ac2'],
    ['\ud800', 'af5dde3e404d4b2c'],
    ['123456789012', '4f245c72d8a92a4a'],
    ['1234567890123', '1e1b3d3c5f6f608e'],
    ['case15', '4189a2f1de8fc25'],
    ['case91', '41676d8ddf953f'],
    ['case4015', '8bc68d2f83ed1'],
  ]
  for (const [text, hex] of vectors) {
    const bits = fromHex(hex)
    assert.equal(simhash([weighted(text)]), bits)
    assert.equal(simhash([weighted(text, 0)]), '0'.repeat(bits.length))
    assert.equal(simhash([weighted(text, -0.5)]), bits.replace(/[01]/g, bit => bit === '1' ? '0' : '1'))
  }
})

test('the first token sets the width, any shorter token permanently clears the tail', () => {
  const a = weighted('a', 3)
  const short = weighted('case4015', 0)
  const prefix = simhash([a]).slice(0, 52)
  assert.equal(simhash([a, short, a]), prefix + '0'.repeat(12))
  assert.equal(simhash([short, a]), prefix)
  assert.equal(similarity(prefix, simhash([a])), 1)
  assert.equal(similarity(simhash([a]), prefix), 52 / 64)
  assert.equal(similarity(prefix, ''), 0)
  assert.ok(Number.isNaN(similarity('', prefix)))
})

test('votes must preserve JavaScript floating-point addition order', () => {
  const a = weighted('a', 0.1)
  const b = weighted('a', 0.2)
  const c = weighted('a', -0.3)
  assert.equal(simhash([a, b, c]), simhash([a]))
  assert.equal(simhash([a, b, c]), upstream.simhash([a, b, c]))
  assert.equal(simhash([a, b, weighted('a', -(0.1 + 0.2))]), '0'.repeat(64))
  const large = weighted('a', 1e20)
  const negative = weighted('a', -1e20)
  assert.equal(simhash([large, negative, a]), simhash([a]))
  assert.equal(simhash([a, large, negative]), '0'.repeat(64))
})

test('100,000 deterministic weighted cases match npm and the pinned GitHub checkout', () => {
  const next = randomSource(0x5eed2026)
  let previous = simhash()
  for (let i = 0; i < 100_000; i++) {
    const tokens = randomTokens(next, i % 100 === 0 ? 32 : 1 + next() % 5)
    // Keep every case distinct, including documents drawn from the small word list.
    tokens[0].text = i + ':' + tokens[0].text
    const expected = upstream.simhash(tokens)
    const message = 'seed 0x5eed2026, case ' + i
    assert.equal(simhash(tokens), expected, message)
    assert.equal(release.simhash(tokens), expected, message)
    const score = upstream.similarity(expected, previous)
    assert.equal(similarity(expected, previous), score, message)
    assert.equal(release.similarity(expected, previous), score, message)
    previous = expected
  }
})
