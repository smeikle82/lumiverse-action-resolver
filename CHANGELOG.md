# Changelog

## [0.1.1] - 2026-11-30

- Hide rendered resolution JSON using the native message tag interceptor without modifying stored content.
- Add theme-aware, collapsed-by-default cards with actor, action, outcome and success/failure counts.
- Update or remove cards following message edits, swipes, deletion and chat switches.
- Support historical message rendering and virtualized bubble remounts.
- Preserve existing Phase 1 behavior, permissions and schema; add five mocked presentation tests.
- Live visual verification remains pending.

## [0.1.0] - 2026-11-30

Initial Phase 1 development preview.

- Latest-message Resolve Actions button and native modal.
- Manual inspection of user and assistant messages.
- Synthetic XML-wrapped JSON fixture insertion, replacement and removal.
- Authenticated user scoping and session-bound snapshot checks.
- Duplicate submission and observed generation activity guards.
- Active swipe preservation and protection of existing non-test blocks.
- Dependency-free build and 11 mocked tests.

No LLM analysis, actual random rolls, Council tool, or Swipe Scrubber changes. Live compatibility remains unverified.
