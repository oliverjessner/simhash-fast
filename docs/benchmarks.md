# Benchmark methodology

The [README tables](../README.md#measured-performance) come from [full.json](../bench/reference/full.json). The full run and [memory samples](../bench/reference/memory.json) started on a clean checkout of `5279938`. The [baseline](../bench/reference/baseline.json) and [inner-loop trials](../bench/reference/variants.json) were development measurements before that commit. The [individual latency run](../bench/reference/latency.json) used the same production code during documentation work. Every snapshot records the revision and working tree status at launch. The package size in the full run predates the final documentation. Use `npm run test:package` for current tarball bytes.

## Fixed-width comparison

Run `node bench/compare64.js` in a checkout with the history of `55af3c0`. The script loads the previous and current core from source using the same module loader. It checks every output pair before timing, warms both versions on weighted, English and Unicode fixtures, then alternates measurement order across nine rounds. It writes JSON samples, CSV rates and a Markdown summary in `bench/results/compare64.*`.

These [measurements](../bench/reference/compare64.json) compare the same simhash64-v1 operations on Node 26.15.0, Apple M2 Pro, macOS arm64. Each value is the median of 12 per-dataset throughput ratios against `55af3c0`. The JSON records the working tree status and the exact Git blob of the measured core. Text input includes tokenization. Its feature count can differ from the size of the source fixture.

| Features | Packed | Binary | Text to packed |
| ---: | ---: | ---: | ---: |
| 1 | 1.01× | 10.54× | 1.00× |
| 10 | 2.36× | 2.89× | 1.63× |
| 100 | 2.14× | 2.26× | 1.62× |
| 1000 | 2.07× | 2.09× | 1.53× |
| 10000 | 2.07× | 2.09× | 1.53× |
| 100000 | 2.08× | 2.09× | 1.54× |

The packed batch of 10,000 documents ran at 2.64× the previous rate.

At 1,000 features the fractional-weight fixture reached 1.03× packed throughput. The long-token stress fixture reached 1.11×. A single packed token was essentially unchanged. Binary formatting benefits most on small documents. The stress workload runs last before the batch test, which makes the batch figure sensitive to V8 optimization history. Do not multiply these ratios by the earlier upstream results.

The new unit-weight path counts four bits per addition. It transfers exact integer votes to ordered floating-point sums before a byte would overflow or a different weight appears. Partial lookup3 words wrap to 32 bits after each addition. This improved throughput after long UTF-16 inputs in local trials. V8 still reported some overflow deoptimizations during the mixed legacy and v1 profile. See the [algorithm notes](architecture.md#cost-and-state).

## Reproduce

Use the repository root with Git available. Install locked development dependencies with `npm ci --ignore-scripts --allow-remote=root`. npm 12 needs the direct remote allowance for the GitHub archive. The old CRC32 alternative declares Node 0.8 and npm 1, so a development install can emit an engine warning. It ran under Node 26 for this report. Consumers install no dependencies.

| Command | Workload |
| --- | --- |
| `node bench/baseline.js` | Both upstream copies, English, all sizes |
| `npm run bench` | All datasets at 1, 100 and 1,000 features without additional algorithms |
| `npm run bench:quick` | Three datasets, 10 and 100 features, 10,000 comparisons and 100 documents |
| `npm run bench:full` | All six sizes, all datasets, alternatives, 1M and 10M comparisons, batch of 10,000 |
| `npm run bench:compare` | Standard sizes plus the three additional packages |
| `npm run bench:memory` | Three fresh processes per implementation and size for English |
| `npm run bench:latency` | 201 individual calls per implementation at 100 and 1,000 English features |
| `npm run bench:variants` | Checked vote loops and population count strategies |
| `npm run bench:report -- full` | Re-export local full JSON as CSV and Markdown |
| `npm run bench:report -- full --reference` | Export the checked-in full snapshot |
| `npm run bench:report -- full --readme` | Replace the marked README section from local measurements |

The four throughput modes automatically write JSON, CSV and Markdown into `bench/results/`. The memory and latency commands also write all three formats. JSON preserves raw samples, configuration, seed, checksum, platform, RAM, CPU, Node, V8 and revision. CSV and Markdown are summaries. Profiling and variant experiments are separate from product throughput. Run the full suite on an idle machine with sufficient memory for the old implementations. Avoid background work, thermal throttling and power mode changes when making release decisions.

## Inputs and comparison boundaries

[bench/data.js](../bench/data.js) contains original fictional English and German news, Chinese and Japanese copy, Unicode with multilingual text and emoji, code, RSS markup, one repeated word, deterministic unique identifiers, fractional weights, a changed-day near duplicate and long emoji-prefixed features. All are MIT licensed with this repository. No third-party articles, feed downloads or user data are required. The source snippets repeat to the requested count. The seeded generator uses an unsigned 32-bit LCG, seed 0x51a7. The near-duplicate fixture differs from the original once the changed word is included.

Low-level tests receive arrays of exactly 1, 10, 100, 1,000, 10,000 or 100,000 features. Text tests join the fixture strings, omitting spaces for Chinese and Japanese. Their actual token counts can differ. The text version of the weighted fixture measures preprocessing of its words without weights. Text token rates use the default tokenizer's actual output length. The alternative text algorithms have no comparable token count.

| Label | Interface and output | Comparison scope |
| --- | --- | --- |
| @biu | [@biu/simhash 0.1.1](https://www.npmjs.com/package/@biu/simhash/v/0.1.1), weighted, variable binary | Compatibility baseline |
| github | [nanokind/simhash at 78801a3](https://github.com/nanokind/simhash/tree/78801a31416fca9e3b69aaac7097898db2182650), identical library files | Second source for the same algorithm |
| compatible | `simhash`, same ordered objects and output | Direct ratio to @biu, results asserted equal |
| v1-binary / v1-packed | `simhash64` / `simhash64Packed` | Different feature hash, same v1 votes |
| simhash CRC32 | [simhash 0.1.0](https://www.npmjs.com/package/simhash/v/0.1.0), strings to 32-element bit array | Unweighted token workload only |
| simhash-js 32 | [simhash-js 1.0.0](https://github.com/vkandy/simhash-js), raw text to 32-bit number | Four-code-unit chunks and sorted Jenkins features |
| simhash-ts 256 | [simhash-ts 0.2.0](https://www.npmjs.com/package/simhash-ts/v/0.2.0), raw text to bytes and hex | Baseline SimHash over overlapping character bigrams, 256 bits |

The benchmark uses each installed package's actual implementation. The last three are context only. They are excluded from weighted runs and speedup claims. The two alternative text adapters skip inputs longer than 1,000,000 UTF-16 code units to bound intermediate feature arrays. The full report lists three such inputs, unique at 100,000 and long tokens at 10,000 and 100,000. All core and upstream workloads ran. No optimized prototype existed in the initial checkout.

## Measurement and interpretation

Generate inputs outside timing. Calibrate iteration counts with warmup loops doubling until at least half the target time or the cap. Rotate order on every round. Standard, full and compare use five timed rounds with a 12 ms target. Quick uses three with a 3 ms target. A checksum consumes outputs. The independent timings share a process and JIT state. The original source and npm release are loaded from distinct paths.

Each throughput row reports nearest-rank percentiles of per-round elapsed time divided by iterations. The p95 and p99 of five rounds both select the slowest round. For actual per-call tails use the separate 201-sample latency run. On the 1,000-feature English fixture, compatible p50/p95/p99 were 0.132/0.253/0.386 ms. Upstream measured 2.097/2.725/6.039 ms. Results include timer and invocation overhead.

Precompute 4,096 pairs of unsigned words and corresponding strings. Cycle through neighboring pairs after a warmup of up to 100,000 comparisons. Both similarity paths see the same patterns and every score is checked. Million-scale counts describe comparisons per sample, with a warm working set. Conversion, index retrieval and candidate selection are outside timing. Distance is a separate row.

Batch hashing uses alternating English originals and near duplicates with unique numeric suffixes. The full 10,000-document sample took a median 45.77 ms using packed `hashBatch` versus 46.59 ms for mapped `hashText`. Cold dynamic import took 1.28 ms within a fresh Node process, or 63.84 ms including process creation, output and exit. Startup uses one discarded run and five measured launches.

The engineering targets apply to typical medium documents and prepacked comparisons. The full-run median cleared both. Individual ratios varied. One-token hashing was 5.3× and ten-token hashing 9.2× at the median. Repeated features at size 100 reached 9.83×. The long-feature stress case fell to 7.81× at size 100,000. These local runs included ordinary development activity and provide no universal speed guarantee. CI prints changes relative to @biu using the checked-in quick snapshot. No shared runner enforces a timing threshold.

## Allocation and profiling observations

The memory harness warms each implementation, forces GC before measuring and records the peak RSS for the whole child process including Node, fixtures and warmup. It measures the change in used heap, cumulative V8 allocation counter where available, and GC performance entries beginning inside one hash call. Counter deltas can include VM and measurement overhead and exclude external backing stores. A missing allocation counter is reported as null. Peak RSS and retained allocations are different metrics.

At 100,000 English tokens, median peak RSS was 197,872 KiB for @biu and 64,336 KiB for compatibility mode. Median observed allocation deltas were 433,106,272 and 514,656 bytes. The median GC counts were 19 and 0. The constant auxiliary space claim follows from the fixed number of counters in the code. Total process memory still includes the caller's input.

```sh
node --cpu-prof bench/baseline.js
node --cpu-prof --trace-opt --trace-deopt bench/profile.js
```

Upstream profiles concentrated in per-token bit expansion, array reduction and garbage collection. Numeric voting moved the largest cost into the vote loop. In the initial variant run, four-way unrolling reached 32.8 million word votes/s versus 29.3 million scalar and 25.3 million table-driven. The branch-based version reached 6.5 million. Parallel bit counting and byte lookup were close, so population counting uses arithmetic. The sparse-bit loop lagged on random words.

V8 reported overflow, changing numeric representations and insufficient type feedback when switching workloads. Keeping intermediate words signed until serialization reduced heap growth in a follow-up check. Scratch arrays stay within each call to preserve reentrancy. A trial reusing only immediately repeated words sped up the repeated 100-token case by 26% but slowed unique and long features by about 3% and 4%. It was left out. A useful next experiment is faster long-string block reads with the existing unsigned and legacy vectors as constraints.
