# Lumi Action Resolver

[![Version](https://img.shields.io/badge/version-0.3.1-blue)](CHANGELOG.md) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

An independent, on-demand contextual action resolution extension for [Lumiverse](https://github.com/prolix-oc/Lumiverse) / Spindle, by **Thanatos**. Introduces uncertainty into freeform AI roleplay without permanent character stats or rigid tabletop rules.

## Installation

Install or update from https://github.com/smeikle82/lumiverse-action-resolver in Spindle. Prebuilt `dist/` files are committed. Grant the existing permissions: `chats`, `chat_mutation`, `generation`, `characters`, `personas`, `world_books`. No new permissions or API credentials are needed when upgrading from v0.2.0.

## Workflow

1. Submit a user message without generation (e.g. [Lumi Send-Button](https://github.com/smeikle82/lumi-sendbutton)), or use the latest AI message.
2. Click **Resolve Actions**. Choose an existing connection profile in **Analysis & dice settings** and save.
3. Click **Analyze actions**. Inspect candidates, odds, reasoning and context summary.
4. Select actions and optionally change each effective success probability. Add a missed attempted action using **Add missed action**; it will be assessed against the same context.
5. Click **Roll selected actions**. The backend rolls independently of the LLM and appends only the resolved actor, action and outcome to the originating message.
6. Reopen the modal to inspect stored odds, rolls, individual reroll history, reroll or remove a resolution while the message remains latest. Start normal generation manually when ready.

Analysis is read-only; rolls and explicit removal are the only normal transcript mutations. No automatic analysis or narrative generation. Historical cards remain visible and collapsed by default. The latest-message modal is the only place to manage outcomes. Legacy Phase 1 test fixtures can still be removed using a dedicated cleanup button.

## Historical cleanup (v0.3.1)

A successful first roll on a new latest message retires older canonical resolution blocks from user and assistant messages, including inactive swipes of older messages. Opening, analysis, cancellation, adding actions to the same block, rerolling, and removing individual actions do not trigger cleanup. Current-message inactive swipes remain independent. If no subsequent nonempty assistant message follows an older active block, explicitly confirm replacement before any roll or write; this is a transcript heuristic, not proof of narrative incorporation. Malformed or noncanonical active blocks stop the operation; unrecognized inactive blocks are preserved with a warning. The new block is saved and verified before older messages are changed. Historical cleanup preserves text and swipe positions/dates and does not change mechanical record storage. If cleanup is interrupted, the new roll remains saved and the modal reports that older blocks may remain. The next first roll on a newer message attempts cleanup again. No Swipe Scrubber integration is required.

## Probability mechanics

For effective success percentage P and exceptional frequency E expressed as a fraction:

| Outcome | Probability |
|---|---|
| Yes, and | P × E |
| Yes | P × (1 − E) |
| No | (100 − P) × (1 − E) |
| No, and | (100 − P) × E |

The default E is 10%; configurable from 0–50%. The backend samples Math.random() on a continuous 0–100 scale (upper bound excluded), preserving fractional thresholds. The LLM does not roll or choose an outcome. This is non-cryptographic randomness suitable for roleplay. Overrides allow 0–100%, including guaranteed success/failure. Rerolls preserve assessed odds and use the chosen effective odds and current saved exceptional-frequency setting.

## Context

Default: two recent messages including the target (configurable 2–20), active/default persona, primary character/group roster and recent speaker cards, embedded trackers and currently activated World Info. The model identifies actual participants from scene context; roster membership is not evidence of presence. Uses `generate.quiet()` with the selected profile and authenticated user ID, without narrative prompt assembly or Council. Provider timeout defaults to 120 seconds (30–300). World Info activation is a fresh host evaluation; stored lore may contain unresolved macros. The model filters routine, already resolved, hypothetical, conflicting or dependent actions; semantic judgments remain model-dependent.

## Storage and rendering

Canonical transcript format:

```xml
<action_resolution>
{
  "actions": [
    {"actor":"Example","action":"Open the jammed door","outcome":"yes_and"}
  ]
}
</action_resolution>
```

A tag interceptor hides raw JSON from rendered chat and displays a collapsible outcome card. Stored content remains available for future narrative/Council use. The backend keeps assessed and effective probabilities, reason, numerical roll, exceptional frequency and history in per-user extension storage, scoped to chat/message and swipe. Before writing it stages a matching record and rechecks the message snapshot; a record is usable only if it matches the exact current transcript and swipe. If a block is removed by another extension, it is never automatically recreated. A valid block without matching records is protected; no odds/history are fabricated. Editing the underlying message or changing swipe identity can also make a record unmatched. Old inactive swipe versions remain stored. Removing a resolution removes its active record, including its history.

The host API is not atomic compare-and-swap; simultaneous external edits during a save remain a possible race. Avoid editing or generating while saving. On an uncertain acknowledgment, reopen and inspect the transcript instead of retrying blindly. No independent Council tool or Swipe Scrubber modifications are included.

## Testing

Try a disposable chat first. Check selected-only rolls, probability overrides, manual assessment, reroll history after reload, removal of one and all outcomes, swipe isolation, old cards, and that generation never starts automatically.

Build with Node.js 18+ (no packages needed):

```sh
node build.cjs
node --check dist/backend.js
node --input-type=module --check < dist/frontend.js
node --test tests/*.test.cjs
```

Tests use mocked Spindle APIs; live v0.3.0 behavior must be verified in Lumiverse. See the [Spindle developer docs](https://github.com/prolix-oc/Lumiverse/tree/main/developer-docs/docs). [MIT license](LICENSE).
