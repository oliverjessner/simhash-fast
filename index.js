// Lookup3 by Bob Jenkins. The legacy branch reproduces @biu/simhash 0.1.1,
// including its arithmetic right shifts and overlapping UTF-16 code units.
function rotate(x, k, legacy) {
  return (x << k) | (legacy ? x >> (32 - k) : x >>> (32 - k))
}

function word(s, i, legacy) {
  if (!legacy) return s.charCodeAt(i) | (s.charCodeAt(i + 1) << 16)
  return (s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) +
    (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24)) | 0
}

function lookup(s, out, legacy) {
  const step = legacy ? 4 : 2
  let a = (0xdeadbeef + s.length * (legacy ? 1 : 2)) | 0
  let b = a
  let c = a
  let i = 0
  for (; i + 3 * step < s.length; i += 3 * step) {
    a = (a + word(s, i, legacy)) | 0
    b = (b + word(s, i + step, legacy)) | 0
    c = (c + word(s, i + 2 * step, legacy)) | 0

    a = (a - c) ^ rotate(c, 4, legacy)
    c = (c + b) | 0
    b = (b - a) ^ rotate(a, 6, legacy)
    a = (a + c) | 0
    c = (c - b) ^ rotate(b, 8, legacy)
    b = (b + a) | 0
    a = (a - c) ^ rotate(c, 16, legacy)
    c = (c + b) | 0
    b = (b - a) ^ rotate(a, 19, legacy)
    a = (a + c) | 0
    c = (c - b) ^ rotate(b, 4, legacy)
    b = (b + a) | 0
  }
  if (s.length) {
    // Keep partial words in 32-bit arithmetic even when a shifted code unit
    // overflows a signed integer. Final mixing only uses the low 32 bits.
    const shift = legacy ? 8 : 16
    for (let j = 0; j < step && i < s.length; j++) a = (a + (s.charCodeAt(i++) << (j * shift))) | 0
    for (let j = 0; j < step && i < s.length; j++) b = (b + (s.charCodeAt(i++) << (j * shift))) | 0
    for (let j = 0; i < s.length; j++) c = (c + (s.charCodeAt(i++) << (j * shift))) | 0

    c = ((c ^ b) - rotate(b, 14, legacy)) | 0
    a = ((a ^ c) - rotate(c, 11, legacy)) | 0
    b = ((b ^ a) - rotate(a, 25, legacy)) | 0
    c = ((c ^ b) - rotate(b, 16, legacy)) | 0
    a = ((a ^ c) - rotate(c, 4, legacy)) | 0
    b = ((b ^ a) - rotate(a, 14, legacy)) | 0
    c = ((c ^ b) - rotate(b, 24, legacy)) | 0
  }
  // Keep signed words in the hot loop. Convert only the final result.
  out[0] = b
  out[1] = c
}

// Align the concatenation of the two unpadded hexadecimal words to the left.
// Even zero contributes one nibble. A shift by 32 would wrap to zero in JS.
function alignLegacy(pair) {
  const hi = pair[0]
  const lo = pair[1]
  const skipHi = Math.clz32(hi | 1) & ~3
  const skipLo = Math.clz32(lo | 1) & ~3
  const lowBits = lo << skipLo
  pair[0] = (hi << skipHi) | (skipHi ? lowBits >>> (32 - skipHi) : 0)
  pair[1] = lowBits << skipHi
  return 64 - skipHi - skipLo
}

function vote(a, offset, x, w) {
  for (let j = offset; j < offset + 32; j += 4) {
    a[j] += ((x >>> 31) * 2 - 1) * w
    a[j + 1] += (((x >>> 30) & 1) * 2 - 1) * w
    a[j + 2] += (((x >>> 29) & 1) * 2 - 1) * w
    a[j + 3] += (((x >>> 28) & 1) * 2 - 1) * w
    x <<= 4
  }
}

function checkToken(text, weight) {
  if (typeof text !== 'string' || typeof weight !== 'number') {
    throw new TypeError('Expected a string or { text: string, weight: number }')
  }
  if (!Number.isFinite(weight)) throw new RangeError('Weight must be finite')
}

