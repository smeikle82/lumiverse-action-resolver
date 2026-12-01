# Lumi Action Resolver

[![Version](https://img.shields.io/badge/version-0.1.1-blue)](CHANGELOG.md) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

An on-demand contextual action resolution extension for [Lumiverse](https://github.com/prolix-oc/Lumiverse) / Spindle, by **Thanatos**. Designed to introduce uncertainty into freeform AI roleplay without permanent character statistics or rigid tabletop rules.

> **Development preview — v0.1.1:** This release tests the message integration foundation. It does not yet perform LLM analysis or random dice rolls. Use a disposable or forked chat and remove test blocks before resuming narrative generation.

## Installation

1. Open Lumiverse's Spindle extension manager and install from this repository:
   ```
   https://github.com/smeikle82/lumiverse-action-resolver
   ```
2. Grant the requested `chats` and `chat_mutation` permissions.
3. Enable the extension and reload the frontend if necessary.

Prebuilt entry points in `dist/` are committed intentionally. No local build, npm packages, additional API credentials or other extensions are required.

| Property | Value |
| --- | --- |
| Name | Lumi Action Resolver |
| Identifier | `lumi_actionresolver` |
| Author | Thanatos |
| Version | 0.1.1 |
| Permissions | `chats`, `chat_mutation` |

## Current functionality

- A dice-themed **Resolve Actions** button on the latest message bubble.
- Collapsed-by-default, theme-aware Action Resolution cards for user and assistant messages, including historical messages. Raw JSON remains stored in the transcript; only rendering changes.
- Manual, host-themed modal with the stored message, actor, role and active swipe.
- Insertion, replacement and removal of synthetic resolution blocks on user and assistant messages.
- Authenticated user scoping, session-bound snapshots, stale message checks and duplicate-request protection.
- Preservation of narrative text, tracker blocks, unrelated content and inactive swipes.
- No automatic analysis, generation or Council invocation.

## Live test procedure

1. Open a disposable chat or fork an existing chat. Locate **Resolve Actions** at the bottom of the latest assistant message.
2. Click the button and confirm the modal shows the correct stored message, actor, role and active swipe.
3. Click **Insert test A**. Confirm the message receives the example block below.
4. Click **Replace with test B**. The outcome should change to `no_and`, with no duplicate block. If an intervening event invalidates the modal, close and reopen it.
5. Click **Remove test block** and verify the original message returns exactly, including trackers, timestamps and whitespace.
6. Repeat on a user message submitted without generation (for example, using [Lumi Send-Button](https://github.com/smeikle82/lumi-sendbutton)).
7. Test swiping, message editing, new messages, chat switching, deletion, scrolling away and back, and reloading. Check that old snapshots cannot modify changed messages and inactive swipes remain intact.
8. Verify that none of these operations starts Council or narrative generation. Remove all test blocks before continuing the RP.

### Presentation checks (v0.1.1)

After inserting test A, the raw JSON should disappear from the rendered message and be replaced by an **Action Resolution** card. Expand it to see the actor, action and outcome. Replace with test B and confirm that the card updates; remove the block and confirm the card disappears. Repeat on user and assistant messages, scroll away and back, switch chats and reload. The tracker and ordinary narrative should remain unchanged.

Example stored test fixture (not an actual resolution):

```xml
<action_resolution>
{
  "actions": [
    {
      "actor": "TEST ONLY",
      "action": "Phase 1 message integration test",
      "outcome": "yes_and"
    }
  ]
}
</action_resolution>
```

## Design and roadmap

The intended workflow separates contextual assessment by an LLM, programmatic random resolution by the backend, and interpretation by the narrative LLM. The user selects actions and can override probabilities, add actions, reroll and remove outcomes.

| Milestone | Scope | Status |
| --- | --- | --- |
| v0.1.0 | Message-level button, modal and safe test JSON modification | Development preview |
| v0.1.1 | Collapsible resolution presentation | Development preview |
| v0.2.0 | Existing Lumiverse connection profiles, contextual retrieval and probability assessment | Planned |
| v0.3.0 | Proportional four-tier resolution, user controls and persistent mechanical data | Planned |

The planned analysis context includes the active persona, relevant scene character cards, recent messages (default: two), available tracker data and triggered World Info. Routine actions are ignored unless circumstances make them uncertain. Later unresolved actions take precedence over conflicting earlier actions.

The planned four tiers are `yes_and`, `yes`, `no` and `no_and`. Exceptional outcomes scale proportionally with contextual success/failure probabilities (proposed default: 10% of each respective pool).

A dedicated Council tool and historical resolution cleanup in Swipe Scrubber are separate future projects. Neither is a required dependency.

## Implementation and known limitations

- Uses Spindle's documented message lookup, DOM injection, message tag interception and native modal APIs. The tag interceptor strips only the resolution tags from the visual presentation; underlying stored message text is unchanged. Older hosts without the interceptor API retain the raw JSON. Complete malformed blocks display an inspectable error card. The button is placed below the latest mounted bubble, not in a private action-bar selector. System messages may show a button, but the backend refuses to inspect or edit them.
- Verifies chat ownership with the authenticated sender's user ID before reading or updating messages. Responses are routed to that user and frontend session when available.
- Five-minute snapshot tickets cover exact text, active swipe, swipe variants/dates and session identity. Observed edit and generation events invalidate snapshots. Writes are serialized within the extension and read back after mutation.
- Content-only updates rely on the host's documented active-swipe mirroring behavior. Only exact synthetic fixtures can be replaced or removed; real, malformed or ambiguous blocks are protected.
- The host does not expose an atomic compare-and-swap through this update API. An external edit between read and write is still possible. Avoid simultaneous editing, generation or writes by other extensions during testing. Generation detection relies on observed events and may miss work already in progress when the extension starts.
- A lost acknowledgement must not be treated as proof that no write occurred. Check the chat before retrying. Reload clears temporary session tickets.
- Automatic message refresh relies on the host's native `MESSAGE_EDITED` event. Live installation, mobile, group chats and event ordering still require verification.

## Development

Node.js 18+ is sufficient; no third-party dependencies are required.

```sh
node build.cjs
node --check dist/backend.js
node --input-type=module --check < dist/frontend.js
node --test tests/*.test.cjs
```

The build concatenates the frontend presentation helper and frontend entry, and concatenates the backend helpers with the backend entry. Commit updated `dist/` files whenever source changes. The 16 included tests use mocked Spindle APIs, not a live Lumiverse installation.

## References

- [Spindle manifest](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/getting-started/manifest.md)
- [DOM helper](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/frontend-api/dom-helper.md)
- [UI placement](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/frontend-api/ui-placement.md)
- [Message tag interceptors](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/frontend-api/message-tags.md)
- [Chat mutation](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/backend-api/chat-mutation.md)
- [Frontend messaging](https://github.com/prolix-oc/Lumiverse/blob/main/developer-docs/docs/frontend-api/backend-communication.md)

## License

[MIT](LICENSE). An independently maintained extension, not an official Lumiverse release. Report issues in this repository and include the extension version, Lumiverse version and relevant redacted logs.
