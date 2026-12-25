# simhash-fast

Find near-duplicate articles, pages and text chunks in JavaScript. Compute a fingerprint once, then compare two pairs of 32-bit words. Use the same synchronous core in browsers, Node ESM and CommonJS. A streaming CLI handles JSONL pipelines.

[![CI](https://github.com/oliverjessner/simhash-fast/actions/workflows/ci.yml/badge.svg)](https://github.com/oliverjessner/simhash-fast/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Node 22.13+](https://img.shields.io/badge/Node-22.13%2B-43853d)](package.json)
[![Zero runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-276749)](package.json)

## Measured performance

The low-level hash uses constant scratch space, independent of document size. Compatibility tests check 100,000 seeded inputs against both the npm release and pinned GitHub source.

See the [64-bit comparison](docs/benchmarks.md#fixed-width-comparison) for the latest voting and formatting changes. The upstream comparison below records the earlier implementation at `5279938`.

<!-- bench:start -->
Measured on 2026-12-25 with Node v26.15.0 on Apple M2 Pro (darwin, arm64).
Hash rates are medians across 12 datasets, using the median of 5 rounds per dataset. Speedups are medians of paired ratios.

| Tokens | @biu docs/s | GitHub docs/s | Compatible docs/s | vs @biu | v1 packed docs/s¹ |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 514,886.59 | 507,484.39 | 2,608,809.15 | 5.3× | 32,566,121.63 |
| 10 | 49,878.46 | 49,981.4 | 485,193.13 | 9.2× | 694,049.17 |
| 100 | 4,433.83 | 4,615.35 | 69,527.71 | 14.7× | 77,949.87 |
| 1,000 | 462.62 | 461.75 | 7,571.64 | 16.4× | 8,318.38 |
| 10,000 | 43.18 | 43.42 | 773.91 | 17.9× | 841.88 |
| 100,000 | 4.24 | 4.29 | 77.65 | 18.2× | 81.39 |

¹ v1 uses a different algorithm. Only the compatible column is a drop-in comparison.

| Comparisons per round | @biu string pairs/s | Packed pairs/s | Speedup |
| ---: | ---: | ---: | ---: |
| 1,000,000 | 2,331,202.03 | 56,806,213.78 | 24.4× |
| 10,000,000 | 2,299,027.89 | 56,274,501.39 | 24.5× |

Both comparison paths use the same 64 bits. Inputs are already encoded. Conversion and hashing are excluded.
<!-- bench:end -->

See the [benchmark methodology](docs/benchmarks.md) and [raw samples](bench/reference/full.json) for all datasets, other algorithms and limitations. Results vary with hardware, runtime and input.

## Installation

This branch is unreleased. In a checkout, run `npm pack` and install the local tarball in a consumer project.

```sh
npm install /path/to/simhash-fast-1.0.0.tgz
```

Node 22.13+ supports both module systems. For a browser, serve `index.js` as an ES module and import it by URL. The core requires Unicode set notation in regular expressions. There is no build or runtime service.

## Quick start

```js
import { hashText, hammingPacked, isSimilar } from 'simhash-fast'

const a = hashText('The bridge opens today.', { packed: true })
const b = hashText('The bridge opens today!', { packed: true })

console.log(hammingPacked(a, b)) // 0
console.log(isSimilar(a, b)) // true
```

```cjs
const { hashText } = require('simhash-fast')
console.log(hashText('Hello world', { packed: true })) // [269500422, 285212739]
```

## Common uses

| Workflow | How to use the result |
| --- | --- |
| [RSS article deduplication](docs/examples.md#rss-article-deduplication) | Review repeated bodies while retaining feed IDs. |
| [News monitoring](docs/examples.md#news-monitoring) | Compare bodies independently of headlines. |
| [Web crawling](docs/examples.md#web-crawling) | Identify print pages and mirrors after boilerplate removal. |
| [Search engines](docs/examples.md#search-engines) | Re-rank candidates by Hamming distance. |
| [Document similarity](docs/examples.md#document-similarity) | Weight the title separately. |
| [RAG dataset deduplication](docs/examples.md#rag-dataset-deduplication) | Review redundant chunks before embedding. |
| [LLM preprocessing](docs/examples.md#llm-preprocessing) | Preserve case and code punctuation with a custom tokenizer. |
| [AI agent memory](docs/examples.md#ai-agent-memory-deduplication) | Find overlapping notes within one user scope. |

## API

All exports are synchronous. Each token is a string or `{ text, weight }` with a finite numeric weight. All low-level calls leave input strings untouched.

| Export | Returns |
| --- | --- |
| `simhash(tokens)` | Legacy binary string |
| `similarity(a, b)` | Matching fraction over the left string |
| `simhash64(tokens)` | Exactly 64 binary digits |
| `simhash64Packed(tokens)` | Unsigned `[high, low]` array |
| `hammingPacked(a, b)` | Integer distance from 0 to 64 |
| `similarityPacked(a, b)` | `1 - distance / 64` |
| `isSimilar(a, b, threshold = 0.9)` | Inclusive comparison for two v1 strings or two packed pairs |
| `tokenize(text, options)` | Prepared tokens |
| `hashText(text, options)` | v1 string or packed pair |
| `hashBatch(documents, options)` | Fingerprints in input order |

See the [API guide](docs/api.md) for all options, errors and complexity, and [declarations](index.d.ts) for typed consumers.

## Compatibility mode

Use this for existing `@biu/simhash@0.1.1` data. Keep the original token order and comparison direction. The result can be shorter than 64 bits, and similarity can change if arguments are swapped.

```js
import { simhash, similarity } from 'simhash-fast'

const a = simhash([{ text: 'case15', weight: 1 }])
console.log(a.length) // 60
console.log(similarity(a, a)) // 1
```

## Fixed-width mode

For new indexes use `simhash64-v1`. Low-level calls hash raw features. `hashText` normalizes to NFC and lowercases by default. It groups letters, marks and numbers, splitting Han, Hiragana, Katakana and symbols into individual code points. Use a [custom tokenizer](docs/examples.md#custom-segmentation) for linguistic word boundaries or joined emoji.

```js
import { simhash64, tokenize } from 'simhash-fast'

const title = tokenize('Late trains').map(text => ({ text, weight: 2 }))
const bits = simhash64([...title, ...tokenize('Repairs delayed the morning service.')])
console.log(bits.length) // 64
```

## Packed fingerprints

Keep the two unsigned words intact. A JavaScript Number cannot represent every 64-bit integer exactly.

```js
import { simhash64Packed, similarityPacked } from 'simhash-fast'

const a = simhash64Packed(['harbor', 'ferry'])
const b = simhash64Packed(['harbor', 'ferry', 'late'])
console.log(similarityPacked(a, b))
```

## Batch processing

```js
import { hashBatch } from 'simhash-fast'

const pairs = hashBatch(['Brücke', '東京', '🚋'], { packed: true })
console.log(pairs.length) // 3
```

The array API holds all outputs. Use the JSONL command for larger streams.

## CLI

Run the installed `simhash-fast` binary, or use `node bin/simhash-fast.js` in a checkout.

```sh
simhash-fast hash "Hello world"
simhash-fast hash --file article.txt --json
simhash-fast compare --file-a a.txt --file-b b.txt --threshold 0.9 --json
simhash-fast distance "$(simhash-fast hash one)" "$(simhash-fast hash two)"
simhash-fast batch --input documents.jsonl
simhash-fast --help
simhash-fast --version
```

Each nonblank batch line is an object such as `{"id":"a","text":"Hello"}`. Results keep the ID. A score below threshold exits 1 with a result. Input, I/O and internal errors exit 2, 3 and 4 with JSON on stderr. See [CLI details](docs/cli.md).

## AI agent integration

Start with [llms.txt](llms.txt) or the [combined reference](llms-full.txt). Use [input](schemas/cli-input.json) and [output](schemas/cli-output.json) schemas to validate records. [Agent examples](docs/agent-integration.md) cover review decisions and partial batches.

## How SimHash works

Each feature casts 64 signed votes. A positive final sum sets a bit. Zero or negative sums clear it. Similar bags of features often share many bits. The Hamming distance counts the positions that differ. See the [versioned algorithm and vectors](docs/architecture.md).

## Accuracy and thresholds

On [140 labeled pairs](docs/accuracy.md) built from 20 fictional English news briefs, a six-bit limit caught all 20 minor edits and 67 of 100 positives overall, with no false positives among 40 negatives. A 12-bit limit caught 93 positives and accepted four negatives. Use these as starting points for review. The examples share stories and there is no held-out split. Validate on your own candidate distribution.

## Optimization

The core skips counters for a single token. With unit weights it counts four votes per addition and combines blocks of 255 tokens. Other weights retain ordered floating-point addition. Packed comparisons use XOR and parallel bit counting. Numeric alignment preserves missing leading nibbles in legacy mode without allocating hex strings.

## Migration

Keep the legacy index readable while backfilling v1 from source text or original features. Store algorithm and preprocessing versions, rebuild candidate indexes and retune thresholds. Padding old strings cannot recover v1. Follow the [migration guide](docs/migration.md).

## Limitations

- Empty token lists yield 64 zero bits. Filter empty records before matching.
- Different texts can produce identical fingerprints. A date or negation can change the meaning with little change in the score.
- SimHash measures feature overlap. Use semantic retrieval for paraphrases or translations. Confirm exact equality against the source.
- The library supplies no search index. Comparing every document with every other document takes quadratic time.

## Development and testing

```sh
npm ci --ignore-scripts --allow-remote=root
npm test
npm run coverage
npm run test:types
npx playwright install chromium
npm run test:browser
npm run test:package
npm run accuracy
npm run bench:quick
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) and [SECURITY.md](SECURITY.md). Include a failing test for fixes and comparable measurements for performance changes.

## License and credits

[MIT](LICENSE). Compatibility follows [nanokind/simhash](https://github.com/nanokind/simhash/tree/78801a31416fca9e3b69aaac7097898db2182650) and [@biu/simhash](https://www.npmjs.com/package/@biu/simhash/v/0.1.1) by MO. The lookup3 work builds on Bob Jenkins' algorithm and the [JavaScript implementation by Kandy Software](https://github.com/vkandy/simhash-js).