// Each byte counts one bit from the corresponding byte of the input.
// Flush after 255 votes, before a carry can cross byte boundaries.
function addOnes(counts, high, low) {
  for (let j = 0; j < 8; j++) {
    counts[j] += (high >>> j) & 0x01010101
    counts[j + 8] += (low >>> j) & 0x01010101
  }
}

// A byte with more than half the votes crosses 128 after biasing.
// Even the largest possible count plus bias is at most 255.
function majority(counts, offset, n) {
  const bias = (127 - (n >>> 1)) * 0x01010101
  let word = 0
  for (let j = 0; j < 8; j++) {
    word |= ((counts[offset + j] + bias) & 0x80808080) >>> (7 - j)
  }
  return word >>> 0
}

function flushVotes(counts, n, sums) {
  // Counters run from low to high bits within each word. The weighted
  // accumulator stores the most significant bit first.
  for (let j = 0; j < 8; j++) {
    let high = counts[j]
    let low = counts[8 + j]
    for (let bit = 31 - j; bit >= 0; bit -= 8) {
      sums[bit] += (high & 255) * 2 - n
      sums[bit + 32] += (low & 255) * 2 - n
      high >>>= 8
      low >>>= 8
    }
  }
}

function fingerprint(tokens, legacy) {
  if (!Array.isArray(tokens)) throw new TypeError('Expected an array of tokens')
  const pair = [0, 0]
  const single = tokens.length === 1
  let sums = null
  let counts = null
  let pending = 0
  let unitVotes = !legacy
  let width = 64
  let valid = 64
  for (let i = 0; i < tokens.length; ++i) {
    const token = tokens[i]
    const plain = typeof token === 'string'
    const text = plain ? token : token?.text
    const weight = plain ? 1 : token?.weight
    checkToken(text, weight)
    lookup(text, pair, legacy)
    if (legacy) {
      // The first vector determines length. Adding a missing element made
      // upstream sums NaN forever, so all positions past the shortest are zero.
      valid = Math.min(valid, alignLegacy(pair))
      if (i === 0) width = valid
    }
    if (single) {
      if (weight < 0) {
        pair[0] = ~pair[0]
        pair[1] = ~pair[1]
      } else if (weight === 0) pair[0] = pair[1] = 0
    } else if (unitVotes && weight === 1) {
      counts ??= new Uint32Array(16)
      if (pending === 255) {
        sums ??= new Float64Array(64)
        flushVotes(counts, pending, sums)
        counts.fill(0)
        pending = 0
      }
      addOnes(counts, pair[0], pair[1])
      pending++
    } else {
      sums ??= new Float64Array(64)
      if (pending > 0) flushVotes(counts, pending, sums)
      // Regrouping later unit votes could change floating-point rounding.
      pending = 0
      unitVotes = false
      vote(sums, 0, pair[0], weight)
      vote(sums, 32, pair[1], weight)
    }
  }
  if (sums) {
    if (pending > 0) flushVotes(counts, pending, sums)
    let high = 0
    let low = 0
    for (let j = 0; j < 32; j++) {
      high = (high << 1) | (j < valid && sums[j] > 0)
      low = (low << 1) | (j + 32 < valid && sums[j + 32] > 0)
    }
    pair[0] = high >>> 0
    pair[1] = low >>> 0
  } else if (pending > 0) {
    pair[0] = majority(counts, 0, pending)
    pair[1] = majority(counts, 8, pending)
  } else {
    pair[0] >>>= 0
    pair[1] >>>= 0
  }
  return legacy ? binary(pair).slice(0, width) : pair
}

const binaryBytes = Array.from({ length: 256 }, (_, x) => x.toString(2).padStart(8, '0'))

function binaryWord(x) {
  return binaryBytes[x >>> 24] + binaryBytes[(x >>> 16) & 255] +
    binaryBytes[(x >>> 8) & 255] + binaryBytes[x & 255]
}

function binary(pair) {
  return binaryWord(pair[0]) + binaryWord(pair[1])
}

/** @typedef {string | {text: string, weight: number}} Token */
/** @typedef {[number, number]} Packed */
/** @typedef {{normalize?: false|'NFC'|'NFD'|'NFKC'|'NFKD', lowercase?: boolean, tokenizer?: (text: string) => Token[], packed?: boolean}} Options */

