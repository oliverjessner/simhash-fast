// Slow, test-only oracle. Buffer supplies little-endian bytes and BigInt keeps
// every carry until a word is rotated or read. No production helpers are used.
import { Buffer } from 'node:buffer'

const word = n => BigInt.asUintN(32, n)
const rotate = (n, k) => word((word(n) << k) | (word(n) >> (32n - k)))

function tokenBits(text) {
  const bytes = Buffer.from(text, 'utf16le')
  let a = 0xdeadbeefn + BigInt(bytes.length)
  let b = a
  let c = a
  // lookup3 retains the last 1..12 bytes (even a full block) for finalization.
  for (let i = 0; i < bytes.length; i += 12) {
    const block = Buffer.alloc(12)
    bytes.copy(block, 0, i, i + 12)
    a += BigInt(block.readUInt32LE(0))
    b += BigInt(block.readUInt32LE(4))
    c += BigInt(block.readUInt32LE(8))
    if (i + 12 >= bytes.length) {
      c = (c ^ b) - rotate(b, 14n)
      a = (a ^ c) - rotate(c, 11n)
      b = (b ^ a) - rotate(a, 25n)
      c = (c ^ b) - rotate(b, 16n)
      a = (a ^ c) - rotate(c, 4n)
      b = (b ^ a) - rotate(a, 14n)
      c = (c ^ b) - rotate(b, 24n)
    } else {
      for (const shift of [4n, 6n, 8n, 16n, 19n, 4n]) {
        // Cycle the three registers after each subtraction and rotation.
        const mixed = (a - c) ^ rotate(c, shift)
        a = b
        b = c + b
        c = mixed
      }
    }
  }
  return ((word(b) << 32n) | word(c)).toString(2).padStart(64, '0')
}

export function reference64(tokens) {
  const votes = Array(64).fill(0)
  for (const token of tokens) {
    const { text, weight } = typeof token === 'string' ? { text: token, weight: 1 } : token
    const bits = tokenBits(text)
    for (let i = 0; i < votes.length; i++) votes[i] += bits[i] === '1' ? weight : -weight
  }
  return votes.map(vote => Number(vote > 0)).join('')
}
