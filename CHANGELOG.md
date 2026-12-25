# Changelog

## 1.0.0 (2026-12-25)

- Add compatibility with documented weighted inputs and similarity from `@biu/simhash@0.1.1`.
- Introduce `simhash64-v1`, packed operations, text preprocessing and ordered batches.
- Accelerate unit-weight v1 voting with byte counters and format fingerprints in eight-bit chunks. Preserve the existing bit layout, ordered weighted votes and legacy widths.
- Ship a native Node CLI with JSONL streaming, schemas, TypeScript types and agent references.
- Add benchmark, accuracy, packaging and cross-runtime checks.

The two fingerprint formats have separate storage requirements. See the [migration guide](docs/migration.md).
