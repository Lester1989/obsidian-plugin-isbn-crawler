# ISBN Crawler Technical Documentation

## Purpose

ISBN Crawler is an Obsidian plugin that fetches book metadata from multiple external sources and generates a new note from a user-defined template.

## High-level architecture

The plugin is split into clear modules:

- Entry and UI layer: src/main.ts
- Source abstraction and implementations: src/sources/
- Business orchestration: src/services/bookService.ts
- Template rendering: src/services/templateRenderer.ts
- Cover download and validation: src/services/coverDownloader.ts
- HTTP abstraction with timeout support: src/http/httpClient.ts
- Shared types: src/types.ts
- Shared helpers: src/utils/

### Flow overview

1. User starts generation from command or embedded code block.
2. Plugin validates and normalizes ISBN.
3. bookService calls all source modules through a shared source interface.
4. Source payloads are merged into one BookRecord.
5. Optional cover download is executed with validation and storage rules.
6. Template placeholders are replaced.
7. A new markdown note is created.

## Source abstraction

All providers use the same interface defined in src/sources/sourceTypes.ts:

- BookSource.id
- BookSource.fetchByIsbn(isbn, context)

Implemented providers:

- OpenLibrarySource
- GoogleBooksSource
- DnbSource

This design makes adding new providers straightforward.

## HTTP wrapper and timeout policy

src/http/httpClient.ts provides:

- request method for JSON, text, and binary payloads
- timeout handling
- fallback behavior for Obsidian request layers
- normalized response shape for all modules

Reasoning:

- Avoid ad-hoc network logic in each source module.
- Keep error behavior consistent.
- Centralize timeout strategy.

## Cover download security and quality guards

src/services/coverDownloader.ts enforces:

- content-type must start with image/
- payload must be binary
- payload must not be empty
- payload must be below max size
- deterministic unique target filename

Returned result includes:

- local file path on success
- user-readable reason on rejection

## Template and placeholder system

src/services/templateRenderer.ts includes:

- stripping of isbn-crawler fenced code blocks from the source template
- placeholder normalization
- placeholder replacement with fallback behavior for unknown placeholders

Supports canonical and dashed placeholder keys.

## Extension points

### Add a new metadata source

1. Create a module in src/sources/, for example mySource.ts.
2. Implement BookSource interface.
3. Register it in defaultSources in src/services/bookService.ts.
4. Add tests for mapping and failure modes.

### Add a new placeholder

1. Extend placeholder mapping in src/services/templateRenderer.ts.
2. Document it in user manual.
3. Add a unit test in tests/templateRenderer.test.ts.

### Change cover storage behavior

1. Extend settings in src/types.ts.
2. Update settings UI in src/main.ts.
3. Update logic in src/services/coverDownloader.ts.
4. Add tests in tests/coverDownloader.test.ts.

## Testing strategy

Current tests:

- template rendering behavior
- cover validation and write path behavior
- timeout utility behavior

Recommended next tests:

- source module fixtures and mapping contracts
- bookService merge precedence tests
- settings persistence behavior

## Build and verification

- Lint: npm run lint
- Tests: npm run test
- Build: npm run build

CI runs lint, tests, and build via .github/workflows/ci.yml.

## Release pipeline

Tag-based release workflow in .github/workflows/release.yml:

1. Tag is pushed.
2. Tag is validated against manifest version.
3. Build runs.
4. Assets main.js, manifest.json, styles.css are attached to GitHub release.
