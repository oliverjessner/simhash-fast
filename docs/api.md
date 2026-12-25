# JavaScript API

Use named exports from `simhash-fast` with `import` or `require`. See the [declarations](../index.d.ts) for overloads, [examples](examples.md) for workflows and [architecture](architecture.md) for the wire format.

## Types and errors

- A `Token` is a string with implicit weight 1 or `{ text: string, weight: number }`. An explicit weight is required for objects. Repetition adds votes. Negative weights subtract them. Zero is allowed.
- A `Packed` value is a JavaScript array of exactly two integers in [0, 4294967295], high word first. The array can be frozen. Typed arrays are outside the contract.
- Token and document inputs are arrays. Omitting the token array, or passing `undefined` to a low-level hash, means an empty document. A token containing an empty string is still a feature.
- Invalid types, missing fields, unknown options, malformed pairs and malformed fixed-width strings throw `TypeError`. Nonfinite weights, invalid normalization forms and out-of-range numeric thresholds throw `RangeError`. Callback exceptions propagate. No input is mutated.
- Numbers follow JavaScript binary64 arithmetic in input order. Avoid overflow and prefer bounded integers when exact vote cancellation matters. For example, `0.1 + 0.2 - 0.3` is positive. Do not aggregate fractional weights first if compatibility matters.

## Low-level hashing

```js
import { simhash, simhash64, simhash64Packed } from 'simhash-fast'

const features = [{ text: 'port', weight: 2 }, { text: 'bridge', weight: 0.5 }]
console.log(simhash(features))
console.log(simhash64(features))
console.log(simhash64Packed(features))
```

| Call | Output | Format |
| --- | --- | --- |
| `simhash(tokens = [])` | Binary string, 8–64 bits in multiples of four | Legacy |
| `simhash64(tokens = [])` | Exactly 64 binary digits, high bit first | simhash64-v1 |
| `simhash64Packed(tokens = [])` | Fresh `[high, low]` | simhash64-v1 |

All three visit the original strings without normalization. Empty arrays yield 64 zero bits. Ties resolve to zero. A zero-weight feature can still affect legacy width. Each call takes O(tokens + total UTF-16 code units) time and O(1) auxiliary space.

## Comparing fingerprints

```js
import { similarity, hammingPacked, similarityPacked, isSimilar } from 'simhash-fast'

console.log(similarity('01', '0100')) // 1
console.log(hammingPacked([0, 0], [1, 3])) // 3
console.log(similarityPacked([0, 0], [1, 3])) // 0.953125
console.log(isSimilar([0, 0], [1, 3], 61 / 64)) // true
```

| Call | Result | Cost |
| --- | --- | --- |
| `similarity(a, b)` | Fraction of positions in string `a` equal to `b` at the same index. `NaN` for empty `a`. Works symmetrically for two 64-bit strings. | O(a.length) |
| `hammingPacked(a, b)` | Differing bits, integer 0–64 | O(1) |
| `similarityPacked(a, b)` | `1 - hammingPacked(a, b) / 64` | O(1) |
| `isSimilar(a, b, threshold = 0.9)` | Boolean for similarity ≥ threshold, both packed or both 64 binary digits | O(1) |

All comparisons use O(1) space. A threshold is a fraction in [0, 1]. For a maximum distance of `d` use `1 - d / 64`. At the default, at most six bits may differ. Comparing fingerprints from different algorithms or text policies gives meaningless scores even if widths match.

## Text and batches

```js
import { tokenize, hashText, hashBatch } from 'simhash-fast'

console.log(tokenize('Café 東京')) // ['café', '東', '京']
console.log(hashText('Café 東京', { packed: true }))
console.log(hashBatch(['One', 'Two'], { lowercase: false }))
```

| Call | Output |
| --- | --- |
| `tokenize(text, options?)` | Array of strings by default, or the validated result of your tokenizer |
| `hashText(text, options?)` | simhash64-v1 binary string or packed pair |
| `hashBatch(documents, options?)` | Array of results in order, same format for every document |

Use an options object with these keys. Defaults apply to omitted keys.

| Key | Default | Meaning |
| --- | --- | --- |
| `normalize` | `'NFC'` | `'NFC'`, `'NFD'`, `'NFKC'`, `'NFKD'` or `false` to preserve input form |
| `lowercase` | `true` | Apply JavaScript `toLowerCase()` after normalization |
| `tokenizer` | Built in | Synchronous function receiving prepared text, returning an array of tokens |
| `packed` | `false` | Select word pairs for hashing. Has no effect on `tokenize`. |

The default groups runs of Unicode letters, marks and numbers. Han, Hiragana and Katakana script characters and Unicode symbols are separate code points. Punctuation, spaces, controls and joiners are discarded. Mixed-script word runs can stay together. Combining marks or variation selectors can form their own tokens or join adjacent runs. A joined emoji can produce multiple tokens. Thai and other scripts without spaces can form very long runs. Supply a language-aware tokenizer for word boundaries or a grapheme segmenter for emoji. Freeze its version and locale alongside your data. Unicode tables can vary by engine.

Tokenization and hashing take linear time and memory in document length with defaults. A batch takes O(total length + document count) time and O(longest document + document count) space including results. Custom callbacks add their own cost and the cost of processing their output. Empty or punctuation-only documents can share a fingerprint. Reject them before matching using `tokenize(text).length` if required.
