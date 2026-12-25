# Lumi Action Resolver

[![Version](https://img.shields.io/badge/version-0.3.1-blue)](CHANGELOG.md) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

An independent, on-demand contextual action resolution extension for [Lumiverse](https://github.com/prolix-oc/Lumiverse) / Spindle, by **Thanatos**. Introduces uncertainty into freeform AI roleplay without permanent character stats or rigid tabletop rules.

## Installation

Install or update from https://github.com/smeikle82/lumiverse-action-resolver in Spindle. Prebuilt `dist/` files are committed. Grant the existing permissions: `chats`, `chat_mutation`, `generation`, `characters`, `personas`, `world_books`. No new permissions or API credentials are needed when upgrading from v0.2.0.

## Workflow

1. Submit a user message without generation (e.g. [Lumi Send-Button](https://github.com/smeikle82/lumi-sendbutton)), or use the latest AI message.
2. Click **Resolve Actions**. Open **Settings** to choose an existing connection profile and save (opens automatically if a profile is missing).
3. In **Actions**, click **Analyze actions**. Inspect candidates, odds and reasoning; the **Context** tab shows the sources and any context warnings.
4. Select actions and optionally adjust effective success probability with the slider or exact percentage input. Each card previews all four outcome probabilities with the saved exceptional frequency. Add a missed attempted action using **Add missed action**; it will be assessed against the same context. You can assess multiple missed actions consecutively in the same resolver session; prior selections and probability overrides are retained. Genuine edits or swipe changes still require reopening.
5. Click **Roll selected actions** in the fixed action footer. The backend rolls independently of the LLM and appends only the resolved actor, action and outcome to the originating message. The modal switches to **Results**.
6. Use **Results** to inspect stored odds, rolls, individual reroll history, reroll or remove a resolution while the message remains latest. Start normal generation manually when ready.

Analysis is read-only; rolls and explicit removal are the only normal transcript mutations. No automatic analysis or narrative generation. Resolution cards are collapsed by default and remain visible until their blocks are removed. The latest-message modal is the only place to manage outcomes. Legacy Phase 1 test fixtures can still be removed using a dedicated cleanup button.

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

Default: two recent messages including the target (configurable 2–20), active/default persona, primary character/group roster and recent speaker cards, embedded trackers and currently activated World Info. The model identifies actual participants from scene context; roster membership is not evidence of presence. Uses `generate.quiet()` with the selected profile and authenticated user ID, without narrative prompt assembly or Council. Provider timeout defaults to 120 seconds (30–300). World Info activation is a fresh host evaluation; stored lore may contain unresolved macros. The model first inventories explicit and reasonably inferred attempts across the entire target message, then filters resolved, hypothetical, certain/impossible, trivial or irrelevant actions. Distinct meaningful unresolved objectives can qualify separately even when related or dependent; redundant components of a single objective are combined. Purposeful inaction can qualify when it serves a grounded, meaningful unresolved objective. Social and psychological attempts are assessed for their uncertain effectiveness separately from completed execution and other characters' voluntary decisions. Grounded, ambiguously eligible actions are favored for user selection. Semantic judgments remain model-dependent.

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

The host API is not atomic compare-and-swap; simultaneous external edits during a save remain a possible race. Avoid editing or generating while saving. On an uncertain acknowledgment, reopen and inspect the transcript instead of retrying blindly. The recommended Council tool and preset integration are documented below. No Swipe Scrubber modifications are required.

## Council and preset integration (recommended)

Lumi Action Resolver determines **what succeeds or fails**, not how those results play out in the story. For a more reliable narrative handoff, pair it with a custom Loom Tool assigned to a Council member and a dedicated prompt block in your generation preset.

This setup works independently of any particular content pack, Lumia persona, preset, narrative style, or model provider. The Council tool and preset block are configured manually; installing the extension does not install them. Council is optional for rolling and storing outcomes, but recommended for interpreting them during narrative generation.

| Component | Responsibility |
|---|---|
| Lumi Action Resolver | Assess attempted actions, roll, and store authoritative mechanical results. |
| Action Resolution Interpreter (Council) | Identify required results and suggest three possible additional consequences for exceptional outcomes. |
| Main narrative LLM (preset) | Honor the mechanical results and choose how to incorporate them into the story. |

### Step 1 — Create the custom Council tool

In Lumiverse, open a content pack you can edit (or create your own) and add a custom Loom Tool. Copy the following values into the corresponding fields.

**Tool Name**

```text
action_resolution_interpreter
```

**Display Name**

```text
Action Resolution Interpreter
```

**Description**

```text
Interprets mechanical outcomes from Lumi Action Resolver, identifies required action results, and suggests contextually plausible additional consequences for exceptional outcomes without directing or writing the narrative.
```

**Prompt**

```markdown
# Objective

Interpret the mechanical outcomes contained within the <action_resolution> block in the current chat context. Provide concise contextual guidance for the main narrative LLM without assuming narrative control.

# Input

The action resolution block contains one or more actions, each specifying:
- actor: The character attempting the action.
- action: The attempted action and its intended objective.
- outcome: The authoritative mechanical result.

Analyze every action within the block whose outcome has not yet been incorporated into the narrative.

# Outcome Interpretation

- yes: The attempted action succeeds as intended.
- yes_and: The attempted action succeeds and produces an additional favorable consequence.
- no: The attempted action fails to achieve its intended objective.
- no_and: The attempted action fails and produces an additional unfavorable consequence.

Mechanical outcomes are authoritative. Do not reassess probabilities, reroll outcomes, invalidate results, or reinterpret success as failure or failure as success.

# Exceptional Outcomes

For each yes_and or no_and outcome, provide exactly three distinct potential additional consequences.

Each potential consequence must:
- Be causally related to the attempted action.
- Be plausible within the established scene, environment, character capabilities, and circumstances.
- Be proportionate to the action and its stakes.
- Preserve established facts, characterization, and character agency.
- Remain compatible with other resolved actions.

The three consequences are independent alternatives, not cumulative events or established facts.

Do not rank the alternatives, select a preferred consequence, or dictate which alternative the main LLM must incorporate.

The main LLM may select one of the suggested consequences or develop an equally appropriate alternative, provided the exceptional nature of the mechanical outcome is preserved.

For ordinary yes or no outcomes, confirm the required result without manufacturing additional benefits or complications.

# Combined Resolution

When multiple actions are present, evaluate their outcomes collectively.

Identify any meaningful interactions, dependencies, or apparent conflicts between the outcomes. Provide concise guidance on how they can coexist without invalidating any mechanical result.

Success in one action does not negate failure in another.

# Narrative Boundaries

You are an analytical advisor, not a narrator.

- Do not write narrative prose, dialogue, or character responses.
- Do not establish new canonical events.
- Do not dictate voluntary character decisions or reactions.
- Do not introduce unrelated plot developments.
- Do not steer outcomes toward a preferred narrative trajectory.
- Do not repeat consequences already incorporated into the narrative.

Distinguish required mechanical results from optional narrative possibilities.

The main narrative LLM retains creative authority over how the outcomes manifest within the story.

# Output Fields

required_outcomes:
List each unresolved action, its actor, mechanical outcome, and required result.

exceptional_consequences:
For every yes_and or no_and outcome, list exactly three concise, distinct potential additional consequences, clearly associated with the relevant action.

resolution_interactions:
Identify meaningful interactions or constraints between multiple resolved actions. Omit unnecessary commentary.

If no valid action resolution block exists, or all contained outcomes have already been incorporated into the narrative, return "None" in all fields.

Keep all output concise, analytical, and directly relevant to the resolved actions.
```

**Structured Fields / Input Schema**

```json
{
  "type": "object",
  "properties": {
    "required_outcomes": {
      "type": "string",
      "description": "Actor, action, mechanical outcome, and required result for each unresolved action."
    },
    "exceptional_consequences": {
      "type": "string",
      "description": "Exactly three distinct alternative additional consequences for each yes_and or no_and outcome, grouped by action. None for ordinary outcomes."
    },
    "resolution_interactions": {
      "type": "string",
      "description": "Relevant interactions and compatibility constraints between resolved actions. None if no meaningful interactions exist."
    }
  },
  "required": [
    "required_outcomes",
    "exceptional_consequences",
    "resolution_interactions"
  ],
  "additionalProperties": false
}
```

If your Lumiverse editor uses individual structured fields rather than a raw JSON schema, create the three fields above as required strings with the corresponding descriptions.

**Result Variable**

```text
action_resolution_guidance
```

**Additional tool settings**

| Setting | Value |
|---|---|
| Store in Deliberation | Disabled |
| Author (optional) | Thanatos |
| Version (if available) | 1.0.0 |

Save the tool. Keep the result variable identical to the one referenced in the preset block below.

### Step 2 — Assign the tool to your Council

Enable Council, configure a working sidecar connection, and assign **Action Resolution Interpreter** to one participating Council member. You can use an existing member; no dedicated Lumia or additional content pack is required.

| Setting | Recommended value |
|---|---|
| Assigned member's Chance | 100% |
| Historical Deliberations (for this tool) | 0 |
| Exclude Latest User Message from Sidecar | Disabled |
| Store in Deliberation (for this tool) | Disabled |

The member must participate whenever new outcomes need interpretation. Do not exclude the latest user message: that message can contain the resolver block. Retaining old deliberations could reintroduce guidance that no longer applies after historical cleanup.

Store in Deliberation is disabled intentionally because the next step retrieves this specific result directly. Other Council tools can continue using your normal deliberation configuration.

### Step 3 — Add the Loom preset instructions

Edit whichever preset you normally use for narrative generation. Add a new enabled prompt block in its Loom Council area, or the equivalent Council-result section of your preset that runs after Council and is included in the main model's assembled prompt.

Suggested block name: **Action Resolution Enforcement**.

Copy this prompt into the block:

```markdown
# Action Resolution

The following Action Resolution Interpreter output contains authoritative mechanical results and contextual consequence suggestions:

<action_resolution_guidance>
{{loomCouncilResult::action_resolution_guidance}}
</action_resolution_guidance>

## Enforcement

- required_outcomes: Mandatory. Honor every specified mechanical result without reversal, mitigation that invalidates the outcome, or reinterpretation.
- exceptional_consequences: Advisory alternatives. For each exceptional outcome, incorporate one suggested additional consequence or develop an equally plausible alternative. Do not treat the suggestions as cumulative events.
- resolution_interactions: Consider these findings when incorporating multiple outcomes into a coherent narrative.

Mechanical outcomes are binding. Narrative execution remains your responsibility.

Preserve established characterization, character agency, perspective, and scene continuity when incorporating outcomes.

Do not resolve previously incorporated outcomes again. Do not expose dice mechanics, Council deliberations, or resolution metadata in narrative prose.

If no actionable resolution guidance exists, continue normal narrative generation.
```

Save the preset and ensure the block is enabled for the generation modes in which you want to use action resolution. Its exact placement, role, and ordering depend on your preset; the important requirement is that the macro resolves after the Council tool runs and that the resulting guidance reaches the main LLM. No specific preset, POV, reply length, or writing style is required.

The macro retrieves only this tool's output, so your existing general Council instructions can remain advisory. The raw mechanical results are binding; the suggested consequences are not. Avoid adding this same tool's result to both general Council deliberation and the dedicated block.

### Step 4 — Test the complete workflow

1. In a disposable chat, submit an attempted action without starting generation, or resolve an action on the latest AI message.
2. Click **Resolve Actions**, analyze, select and roll an action.
3. Verify the resolution card appears on the originating message.
4. Start narrative generation manually with your configured Council and preset enabled.
5. Inspect the Council result and the assembled main prompt if necessary. Verify that the mechanical outcome is honored, that an exceptional result has one appropriate additional consequence, and that the narrative does not mention dice or Council metadata.
6. Continue the story and verify that already incorporated outcomes are not repeated. Resolve another action on a newer message and verify that the older resolution block is retired.

For example, if an attempt to open a jammed door receives `no_and`, the required result is failure to open the door. The Council might suggest noise attracting attention, damage to the handle, or a strained wrist. The main model chooses one contextually appropriate complication or develops its own. None of the three suggestions is automatically a story fact.

**Troubleshooting**

| Symptom | Check |
|---|---|
| No Council guidance | Council enabled, assigned member participating, sidecar available, latest user message included, and the stored resolution visible in sidecar context. |
| Macro empty or unresolved | Result variable spelling, successful tool execution, and placement of the preset block after Council output is available. |
| Duplicate guidance | Disable Store in Deliberation for this tool when retrieving it directly through the macro. |
| Old outcomes repeated | Set this tool's historical retention to 0; check whether a newer resolution has retired the old block and whether the Council recognizes already incorporated results. |
| Main model ignores a roll | Confirm the enforcement block is active, its guidance is present in the assembled prompt, and other preset instructions do not contradict mechanical outcome authority. |

For general configuration help, see the [Lumiverse Council tools guide](https://lumiverse.chat/guides/council/council-tools/), [Managing Packs guide](https://lumiverse.chat/guides/packs/managing-packs/), and [Macros Reference](https://lumiverse.chat/guides/presets/macros-reference/).

## Testing

Try a disposable chat first. Check selected-only rolls, probability overrides, manual assessment, reroll history after reload, removal of one and all outcomes, swipe isolation, old cards, and that generation never starts automatically.

Build with Node.js 18+ (no packages needed):

```sh
node build.cjs
node --check dist/backend.js
node --input-type=module --check < dist/frontend.js
node --test tests/*.test.cjs
```

Tests use mocked Spindle APIs. Verify behavior in your own Lumiverse installation after updating. See the [Spindle developer docs](https://github.com/prolix-oc/Lumiverse/tree/main/developer-docs/docs). [MIT license](LICENSE).
