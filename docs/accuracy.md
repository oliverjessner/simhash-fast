# Choosing a Hamming distance

Run `npm run --silent accuracy` for JSON with every pair, score and bit frequency.
Run `npm run accuracy -- --write` to refresh the tables here. Both commands use
`simhash64-v1` with the default `hashText` tokenizer. Use a maximum distance
of *d* bits or, equivalently, a minimum similarity of `1 - d / 64`. Both
boundaries are inclusive.

## What counts as a duplicate?

The [fixtures](../evaluation/stories.json) contain 20 fictional English news
briefs written for this repository and released under its [MIT license](../LICENSE).
Each brief consists of a headline and two paragraphs. The [evaluation](../evaluation/run.js)
pairs each brief with seven variants. Labels express shared editorial origin.

- **Exact** repeats the entire brief.
- **Minor** replaces one short phrase.
- **Headline** replaces only the title.
- **Reordered** swaps the two paragraphs.
- **Syndicated** simulates republication with a new title and lead, preserving
  the final paragraph verbatim.
- **Same topic** describes a different event, sometimes using the same template.
- **Unrelated** uses the next brief in file order, wrapping at the end.

The first five labels are positives (100 pairs). The last two are negatives
(40 pairs). The labels were fixed before scoring. The pairs share originals,
so they are correlated. No separate validation split was used. Precision will
depend on how often your candidate pairs are actually duplicates.

## Measured results

TP and FP count accepted duplicates and accepted negatives. TN and FN count
rejected negatives and missed duplicates. Precision is TP / (TP + FP), recall
is TP / (TP + FN), and F1 is their harmonic mean.

<!-- accuracy:start -->
| Max bits | TP | FP | TN | FN | Precision | Recall | F1 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 43 | 0 | 40 | 57 | 1.000 | 0.430 | 0.601 |
| 1 | 47 | 0 | 40 | 53 | 1.000 | 0.470 | 0.639 |
| 2 | 52 | 0 | 40 | 48 | 1.000 | 0.520 | 0.684 |
| 3 | 55 | 0 | 40 | 45 | 1.000 | 0.550 | 0.710 |
| 4 | 56 | 0 | 40 | 44 | 1.000 | 0.560 | 0.718 |
| 6 | 67 | 0 | 40 | 33 | 1.000 | 0.670 | 0.802 |
| 8 | 76 | 1 | 39 | 24 | 0.987 | 0.760 | 0.859 |
| 10 | 86 | 3 | 37 | 14 | 0.966 | 0.860 | 0.910 |
| 12 | 93 | 4 | 36 | 7 | 0.959 | 0.930 | 0.944 |
| 16 | 99 | 11 | 29 | 1 | 0.900 | 0.990 | 0.943 |
| 20 | 100 | 22 | 18 | 0 | 0.820 | 1.000 | 0.901 |
| 24 | 100 | 29 | 11 | 0 | 0.775 | 1.000 | 0.873 |
| 32 | 100 | 40 | 0 | 0 | 0.714 | 1.000 | 0.833 |

### Pairs accepted out of 20 per category

| Max bits | Exact | Minor | Headline | Reordered | Syndicated | Same topic (FP) | Unrelated (FP) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 20 | 2 | 1 | 20 | 0 | 0 | 0 |
| 1 | 20 | 6 | 1 | 20 | 0 | 0 | 0 |
| 2 | 20 | 11 | 1 | 20 | 0 | 0 | 0 |
| 3 | 20 | 14 | 1 | 20 | 0 | 0 | 0 |
| 4 | 20 | 15 | 1 | 20 | 0 | 0 | 0 |
| 6 | 20 | 20 | 6 | 20 | 1 | 0 | 0 |
| 8 | 20 | 20 | 12 | 20 | 4 | 1 | 0 |
| 10 | 20 | 20 | 16 | 20 | 10 | 3 | 0 |
| 12 | 20 | 20 | 20 | 20 | 13 | 4 | 0 |
| 16 | 20 | 20 | 20 | 20 | 19 | 9 | 2 |
| 20 | 20 | 20 | 20 | 20 | 20 | 13 | 9 |
| 24 | 20 | 20 | 20 | 20 | 20 | 16 | 13 |
| 32 | 20 | 20 | 20 | 20 | 20 | 20 | 20 |

### Fraction of fingerprints with each bit set

| Corpus | Unique texts | Unique token bags | Colliding pairs | Min | Mean | Max |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| News | 120 | 100 | 3 | 2.00% | 49.36% | 96.00% |
| 1 token | 10000 | 10000 | 0 | 48.51% | 49.87% | 50.81% |
| 23 tokens | 10000 | 10000 | 0 | 49.10% | 50.04% | 50.94% |
| 24 tokens | 10000 | 10000 | 0 | 40.38% | 41.83% | 43.00% |
<!-- accuracy:end -->

Each distinct sorted token multiset contributes one fingerprint. This removes
exact copies and paragraph permutations while retaining repeated words within
a document. A collision counts an unordered pair of different token multisets
with equal fingerprints. Near duplicates can legitimately produce such pairs.
At distance zero the FP column isolates collisions among labeled negatives.
All three news collisions occurred within stories. Two minor edits (`rail`
and `museum`) and a headline change (`marathon`) preserved the fingerprint.

The synthetic sets additionally check accidental collisions without shared text.
They use one continuous xorshift32 stream (seed `0x5eed1234`, shifts 13, 17, 5),
rendering consecutive unsigned states as base-36 words. Each set contains
10,000 documents of the indicated length, sampled in table order. Min and max
are the lowest and highest of the 64 per-bit frequencies. The JSON arrays
follow binary string order, most significant bit first.

Equal votes produce a zero. For 24 independent fair votes, a tie has probability
`C(24, 12) / 2^24`, so the expected fraction of ones is about 41.94%. Odd
counts of independent fair votes would give 50%. Shared vocabulary and repeated
terms make real news briefs less independent. These measurements do not prove
uniformity or predict collision rates on larger corpora.

## Operational guidance

Use these starting points for candidate review. Confirm important matches
with the underlying text before discarding anything.

| Use case | Maximum distance to try | Follow-up |
| :--- | ---: | :--- |
| Exact duplicates | 0 | Compare bytes for exact identity. Minor edits can have the same fingerprint. |
| Moved paragraphs | 0 | Compare paragraph sequences separately if order matters. |
| Copy edits in an RSS feed | 6 | Check dates and named entities. |
| Headlines changed by an editor | 12 | Compare bodies alone when separate fields are available. |
| Syndicated news | 16 | Review the reused passages and original source. Expect false positives. |
| Distinct events on one topic | 6 | Require an event identifier or compare dates and locations. |
| Filtering unrelated documents | 12 | Use the cutoff only to form a shortlist for a second comparison. |

At six bits all 20 copy edits matched, with no false positives in the 40
negative examples. The closest negative pair was seven bits apart. These
two ferry bulletins describe cancellations on different days due to wind
and fog. At 12 bits all changed headlines matched, along with four distinct
events. Increasing the cutoff from 12 to 16 found six more syndicated copies
at the cost of seven additional false positives, two on unrelated topics.

SimHash measures overlap in the features you provide. A change to a date,
name or negation can reverse the meaning while moving very few bits. A full
paraphrase or translation can retain the meaning while losing nearly all
word overlap. Use semantic embeddings for meaning-based retrieval and verify
sensitive details against the source before merging records.

Re-evaluate on labeled data from your application, including hard negatives
from the same source. Keep all versions of a story together when splitting
training and validation data. Check each language, document length, template
and tokenization policy separately. These English examples provide no estimate
of accuracy on other languages.
