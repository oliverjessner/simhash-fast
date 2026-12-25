import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as api from 'simhash-fast'
const { tokenize, hashBatch, hashText, simhash64, simhash64Packed } = api

test('native ESM and CommonJS expose the same functions and versioned vector', () => {
  const cjs = createRequire(import.meta.url)('simhash-fast')
  assert.deepEqual(Object.keys(cjs).sort(), Object.keys(api).sort())
  for (const name of Object.keys(api)) assert.equal(api[name], cjs[name])
  assert.deepEqual(hashText('Hello world', { packed: true }), [269500422, 285212739])
})

test('default policy retains symbols, groups marks and splits Han and kana', () => {
  assert.deepEqual(tokenize('FÜNF\t猫abc東京ひらカナ 123! नमस्ते 😀'), [
    'fünf', '猫', 'abc', '東', '京', 'ひ', 'ら', 'カ', 'ナ', '123', 'नमस्ते', '😀'
  ])
  assert.deepEqual(tokenize('👩‍💻★$'), ['👩', '💻', '★', '$'])
  assert.deepEqual(tokenize('Hello—WORLD. عربي 한국어'), ['hello', 'world', 'عربي', '한국어'])
  assert.deepEqual(tokenize('...\n '), [])
  assert.equal(hashText(''), '0'.repeat(64))
  assert.equal(hashText('...'), hashText(''))
  assert.equal(hashText('ÉTÉ'), hashText('été'))
})

test('normalization, case policy and custom tokenizer precede voting', () => {
  assert.deepEqual(tokenize('A\u0308', { normalize: false, lowercase: false }), ['A\u0308'])
  assert.deepEqual(tokenize('ﬂ', { normalize: 'NFKC' }), ['fl'])
  assert.deepEqual(tokenize('É', { normalize: 'NFD' }), ['e\u0301'])
  assert.deepEqual(tokenize('ℌ', { normalize: 'NFKD', lowercase: false }), ['H'])
  const tokenizer = s => [{ text: s, weight: 2 }, 'second']
  assert.deepEqual(tokenize('E\u0301', { tokenizer }), tokenizer('é'))
  assert.equal(hashText('E\u0301', { tokenizer }), simhash64(['é']))
  const fail = () => { throw new Error('callback failed') }
  assert.throws(() => hashText('ok', { tokenizer: fail }), /callback failed/)
})

test('batch agrees with individual hashes and owns independent results', () => {
  const docs = Object.freeze(['Hello WORLD', '你好', '👩‍💻', '', 'hello world'])
  assert.deepEqual(hashBatch(docs), docs.map(s => hashText(s)))
  const pairs = hashBatch(docs, { packed: true })
  assert.deepEqual(pairs, docs.map(s => simhash64Packed(tokenize(s))))
  assert.notStrictEqual(pairs[0], pairs.at(-1))
  assert.deepEqual(hashBatch([], { packed: true }), [])
  assert.deepEqual(hashBatch(docs, { tokenizer: s => [s] }), docs.map(s => simhash64([s.toLowerCase()])))
})

test('reject invalid documents, configuration and tokenizer output', () => {
  for (const options of [null, [], 1, { packed: 'yes' }, { lowercase: 1 }, { tokenizer: false },
    { normalize: 'wrong' }, { unknown: true }]) {
    assert.throws(() => tokenize('x', options))
    assert.throws(() => hashBatch([], options))
  }
  for (const result of [null, 'word', [null], [{ text: 'test', weight: NaN }]]) {
    for (const fn of [tokenize, hashText]) assert.throws(() => fn('x', { tokenizer: () => result }))
  }
  assert.throws(() => hashBatch(null))
  assert.throws(() => hashBatch(['text', undefined]))
  assert.throws(() => hashText(5))
  assert.throws(() => api.similarity(null, '1'), TypeError)
})
