# Examples

Each snippet is a self-contained ES module. All text here is illustrative. Store the source and verify critical changes before merging records.

## RSS article deduplication

Use the parsed article body. Keep tokens so a feed entry containing only punctuation cannot match another empty entry.

```js
import { tokenize, simhash64Packed, hammingPacked } from 'simhash-fast'

const feed = ['North bridge reopens today', 'North bridge reopens today!', '...']
const candidates = []
for (const [id, body] of feed.entries()) {
  const tokens = tokenize(body)
  if (tokens.length === 0) continue
  const hash = simhash64Packed(tokens)
  const match = candidates.find(row => hammingPacked(row.hash, hash) <= 6)
  if (match) console.log({ id, reviewAgainst: match.id })
  candidates.push({ id, hash })
}
```

## News monitoring

Track changed headlines separately from body reuse. A matching fingerprint can conceal a changed date.

```js
import { hashText, hammingPacked } from 'simhash-fast'

const oldStory = { title: 'Bridge closed', body: 'Repairs continue through Tuesday.' }
const update = { title: 'Work continues', body: 'Repairs continue through Thursday.' }
const fp = story => hashText(story.body, { packed: true })
console.log({ titleChanged: oldStory.title !== update.title,
  distance: hammingPacked(fp(oldStory), fp(update)), bodyChanged: oldStory.body !== update.body })
```

## Web crawling

Remove templates, navigation and scripts during extraction. Keep the URL even when text is repeated.

```js
import { hashText, isSimilar } from 'simhash-fast'

const pages = [
  { path: '/story', main: 'Service returns on the eastern rail line' },
  { path: '/print/story', main: 'Service returns on the eastern rail line.' }
]
const [a, b] = pages.map(page => hashText(page.main))
if (isSimilar(a, b, 0.9375)) console.log(pages.map(page => page.path))
```

## Search engines

Re-rank a small candidate list by distance from an existing document. For a large collection, use a separate candidate index and verify distances after retrieval.

```js
import { hashBatch, hammingPacked } from 'simhash-fast'

const [query, ...pool] = hashBatch(['red ferry', 'new red ferry', 'summer concert'], { packed: true })
const related = pool.map((fp, id) => ({ id, distance: hammingPacked(query, fp) }))
console.log(related.sort((a, b) => a.distance - b.distance))
```

## Document similarity

Assign extra weight to a title in a consistent policy.

```js
import { tokenize, simhash64Packed, similarityPacked } from 'simhash-fast'

function fingerprint(title, body) {
  const header = tokenize(title).map(text => ({ text, weight: 1.5 }))
  return simhash64Packed([...header, ...tokenize(body)])
}
console.log(similarityPacked(fingerprint('Lake', 'The lake froze'), fingerprint('Lake', 'The lake thawed')))
```

## RAG dataset deduplication

Identify candidate chunks before embedding, keep provenance and check content equality before eliminating exact duplicates.

```js
import { hashBatch, hammingPacked } from 'simhash-fast'

const chunks = ['Use port 8080 in development', 'Use port 8080 in development', 'Use port 8081 in development']
const hashes = hashBatch(chunks, { packed: true })
for (let i = 1; i < chunks.length; i++) {
  if (hammingPacked(hashes[0], hashes[i]) <= 6) {
    console.log({ pair: [0, i], exact: chunks[0] === chunks[i] })
  }
}
```

## LLM preprocessing

Preserve case for identifiers and use a delimiter policy that keeps source punctuation.

```js
import { hashText } from 'simhash-fast'

const policy = { lowercase: false, normalize: false, tokenizer: s => s.match(/\S+/gu) ?? [] }
console.log(hashText('const MAX = 4', policy))
```

## AI agent memory deduplication

Limit matches to the same user and context. Require review when dates, negation or preferences differ.

```js
import { hashText, isSimilar } from 'simhash-fast'

const memories = [{ scope: 'alpha', text: 'Use plain text for weekly reports.' }]
const incoming = { scope: 'alpha', text: 'Use plain text for weekly reports!' }
const fp = hashText(incoming.text)
const review = memories.filter(m => m.scope === incoming.scope && isSimilar(fp, hashText(m.text)))
console.log(review)
```

## Custom segmentation

Use a linguistic segmenter for text without reliable whitespace. Its dictionary can change with ICU updates. Save the locale, runtime version and segmentation policy.

```js
import { hashText } from 'simhash-fast'

const segmenter = new Intl.Segmenter('ja', { granularity: 'word' })
const tokenizer = text => Array.from(segmenter.segment(text))
  .filter(part => part.isWordLike).map(part => part.segment)
console.log(hashText('図書館で本を読みました。', { tokenizer }))
```
