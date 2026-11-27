
# Changelog

## [2.0.0]

### Added

- Added a separated Retry, Cooldown, Circuit Breaker, Concurrency, and Deadline reliability engine.
- Added a capability-aware model registry.
- Added privacy/ZDR constraints and budget controls.
- Added six routing strategies.
- Added explainable routing through `explain()` and operational metrics through `stats()`.
- Added full tool-calling, multimodal vision, JSON Schema, and SSE stream normalization across OpenAI-compatible, Anthropic, and Gemini providers.
- Added an agent-first CLI with:
  - `init`
  - `doctor`
  - `providers`
  - `models`
  - `explain`
  - `benchmark`
  - `migrate`
- Added `.agents/skills` integration for skills.sh.
## Unreleased

- Sharpened the README around explainable, in-process TypeScript routing and production resilience.
- Added a migration guide covering the 2.x API, metadata, Node.js requirement, and retry ownership.
- Refined npm discovery keywords and package description for model routing and AI SDK fallback searches.
- Added the `serve` CLI gateway with OpenAI/Anthropic-compatible endpoints and optional input redaction.
- Made credential filtering real for hosted providers and fail-closed for budgeted requests without pricing.
- Corrected benchmark quality scoring so unvalidated cases do not count as quality passes.
