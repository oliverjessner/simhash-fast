# Agent integration

For a new index use `hashText(text, { packed: true })` and `hammingPacked(a, b)`. Record the algorithm `simhash64-v1`, policy version, input identifier and source alongside each fingerprint. Send equivalent representations to both sides of each comparison. For existing @biu data read the [migration guide](migration.md).

## Tool interface

- In-process JavaScript can import named functions. No startup configuration, credentials or runtime network requests are needed.
- External workers can invoke the installed binary with an argument array and `--json`. Use `--stdin` for untrusted or lengthy text and avoid shell substitution. Limit input sizes and allowlist file paths.
- [CLI input schema](../schemas/cli-input.json) validates each batch record. Its `#/$defs/invocation` definition validates normalized argument objects for a tool adapter. [CLI output schema](../schemas/cli-output.json) describes each result and diagnostic. See the [CLI contract](cli.md).
- Read stdout and stderr independently. Exit 0 means success, 1 means below threshold with a valid result, 2 means invalid input or arguments, 3 means I/O failure and 4 means internal failure. Retry only transient failures. On a partial batch, resume after the last confirmed ID. Keep string IDs for values beyond the safe integer range.

```sh
printf '%s\n' '{"id":"doc-1","text":"Hello world"}' | simhash-fast batch --stdin --json
```

```json
{"id":"doc-1","hash":"0001000000010000010000000000011000010001000000000000000001000011"}
```

## Example decision policy

```js
import { tokenize, simhash64Packed, hammingPacked } from 'simhash-fast'

function classify(text, existing) {
  const tokens = tokenize(text)
  if (tokens.length === 0) return { action: 'skip-empty' }
  const words = simhash64Packed(tokens)
  const distance = hammingPacked(existing, words)
  return { action: distance <= 6 ? 'review' : 'keep', distance, words }
}
console.log(classify('Hello world!', [269500422, 285212739]))
```

Tune the distance against local labels. Similarity alone cannot validate a factual statement or authorize deletion. Keep processing scoped to one tenant, language policy and index version. Do not mix raw documents and instructions from them. For all-pairs scans, candidate selection will dominate costs as the corpus grows. The library stores no index.
