import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { hashText } from '../index.js'

const stories = JSON.parse(readFileSync(new URL('../evaluation/stories.json', import.meta.url), 'utf8'))
const program = fileURLToPath(new URL('../evaluation/run.js', import.meta.url))
const report = JSON.parse(execFileSync(process.execPath, [program], { encoding: 'utf8' }))

test('all seven labels per story and independently counted bit distances', () => {
  assert.equal(report.algorithm, 'simhash64-v1')
  assert.equal(report.stories, 20)
  assert.equal(report.pairs.length, 140)
  assert.equal(new Set(stories.map(s => s.id)).size, 20)
  const originals = stories.map(s => [s.title, s.lead, s.detail].join('\n'))
  for (const [i, story] of stories.entries()) {
    const { id, title, lead, detail, edit, alternate, syndication, sameTopic } = story
    assert.equal(originals[i].split(edit[0]).length, 2)
    const candidates = {
      exact: originals[i],
      minor: originals[i].replace(...edit),
      headline: [alternate, lead, detail].join('\n'),
      reordered: [title, detail, lead].join('\n'),
      syndicated: [syndication, detail].join('\n'),
      sameTopic,
      unrelated: originals[(i + 1) % stories.length],
    }
    const group = report.pairs.filter(p => p.id === id)
    assert.deepEqual(group.map(p => p.category).sort(), Object.keys(candidates).sort())
    const original = hashText(originals[i])
    for (const { category, distance, duplicate } of group) {
      assert.equal(duplicate, !['sameTopic', 'unrelated'].includes(category))
      const other = hashText(candidates[category])
      assert.equal(distance, [...original].filter((bit, j) => bit !== other[j]).length)
      if (category === 'exact' || category === 'reordered') assert.equal(distance, 0)
    }
  }
})

test('inclusive thresholds give consistent precision, recall and F1', () => {
  assert.ok(report.scores.length > 5)
  const { tp, fp, tn, fn } = report.scores.find(score => score.maxDistance === 12)
  assert.deepEqual([tp, fp, tn, fn], [93, 4, 36, 7])
  for (const score of report.scores) {
    const selected = report.pairs.filter(pair => pair.distance <= score.maxDistance)
    const tp = selected.filter(pair => pair.duplicate).length
    const fp = selected.length - tp
    assert.deepEqual([score.tp, score.fp, score.tn, score.fn], [tp, fp, 40 - fp, 100 - tp])
    assert.equal(score.precision, tp / selected.length)
    assert.equal(score.recall, tp / 100)
    assert.equal(score.f1, 2 * tp / (selected.length + 100))
    for (const [category, count] of Object.entries(score.matches)) {
      assert.equal(count, selected.filter(p => p.category === category).length)
    }
  }
})

test('distribution excludes duplicate bags and reflects zero votes on ties', () => {
  const { stories, single, odd, even } = report.distribution
  assert.equal(stories.distinctTexts, 120)
  assert.equal(stories.distinctBags, 100)
  assert.equal(stories.collisionPairs, 3)
  for (const sample of [single, odd, even]) {
    assert.equal(sample.distinctBags, 10_000)
    assert.equal(sample.collisionPairs, 0)
    assert.equal(sample.rates.length, 64)
    const expected = sample === even ? 0.4194 : 0.5
    for (const rate of sample.rates) assert.ok(Math.abs(rate - expected) < 0.03)
  }
})
