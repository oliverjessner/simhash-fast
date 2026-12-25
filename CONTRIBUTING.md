# Contributing

Use a supported Node version, a focused branch, English prose and small reproducible examples. Read [AGENTS.md](AGENTS.md) for the architecture and checks. Install with `npm ci --ignore-scripts --allow-remote=root`. The pinned GitHub archive is a direct development dependency.

Include the failing input and an automated regression test for bug fixes. Update the API docs, type declarations, schemas and examples together. Add a changelog entry. Run the tests and package checks listed in AGENTS.md. Benchmark hot-loop changes before and after on the same hardware, with the same seed, runtime and power settings. Report regressions and keep raw samples.

Any fingerprint change requires a new algorithm identifier, independent reference vectors, migration instructions and a compatibility path. Keep existing records readable. Keep runtime dependencies empty and avoid generated runtime bundles. Contributors agree to license their contributions under the [MIT license](LICENSE).
