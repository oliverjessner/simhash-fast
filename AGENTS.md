# Working on simhash-fast

## Structure and contracts

- `index.js` is the single browser-safe synchronous ESM source. Node loads it by import and require. `index.d.ts` models the exports. Keep every exported function documented in JSDoc with types, errors, format, cost and example.
- `bin/simhash-fast.js` is the only Node runtime entry. `schemas/` defines the JSON and JSONL contract. Keep stdout machine-readable, preserve backpressure and put diagnostics on stderr.
- `test/` contains node:test suites, the independent BigInt oracle, seeded differential cases and TypeScript consumers. `scripts/` checks real Chromium, packaged installs, agent docs and performance changes.
- `evaluation/` contains original MIT-licensed labeled stories and metrics. `bench/` contains deterministic fixtures, adapters, profiling and report writers. Local results go to ignored `bench/results/`. Reviewed measurements live in `bench/reference/`.
- `docs/` describes usage, architecture, tradeoffs, benchmarks and migration. `llms.txt` indexes the public docs and `llms-full.txt` is generated from them.

## Development

Use Node 22.13+ and a current npm. There is no build. The GitHub archive is a pinned direct development dependency.

```sh
npm ci --ignore-scripts --allow-remote=root
npm test
npm run coverage
npm run test:types
npx playwright install chromium
npm run test:browser
npm run test:package
npm run accuracy -- --write
node scripts/llms.js
npm run bench:quick
```

Run `node --test test/core.test.js` for the fixed-width oracle and `node --test test/compatibility.test.js` for 100,000 documents against npm and GitHub. Test changes to packaging from a clean consumer project with `npm run test:package`. It creates a temporary install and excludes development files. The CI matrix covers the [supported Node LTS lines and latest stable](https://nodejs.org/en/about/previous-releases) on Linux, macOS and Windows.

## Performance

Use `npm run bench:variants` for isolated alternatives, `npm run bench:compare` for external algorithms, `npm run bench:full` and `npm run bench:memory` for release evidence. Use `npm run bench:report -- full --readme` only after inspecting a full run. See [methodology](docs/benchmarks.md) for profiling and exports.

Keep warmups, multiple rotated samples, seeded inputs, output checksums and hardware metadata. Measure hashing, tokenization and comparison separately. Compare the same inputs and algorithms directly. Preserve raw results, including misses. Aim for ≥10× compatible throughput on medium inputs and ≥20× prepacked comparisons over @biu on controlled hardware. Report shared-runner differences without timing gates.

## Compatibility and forbidden regressions

- Preserve signed rotations, overlapping code units, missing nibbles, first-token width, zero suffixes and asymmetric similarity in legacy mode. Keep finite fractional votes in order.
- Never alter existing fingerprints silently. Keep the `simhash64-v1` encoding and [vectors](docs/architecture.md) fixed. Introduce a new identifier and migration path for incompatible changes.
- Keep low-level auxiliary memory constant, avoid per-token allocations in the vote loop and keep buffers local to each call. Do not introduce global caches, Node imports in core, telemetry, runtime network calls, runtime dependencies, WASM, native addons or transpilation.
- Keep tests, fixtures, benchmarks and development tools outside the npm package. Do not publish without explicit authorization.

Write code, documentation and commits in English. Follow [CONTRIBUTING.md](CONTRIBUTING.md), include reproduction tests for fixes and update user-facing documentation alongside the implementation.
