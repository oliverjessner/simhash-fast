export function randomSource(seed) {
  let state = seed
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return state >>> 0
  }
}

const examples = [
  '', 'a', 'hello', '𝟘', 'ö', 'o\u0308', '東京', '👩‍💻', 'العربية', 'हिन्दी', '\0', '\udfff', '\ud800',
]
const weights = [0, -0, 1, 2, -1, 0.1, 0.2, -0.3, 0.5, 1e15, Number.MIN_VALUE, -Number.EPSILON]

function randomText(next) {
  if (next() % 3 === 0) return examples[next() % examples.length]
  // Hit exact 6- and 12-code-unit block boundaries as well as either side.
  const length = next() % 39
  const mask = next() & 1 ? 0x7f : 0xffff
  let text = ''
  for (let i = 0; i < length; i++) text += String.fromCharCode(next() & mask)
  return text
}

export function randomTokens(next, length) {
  return Array.from({ length }, () => ({
    text: randomText(next),
    weight: next() % 4 === 0 ? (next() % 2001 - 1000) / 37 : weights[next() % weights.length],
  }))
}
