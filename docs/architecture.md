# Architecture and fingerprint specification

The entire synchronous library is [index.js](../index.js). This is native ECMAScript targeting ES2026 with no build, dependencies, top-level await or Node imports. Node 22.13+ loads the same file via [synchronous require of ESM](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require). Modern browsers need ESM and [Unicode sets in regular expressions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Character_class). The CLI owns all I/O and reads the package version directly.

## simhash64-v1

This identifier covers the low-level token algorithm. Store a separate identifier for preprocessing, such as `default-nfc-lower-v1` with the runtime Unicode version. Specify the actual tokenizer and policy whenever using other choices.

1. Process each string as UTF-16LE code units with no byte order mark. Preserve lone surrogates. No implicit text transforms occur at this layer.
2. Run Bob Jenkins' lookup3 `hashlittle2` with both seeds zero. Initialize `a = b = c = 0xdeadbeef + byteLength` modulo 2³². Each full block adds three little-endian 32-bit words. Mix while more than 12 bytes remain. Add the final 1–12 bytes with missing bytes zero and apply final mixing. Empty input skips mixing. Arithmetic wraps modulo 2³² and rotates use logical right shifts. Use `b` as the high word and `c` as the low word.
3. For each of 64 positions, add the feature weight for a one and its negation for a zero. Accumulate binary64 values from zero in input order. Emit one only for strictly positive sums. Empty documents and ties therefore emit zero.
4. Serialize unsigned words in `[high, low]` order or concatenate their two 32-digit binary representations. To store bytes, write each word in big-endian order with `DataView.setUint32(offset, word, false)`. Avoid a single JS Number for 64-bit storage.

| Ordered input | High word in hex | Low word in hex |
| --- | --- | --- |
| `[]` | 00000000 | 00000000 |
| `['']` | deadbeef | deadbeef |
| `['a']` | 4b7f869d | 42b17671 |
| `['abcdefg']` | 8dcf85ee | edd121c2 |
| `['👩‍💻']` | 514f5fb4 | ec69fcf7 |

The [independent test oracle](../test/helpers/reference.js) uses explicit bytes and BigInt. The [core tests](../test/core.test.js) pin vectors across releases. Any output change needs a distinct version and an explicit migration.

## Compatibility audit

The npm release [@biu/simhash 0.1.1](https://www.npmjs.com/package/@biu/simhash/v/0.1.1) and [GitHub revision 78801a3](https://github.com/nanokind/simhash/tree/78801a31416fca9e3b69aaac7097898db2182650) have identical library sources. The checkout for this project contained only a README. There was no separate optimized prototype to measure.

- Upstream uses the string length in code units. It adds four code units shifted by 0, 8, 16 and 24 bits. Characters above 255 overlap or truncate. Its rotate uses an arithmetic right shift, propagating the sign. Both quirks remain in compatibility mode.
- It converts two unsigned words to unpadded hexadecimal and expands each digit to four bits. The first token sets the result length. A shorter subsequent token turns missing positions into `NaN` for all later reductions, forcing a zero suffix. A longer one is truncated. The new compatibility path aligns these bits numerically with `Math.clz32` and masks beyond the shortest width.
- The upstream score compares through the length of the first argument. Missing positions count as differences, extra positions are ignored and an empty left string gives `NaN`. The empty document fingerprint is 64 zeros, distinct from an empty fingerprint string.
- Fractional weights retain JavaScript addition order and rounding. The compatibility guarantee covers the documented finite weighted objects. String shorthand is an extension. Malformed objects and nonfinite votes fail explicitly.

## Cost and state

The original code expands every token to an array of signed votes and reduces these arrays with repeated allocation. The numeric implementation reuses two scratch words inside a call. A single token can invert, clear or return the word pair without allocating counters. Partial input words wrap to 32 bits before mixing, even for long sequences of high UTF-16 code units.

For v1 unit weights, the 64 one-bit counts fit in the 64 bytes of a 16-element Uint32Array for up to 255 tokens. Masking with `0x01010101` selects four bits at the same offset in four bytes. Adding that mask updates four independent counts at once. No byte can overflow within a block. For a single block of length `n`, adding `127 - floor(n / 2)` to each count sets its high bit exactly when the count exceeds half the votes. Ties remain zero.

Before a block overflows, the algorithm adds `2 × ones - n` per bit to 64 Float64 counters and clears the byte counts. If a non-unit weight appears, it transfers the exact integer prefix first and processes every remaining feature in order. This preserves fractional rounding and cancellation. Legacy hashing always uses ordered votes. The upper bound on counter storage is 576 bytes per call, independent of input length, excluding array headers. Binary output uses a fixed table of 256 byte strings. XOR and a parallel population count compute distance.

Scratch space is call-local, including across nested getters and tokenizers. No mutable caches or hidden configuration are involved. Batch operations check options once and retain output plus one tokenized document at a time. See [measurements](benchmarks.md) and [accuracy](accuracy.md).
