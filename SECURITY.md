# Security policy

## Reporting a vulnerability

Please do not disclose a suspected vulnerability in a public issue. Use the repository host's private vulnerability reporting if it is enabled. If it is unavailable, contact the repository owner privately through an available channel before sharing technical details; no dedicated security email or response-time commitment is currently published.

Include the affected version or commit, impact, reproduction steps, and a minimal input. The maintainer can coordinate a fix and disclosure after assessing the report.

## Scope and limitations

The library is pre-release and not yet published. By design it performs no network access, storage or other I/O, and it treats all of its input as caller-supplied data. Callers are responsible for validating untrusted input, such as imported files, before passing it in, and for bounding input size, since optimization cost grows with the number of parts and stock options.

There is no published supported-version or security-update schedule yet. This document does not assert an independent security audit.
