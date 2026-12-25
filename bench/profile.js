import { simhash, simhash64Packed } from '../index.js'
import { fixture, datasets } from './data.js'

let checksum = 0
for (const name of datasets) {
  const { tokens } = fixture(name, 1000)
  for (let i = 0; i < 500; ++i) {
    checksum += simhash(tokens).charCodeAt(i % 8) + simhash64Packed(tokens)[0]
  }
}
console.log(checksum)
