# Migrating stored fingerprints

Keep `simhash(tokens)` and `similarity(a, b)` when querying existing @biu data. Preserve tokenization, token order, exact string contents, weights and comparison direction. For example, `simhash(['case15'])` has 60 bits. A full 64-bit legacy output can still differ from v1. Neither padding nor splitting legacy strings recovers discarded information or corrects the token hash.

1. Label the existing column `biu-0.1.1`. Capture the old tokenizer, normalization policy and representative query results, including the argument order of each comparison.
2. Add independent v1 columns for the high and low unsigned words or a 64-character binary string. Store algorithm and text-policy versions. Use sufficiently wide integer columns if your database has signed integers only.
3. From original text with a pinned text policy, or original tokens with their original weights, compute v1 for both new and archived records. Write both formats during the transition. When source material is unavailable, retain a separate legacy index.
4. Rebuild candidate indexes. Compare within each format, never across versions. Review labeled matches and misses, tune thresholds and verify empty records. Keep per-version counts and spot-check backfilled rows.
5. Switch reads only after acceptance. Keep the legacy path for rollback until your retention policy permits removal.

```js
import { simhash, simhash64Packed } from 'simhash-fast'

const features = [{ text: 'café', weight: 2 }, { text: 'market', weight: 1 }]
const record = {
  legacy: simhash(features),
  algorithm: 'simhash64-v1',
  policy: 'editorial-features-v1',
  words: simhash64Packed(features)
}
console.log(record)
```

To switch representations within v1, concatenate both words padded to 32 binary digits or read the first and last 32 digits separately. This operation is lossless only when the format is known.

```js
import { hashText } from 'simhash-fast'

const bits = hashText('A document')
const words = [Number('0b' + bits.slice(0, 32)), Number('0b' + bits.slice(32))]
const restored = words.map(word => word.toString(2).padStart(32, '0')).join('')
console.log(restored === bits) // true
```
