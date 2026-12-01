# Lumi Action Resolver

[![Version](https://img.shields.io/badge/version-0.2.0-blue)](CHANGELOG.md) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

An on-demand contextual action resolution extension for [Lumiverse](https://github.com/prolix-oc/Lumiverse) / Spindle, by **Thanatos**.

**v0.2.0 — Contextual analysis preview.** Uses existing connection profiles to assess uncertain actions. No actual dice rolls, outcome persistence, Council tool or Swipe Scrubber changes yet. Analysis does not write to chat or trigger normal narrative generation. Provider calls may incur costs.

## Installation and first use

Install or update from https://github.com/smeikle82/lumiverse-action-resolver in the Spindle extension manager. Grant the new permissions (`generation`, `characters`, `personas`, `world_books`) in addition to `chats` and `chat_mutation`. Restart the backend and reload the frontend if needed.

1. Open a saved chat and click **Resolve Actions** on the latest message.
2. Expand **Analysis settings**. Choose an existing connection profile and save.
3. Click **Analyze actions**. Inspect the candidates, probabilities, explanations and context summary.
4. Check or uncheck actions. Selection is local to this preview; actual rolling is not implemented.
5. Close the modal to discard the preview, or analyze again. Close and reopen after editing or swiping.

The default context depth is two messages including the target (configurable 2–20). Provider timeout defaults to 120 seconds (30–300). Settings are stored per authenticated user. No API keys or endpoints are separately configured.

## Context and assessment

The backend retrieves the active/default persona, primary character and group roster cards plus recent assistant speaker IDs. The model determines scene involvement from the text and trackers; roster membership does not imply presence. Only description, personality and scenario fields are sent for character cards. Raw recent message text includes existing tracker and resolution blocks; no new tracker generation is performed.

Activated World Info is retrieved via `world_books.getActivated()` followed by scoped entry reads. This re-evaluates activation against host chat history and uses stored entry text, not necessarily the exact macro-expanded entries from the previous generation. Unavailable lore is reported in the context summary. The rest of the chat history is not sent to the analysis model.

The selected profile is passed to `generate.quiet()` with the authenticated user ID; provider/model and host-resolved reasoning/preset sampler behavior are inherited rather than independently overridden. Normal prompt assembly and Council are bypassed.

The model is instructed to identify only attempted, unresolved, uncertain actions from the target; ignore routine actions unless context makes them challenging, exclude resolved or hypothetical actions, favor later conflicting actions, and avoid inventing consequences. It returns actor, action, numeric probability and brief contextual justification. The backend validates the JSON, requires probabilities strictly between 0 and 100, and rejects exact duplicates. Semantic eligibility and conflict filtering remain model judgments.

## Existing presentation and diagnostics

The collapsible resolution cards from v0.1.1 are retained. The canonical stored format is unchanged:

```xml
<action_resolution>
{"actions":[{"actor":"Example","action":"Open the jammed door","outcome":"yes_and"}]}
</action_resolution>
```

The original synthetic fixture controls are available under **Message integration diagnostics (test fixtures only)**. These explicitly write test blocks; use a disposable chat and remove them before continuing roleplay. Existing real or malformed blocks remain protected. Analysis itself is read-only.

## Live acceptance checks

- Install/update and grant permissions; confirm the backend loads.
- Choose and save a profile, reopen the modal and confirm persistence.
- Analyze both user and AI messages in a solo chat and a group chat.
- Confirm context counts, persona, card names, tracker data and World Info look plausible.
- Try routine, uncertain, completed and conflicting actions; verify contextual odds and explanations.
- Confirm no narrative generation or message mutation from analysis.
- Verify cancellation, no eligible actions, invalid provider responses and stale-message handling.
- Confirm existing cards still display correctly and do not interfere with trackers.

## Roadmap

| Milestone | Scope |
|---|---|
| v0.1.0 | Latest-message button and safe test JSON integration |
| v0.1.1 | Collapsible historical resolution cards |
| v0.2.0 | Contextual action assessment and selection |
| v0.3.0 | Proportional four-tier outcomes, overrides, manual actions, rerolls, removal and persistent mechanical records |

The four tiers remain `yes_and`, `yes`, `no`, `no_and`; exceptional outcomes will scale within each success/failure pool. Dedicated Council and Swipe Scrubber changes remain separate projects.

## Build and tests

Node.js 18+; no external packages required.

```sh
node build.cjs
node --check dist/backend.js
node --input-type=module --check < dist/frontend.js
node --test tests/*.test.cjs
```

Prebuilt `dist/` files are committed for direct installation. The 26 tests use mocked Spindle APIs; live provider and host compatibility must be verified in Lumiverse.

## Limitations

Analysis settings are accessible from the message modal. The group roster is retrieved as candidate cards, not a pre-filtered list of physically present characters. Persona/card and lore text may contain unresolved macros; no full narrative preset or chapter summaries are sent. Tracker data is drawn from the chosen recent message window. The context payload has a 500,000-character safety limit. Provider behavior and prompt adherence depend on the selected model. Message updates in diagnostic mode do not have atomic compare-and-swap protection.

See [Spindle documentation](https://github.com/prolix-oc/Lumiverse/tree/main/developer-docs/docs) for API contracts. Independent extension, not an official Lumiverse release. [MIT license](LICENSE).
