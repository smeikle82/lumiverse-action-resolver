# Changelog

## [Unreleased]

- Allow consecutive missed-action assessments to continue across harmless edit notifications after revalidating the target and recent transcript evidence. Preserve candidate selections and odds, distinguish stale-session causes, and revalidate before rolling while retaining strict in-flight write guards.

- Modernize the resolver UI with a responsive wider modal, dedicated Actions/Results/Context/Settings workspaces, fixed roll controls, live four-tier probability previews, and refreshed inline cards.
- Preserve the existing backend, settings, transcript schema, resolution safeguards, and permissions.

- Discover explicit and reasonably inferred action attempts before filtering by resolution status and scene relevance.
- Keep distinct meaningful unresolved objectives eligible even when related or dependent; favor grounded ambiguous candidates for user selection.
- Recognize deliberate inaction and purposeful omissions as potential attempts when their relevance and objectives are grounded.
- Assess the unresolved effectiveness of social and psychological attempts independently of completed execution, without deciding another character's voluntary response.
- Preserve target-only assessment, manual assessment, response format and dice mechanics.

## [0.3.1] - 2026-12-01

- Retire older canonical action resolution blocks after a successful first roll on a new message, including older inactive swipes.
- Require explicit replacement confirmation when earlier active results may be unincorporated.
- Preserve current-message outcomes, narrative, trackers, swipe positions and dates; report interrupted cleanup.
- No new permissions or dependency on Swipe Scrubber.

## [0.3.0] - 2026-12-01

- Add backend proportional four-tier random resolution and configurable exceptional frequency.
- Add selected-action rolls, probability overrides, manual action assessment, reroll and removal.
- Persist mechanical records and roll history in scoped user storage, with snapshot validation and staged writes.
- Append canonical outcome-only JSON and retain collapsible cards.
- Replace test controls with a legacy fixture cleanup button.
- No new permissions or automatic generation. Live verification pending.

## [0.2.0] - 2026-11-30

- Add manual contextual analysis using existing connection profiles and scoped quiet generation.
- Persist per-user profile, context depth and timeout settings.
- Retrieve persona, group/character cards, recent messages, embedded trackers and activated World Info.
- Validate structured candidate responses and display probabilities, explanations, context counts and selection controls.
- Add cancellation and stale snapshot checks; no dice rolls or analysis-triggered chat writes.
- Retain existing presentation and move synthetic fixture controls into diagnostics.
- Add ten mocked analysis and UI tests. Live provider compatibility remains pending.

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
