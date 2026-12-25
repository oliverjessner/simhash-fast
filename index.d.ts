/** A raw feature or a feature with an explicit finite vote. */
export type Token = string | { readonly text: string; readonly weight: number }
/** Unsigned 32-bit words in most significant first order. */
export type Packed = [high: number, low: number]
export interface TextOptions {
  /** Applied before lowercasing. Defaults to NFC. */
  normalize?: 'NFC' | 'NFD' | 'NFKC' | 'NFKD' | false
  /** Locale-independent lowercasing, on by default. */
  lowercase?: boolean
  /** Receives the normalized, optionally lowercased string. */
  tokenizer?: (text: string) => readonly Token[]
  /** Return fresh word pairs instead of binary strings. */
  packed?: boolean
}

/** @biu/simhash 0.1.1 variable-width binary format. */
export function simhash(tokens?: readonly Token[]): string
/** Legacy left-width fraction, NaN for an empty left input. */
export function similarity(a: string, b: string): number
/** simhash64-v1, exactly 64 binary digits. */
export function simhash64(tokens?: readonly Token[]): string
/** simhash64-v1, two unsigned 32-bit words. */
export function simhash64Packed(tokens?: readonly Token[]): Packed
/** Inclusive distance range 0 through 64. */
export function hammingPacked(a: Readonly<Packed>, b: Readonly<Packed>): number
/** One minus normalized Hamming distance. */
export function similarityPacked(a: Readonly<Packed>, b: Readonly<Packed>): number
/** Inclusive minimum similarity in [0,1], default 0.9. */
export function isSimilar(a: string, b: string, threshold?: number): boolean
export function isSimilar(a: Readonly<Packed>, b: Readonly<Packed>, threshold?: number): boolean

/** Tokenize a document without hashing it. */
export function tokenize(text: string, options?: TextOptions & { tokenizer?: undefined }): string[]
export function tokenize(text: string, options: TextOptions): readonly Token[]
/** Apply the text policy and hash with simhash64-v1. */
export function hashText(text: string, options?: TextOptions & { packed?: false }): string
export function hashText(text: string, options: TextOptions & { packed: true }): Packed
export function hashText(text: string, options: TextOptions): string | Packed
/** Apply the same text policy to each document in order. */
export function hashBatch(documents: readonly string[], options?: TextOptions & { packed?: false }): string[]
export function hashBatch(documents: readonly string[], options: TextOptions & { packed: true }): Packed[]
export function hashBatch(documents: readonly string[], options: TextOptions): string[] | Packed[]
