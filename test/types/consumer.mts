import {
  simhash, similarity, simhash64, simhash64Packed, hashText, hashBatch, tokenize,
  similarityPacked, hammingPacked, isSimilar, type Packed, type Token, type TextOptions
} from 'simhash-fast'
const tokens: readonly Token[] = ['cat', { text: 'dog', weight: 1.5 }]
const legacy: number = similarity(simhash(tokens), simhash())
const words: string[] = tokenize('fox')
const packed: Packed = hashText('fox', { packed: true })
const raw: string = hashText('fox', { normalize: false })
const batch: Packed[] = hashBatch(['cat'], { packed: true, tokenizer: () => tokens })
const strings: string[] = hashBatch(['dog'])
const same: boolean = isSimilar(raw, simhash64(words), 1)
const score: number = similarityPacked(packed, [0, 0] as const)
const distance: number = hammingPacked(simhash64Packed(tokens), packed)
declare const options: TextOptions
const dynamic: string | Packed = hashText('x', options)
// @ts-expect-error Cannot compare different representations.
isSimilar(packed, raw)
// @ts-expect-error Require both words.
hammingPacked([1], packed)
// @ts-expect-error Weighted objects require a numeric vote.
simhash64([{ text: 'hi' }])
// @ts-expect-error Prevent accidental binary consumption.
const binary: string = hashText('fox', { packed: true })
