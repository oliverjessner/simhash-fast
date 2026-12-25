import { readFileSync, writeFileSync } from 'node:fs'
import { hashText, hammingPacked, tokenize } from '../index.js'

const stories = JSON.parse(readFileSync(new URL('./stories.json', import.meta.url), 'utf8'))
const article = ({ title, lead, detail }) => [title, lead, detail].join('\n')
const distances = [0, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32]
const categories = ['exact', 'minor', 'headline', 'reordered', 'syndicated', 'sameTopic', 'unrelated']
const pairs = []
const texts = new Set()

// Labels reflect editorial provenance, independent of any fingerprint or score.
function compare(id, left, right, category, duplicate) {
  texts.add(right)
  const distance = hammingPacked(hashText(left, { packed: true }), hashText(right, { packed: true }))
  pairs.push({ id, category, duplicate, distance })
}

for (const [i, story] of stories.entries()) {
  const { id, title, lead, detail, edit, alternate, syndication, sameTopic } = story
  const original = article(story)
  compare(id, original, original, 'exact', true)
  compare(id, original, original.replace(...edit), 'minor', true)
  compare(id, original, article({ ...story, title: alternate }), 'headline', true)
  compare(id, original, [title, detail, lead].join('\n'), 'reordered', true)
  compare(id, original, [syndication, detail].join('\n'), 'syndicated', true)
  compare(id, original, sameTopic, 'sameTopic', false)
  compare(id, original, article(stories[(i + 1) % stories.length]), 'unrelated', false)
}

function score(maxDistance) {
  const matches = Object.fromEntries(categories.map(name => [name, 0]))
  let tp = 0, fp = 0, tn = 0, fn = 0
  for (const { distance, duplicate, category } of pairs) {
    if (distance <= maxDistance) {
      matches[category]++
      if (duplicate) tp++
      else fp++
    } else if (duplicate) fn++
    else tn++
  }
  return {
    maxDistance, matches, tp, fp, tn, fn,
    precision: tp / (tp + fp),
    recall: tp / (tp + fn),
    f1: 2 * tp / (2 * tp + fp + fn)
  }
}

// Each distinct bag contributes once. Count pairs, including all pairs
// within the same fingerprint bucket, rather than counting occupied buckets.
function describe(documents) {
  const bags = new Set()
  const buckets = new Map()
  const ones = new Array(64).fill(0)
  let collisionPairs = 0
  for (const text of documents) {
    const bag = JSON.stringify(tokenize(text).sort())
    if (bags.has(bag)) continue
    bags.add(bag)
    const bits = hashText(text)
    const previous = buckets.get(bits) ?? 0
    collisionPairs += previous
    buckets.set(bits, previous + 1)
    for (let bit = 0; bit < 64; bit++) ones[bit] += Number(bits[bit])
  }
  const rates = ones.map(count => count / bags.size)
  return {
    distinctTexts: documents.size, distinctBags: bags.size, collisionPairs,
    min: Math.min(...rates), mean: rates.reduce((a, b) => a + b) / 64, max: Math.max(...rates), rates
  }
}

// Nonzero xorshift32 states give distinct ASCII tokens in the sampled range.
const seed = 0x5eed1234
let state = seed
function token() {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return (state >>> 0).toString(36)
}

function synthetic(size) {
  const documents = new Set()
  for (let i = 0; i < 10_000; i++) documents.add(Array.from({ length: size }, token).join(' '))
  return describe(documents)
}

const scores = distances.map(score)
const distribution = {
  stories: describe(texts),
  single: synthetic(1),
  odd: synthetic(23),
  even: synthetic(24)
}
const report = { algorithm: 'simhash64-v1', seed, stories: stories.length, pairs, scores, distribution }

function tables() {
  const metric = number => number.toFixed(3)
  const percent = number => (100 * number).toFixed(2) + '%'
  const lines = [
    '| Max bits | TP | FP | TN | FN | Precision | Recall | F1 |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  ]
  for (const { maxDistance, tp, fp, tn, fn, precision, recall, f1 } of scores) {
    lines.push(`| ${maxDistance} | ${tp} | ${fp} | ${tn} | ${fn} | ${metric(precision)} | ${metric(recall)} | ${metric(f1)} |`)
  }
  lines.push('', '### Pairs accepted out of ' + stories.length + ' per category', '',
    '| Max bits | Exact | Minor | Headline | Reordered | Syndicated | Same topic (FP) | Unrelated (FP) |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
  for (const { maxDistance, matches } of scores) {
    lines.push(`| ${maxDistance} | ${categories.map(key => matches[key]).join(' | ')} |`)
  }
  lines.push('', '### Fraction of fingerprints with each bit set', '',
    '| Corpus | Unique texts | Unique token bags | Colliding pairs | Min | Mean | Max |',
    '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |')
  for (const [key, name] of [['stories', 'News'], ['single', '1 token'], ['odd', '23 tokens'], ['even', '24 tokens']]) {
    const { distinctTexts, distinctBags, collisionPairs, min, mean, max } = distribution[key]
    lines.push(`| ${name} | ${distinctTexts} | ${distinctBags} | ${collisionPairs} | ${percent(min)} | ${percent(mean)} | ${percent(max)} |`)
  }
  return lines.join('\n')
}

if (process.argv.includes('--write')) {
  const path = new URL('../docs/accuracy.md', import.meta.url)
  const previous = readFileSync(path, 'utf8')
  const marker = /<!-- accuracy:start -->[\s\S]*?<!-- accuracy:end -->/
  if (!marker.test(previous)) throw new Error('Missing accuracy table markers')
  writeFileSync(path, previous.replace(marker, `<!-- accuracy:start -->\n${tables()}\n<!-- accuracy:end -->`))
} else {
  console.log(JSON.stringify(report, null, 2))
}