/**
 * Hash pre-tokenized input with @biu/simhash 0.1.1 semantics.
 * O(code units + tokens) time and O(1) auxiliary space.
 * @param {Token[]} [tokens=[]] Ordered weighted tokens or unit-weight strings.
 * @returns {string} Legacy binary fingerprint with first-token width.
 * @throws {TypeError} Invalid token or array. @throws {RangeError} Non-finite weight.
 * @example simhash([{ text: 'news', weight: 2 }])
 */
export function simhash(tokens = []) {
  return fingerprint(tokens, true)
}

/**
 * Compare strings using the legacy denominator. O(a.length) time, O(1) space.
 * @param {string} a Left fingerprint, controls the width.
 * @param {string} b Right fingerprint, may have a different width.
 * @returns {number} Matching fraction, NaN for an empty left string.
 * @throws {TypeError} Either argument is not a string.
 * @example similarity('01', '00') // 0.5
 */
export function similarity(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') throw new TypeError('Expected strings')
  let count = 0
  for (let i = 0; i < a.length; i++) count += a.charCodeAt(i) === b.charCodeAt(i)
  return count / a.length
}

/**
 * Compute a simhash64-v1 fingerprint. Incompatible with legacy records.
 * O(code units + tokens) time and O(1) auxiliary space.
 * @param {Token[]} [tokens=[]] Ordered tokens, with unit weight for strings.
 * @returns {string} Exactly 64 binary digits, most significant first.
 * @throws {TypeError} Invalid token or array. @throws {RangeError} Non-finite weight.
 * @example simhash64(['river', 'bridge'])
 */
export function simhash64(tokens = []) {
  return binary(fingerprint(tokens, false))
}

/**
 * Compute the two words of simhash64-v1, with no binary formatting.
 * O(code units + tokens) time and O(1) auxiliary space.
 * @param {Token[]} [tokens=[]] Ordered tokens, with unit weight for strings.
 * @returns {Packed} Fresh unsigned [high, low] pair.
 * @throws {TypeError} Invalid token or array. @throws {RangeError} Non-finite weight.
 * @example simhash64Packed(['river', 'bridge'])
 */
export function simhash64Packed(tokens = []) {
  return fingerprint(tokens, false)
}

function popcount(x) {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}

function checkPair(pair) {
  if (!Array.isArray(pair) || pair.length !== 2 ||
      pair[0] !== (pair[0] >>> 0) || pair[1] !== (pair[1] >>> 0)) {
    throw new TypeError('Expected a pair of unsigned 32-bit integers')
  }
}

/**
 * Count differing bits between packed simhash64-v1 values. O(1) time and space.
 * @param {Packed} a First [high, low] pair.
 * @param {Packed} b Second [high, low] pair.
 * @returns {number} Integer from 0 to 64.
 * @throws {TypeError} Invalid pair.
 * @example hammingPacked([0, 0], [1, 3]) // 3
 */
export function hammingPacked(a, b) {
  checkPair(a)
  checkPair(b)
  return popcount(a[0] ^ b[0]) + popcount(a[1] ^ b[1])
}

/**
 * Compare packed simhash64-v1 values. O(1) time and space.
 * @param {Packed} a First [high, low] pair.
 * @param {Packed} b Second [high, low] pair.
 * @returns {number} Matching fraction from 0 to 1.
 * @throws {TypeError} Invalid pair.
 * @example similarityPacked([0, 0], [0, 4294967295]) // 0.5
 */
export function similarityPacked(a, b) {
  return 1 - hammingPacked(a, b) / 64
}

/**
 * Check an inclusive simhash64-v1 similarity threshold. O(1) time and space.
 * @param {string|Packed} a Binary fingerprint or packed pair.
 * @param {string|Packed} b Same representation as a.
 * @param {number} [threshold=0.9] Minimum matching fraction.
 * @returns {boolean} Whether similarity is at least threshold.
 * @throws {TypeError} Invalid fingerprints or threshold type.
 * @throws {RangeError} Threshold outside [0,1] or NaN.
 * @example isSimilar([0, 0], [1, 0], 0.98) // true
 */
