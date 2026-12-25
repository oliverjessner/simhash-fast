# Security

Report vulnerabilities privately through [GitHub security advisories](https://github.com/oliverjessner/simhash-fast/security/advisories/new). If private reporting is unavailable, contact the maintainer through the [GitHub profile](https://github.com/oliverjessner) to arrange a private channel. Include affected versions and a minimal reproduction. Do not post private documents or vulnerabilities in public issues.

Fixes target the latest 1.x release. This package computes similarity fingerprints. They can coincide for different texts and leak features. Keep them out of authentication, integrity checks and anonymization workflows.

Set limits on document length, JSONL line length, total work and candidate counts before processing untrusted input. Only install trusted tokenizer callbacks. Supply CLI arguments as a vector without shell interpolation. File options read paths with the caller's permissions.
