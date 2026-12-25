# Command line

The CLI uses `hashText` with its default options and the fixed-width `simhash64-v1` algorithm. Each fingerprint is a string of 64 binary digits, most significant bit first. For weighted tokens, custom normalization or legacy hashes use the [JavaScript API](api.md).

Run the installed `simhash-fast` binary or substitute `node bin/simhash-fast.js` in a checkout.

```sh
simhash-fast --help
simhash-fast --version
simhash-fast hash "Hello world"
simhash-fast hash --file article.txt --json
printf '%s' 'Hello world' | simhash-fast hash --stdin
simhash-fast hash -- --text-starting-with-a-dash
simhash-fast compare "Hello world" "Hello world!" --quiet
simhash-fast compare --file-a a.txt --file-b b.txt --threshold 0.9375 --json
simhash-fast distance "$(simhash-fast hash one)" "$(simhash-fast hash two)"
simhash-fast batch --input documents.jsonl
```

| Command | Input | Plain text result | JSON fields |
| --- | --- | --- | --- |
| `hash` | One text argument, `--file PATH` or `--stdin` | Hash | `hash` |
| `compare` | Two text arguments or both `--file-a PATH --file-b PATH` | Similarity and distance | `similarity`, `distance` |
| `distance` | Two binary fingerprints | Hamming distance in bits | `similarity`, `distance` |
| `batch` | `--input PATH` or `--stdin` | One hash per line | `hash` and the input `id` if present |
| `--help`, `-h` | None | Usage | `help` |
| `--version`, `-v` | None | Package version | `version` |

Use UTF-8 files or pipes. A path of `-` reads stdin. Only one side of `compare` can use stdin. The CLI never prompts. `hash` and `compare` read each document in full. An empty document has an all-zero hash, so filter empty or tokenless records before making duplicate decisions.

## Output and threshold

Use `--format text`, `--format json` or `--format jsonl`. Both JSON formats and `--json` emit one JSON object per line, including for a single result. Batch defaults to JSONL and all other commands default to text. Plain text `--quiet` or `-q` returns the bare similarity for `compare` and bare distance for `distance`. It leaves JSON output and diagnostics intact.

`--threshold` accepts a decimal similarity between 0 and 1 inclusive for `compare` and `distance`. Both commands compute `similarity = 1 - distance / 64`. To allow at most four changed bits, pass `--threshold 0.9375`. The JSON result then includes the numeric `threshold` and boolean `similar`. Equality passes. A lower score still produces the full result on stdout and sets exit code 1.

```sh
simhash-fast compare identical identical --threshold 1 --json
```

```json
{"distance":0,"similarity":1,"threshold":1,"similar":true}
```

## Stream JSONL records

```sh
printf '%s\n' '{"id":"a","text":"Hello"}' '{"id":2,"text":"東京"}' | simhash-fast batch --stdin
```

Each nonblank line must be a JSON object with `text` (string) and optionally `id` (string or safe integer). Use strings for large or leading-zero IDs. Extra fields are rejected. LF and CRLF are accepted, including input without a final newline. The CLI reads records incrementally, preserves order and waits for stdout backpressure. Memory scales with the largest record and stream buffers. Plain text batch output drops IDs.

Processing stops on the first invalid record. Previously emitted records remain valid. Invalid JSON and record shape errors include the one-based physical line number, counting blank lines. Invalid UTF-8 fails during decoding and may discard the entire undecodable chunk.

## Automation contract

| Exit | Meaning | stderr code |
| --- | --- | --- |
| 0 | Success or downstream pipe closed | — |
| 1 | Below the requested threshold | — |
| 2 | Invalid arguments or input | `USAGE` or `INPUT` |
| 3 | Input/output failure | `IO` |
| 4 | Unexpected internal error | `INTERNAL` |

Errors use a single JSON object on stderr in every format. Branch on the exit status and `error.code`. Message wording can change.

```json
{"error":{"code":"INPUT","message":"Invalid JSON","line":3}}
```

Validate one record at a time using the JSON Schema 2020-12 [input](../schemas/cli-input.json) and [output](../schemas/cli-output.json) files. The input schema root validates batch records. Its `#/$defs/invocation` definition validates normalized argument objects for agents, such as `{"command":"compare","textA":"a","textB":"b","threshold":0.95,"format":"json"}`. Pass arguments to the executable as a string array. The executable accepts JSON objects on stdin only in batch mode.