export function isSimilar(a, b, threshold = 0.9) {
  if (typeof threshold !== 'number') throw new TypeError('Expected a numeric threshold')
  if (!(threshold >= 0 && threshold <= 1)) throw new RangeError('Expected threshold in [0,1]')
  if (typeof a === 'string' && typeof b === 'string') {
    if (!/^[01]{64}$/.test(a) || !/^[01]{64}$/.test(b)) throw new TypeError('Expected 64 binary digits')
    return similarity(a, b) >= threshold
  }
  return similarityPacked(a, b) >= threshold
}

function checkOptions(options) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Expected an options object')
  }
  for (const key of Object.keys(options)) {
    const value = options[key]
    if (key === 'normalize') {
      if (value !== undefined && value !== false && !['NFC', 'NFD', 'NFKC', 'NFKD'].includes(value)) {
        throw new RangeError('Invalid normalization form')
      }
    } else if (key === 'lowercase' || key === 'packed') {
      if (value !== undefined && typeof value !== 'boolean') throw new TypeError(key + ' must be boolean')
    } else if (key !== 'tokenizer' || (value !== undefined && typeof value !== 'function')) {
      throw new TypeError('Invalid option: ' + key)
    }
  }
}

function split(text, { normalize = 'NFC', lowercase = true, tokenizer }) {
  if (typeof text !== 'string') throw new TypeError('Expected a text string')
  if (normalize) text = text.normalize(normalize)
  if (lowercase) text = text.toLowerCase()
  if (tokenizer) {
    const result = tokenizer(text)
    if (!Array.isArray(result)) throw new TypeError('Tokenizer must return an array')
    return result
  }
  // Match Han and kana one code point at a time, including in mixed scripts.
  return text.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{S}]|[[\p{L}\p{N}\p{M}]--[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]]+/gv) ?? []
}

/**
 * Prepare text with the default v1 policy or a caller-provided tokenizer.
 * O(text length) time and space plus custom callback cost.
 * @param {string} text Raw document.
 * @param {Options} [options] Normalization, lowercasing and segmentation options.
 * @returns {Token[]} Strings by default or the custom token array.
 * @throws {TypeError} Invalid text, options or callback result.
 * @throws {RangeError} Invalid normalization or weight. Callback errors propagate.
 * @example tokenize('Hello 世界!') // ['hello', '世', '界']
 */
export function tokenize(text, options = {}) {
  checkOptions(options)
  const tokens = split(text, options)
  if (options.tokenizer) {
    for (const token of tokens) {
      if (typeof token !== 'string') checkToken(token?.text, token?.weight)
    }
  }
  return tokens
}

/**
 * Tokenize and hash one document with simhash64-v1.
 * O(text length) time and space plus custom callback and token costs.
 * @param {string} text Raw document.
 * @param {Options} [options] Text policy and optional packed output.
 * @returns {string|Packed} 64 binary digits or [high, low].
 * @throws {TypeError} Invalid text, options or tokens.
 * @throws {RangeError} Invalid normalization or weight. Callback errors propagate.
 * @example hashText('Hello world', { packed: true })
 */
export function hashText(text, options = {}) {
  checkOptions(options)
  const tokens = split(text, options)
  return options.packed ? simhash64Packed(tokens) : simhash64(tokens)
}

/**
 * Apply one simhash64-v1 policy to documents in input order.
 * O(total length + document count) time, O(longest document + document count)
 * space including output, plus custom callback and token costs.
 * @param {string[]} documents Raw documents.
 * @param {Options} [options] Text policy and optional packed output.
 * @returns {string[]|Packed[]} Ordered fingerprints.
 * @throws {TypeError} Invalid array, text, options or tokens.
 * @throws {RangeError} Invalid normalization or weight. Callback errors propagate.
 * @example hashBatch(['one', 'two'])
 */
export function hashBatch(documents, options = {}) {
  if (!Array.isArray(documents)) throw new TypeError('Expected an array of documents')
  checkOptions(options)
  const result = new Array(documents.length)
  const hash = options.packed ? simhash64Packed : simhash64
  for (let i = 0; i < documents.length; i++) result[i] = hash(split(documents[i], options))
  return result
}
