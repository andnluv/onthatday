# 그날의 사정 — SillyTavern Extension

**ABO worldbuilding and roleplay state tracking for SillyTavern**

Manage fictional ABO settings for your character (CHAR) and user persona (USER), including cycles, condition, pheromone output, bonding, preferences, pregnancy, and narrative time. The extension works per chat without editing existing character cards.

[한국어 안내](README.md) · [中文说明](README_ZH.md)

## Installation

1. Open **Extension Manager** in SillyTavern.
2. Use **Install Extension** with the public GitHub repository URL provided by the distributor.
3. Refresh SillyTavern after installation.
4. Open **그날의 사정** from the Extensions (wand) menu.

To update an existing installation, use the extension updater and refresh the page. Back up long-running chats before updating.

### Bundled World Info

The release includes `worldinfo/[WI]Geunalui_Sajeong_v1.0.0.json` and a matching rules reference document. You do **not** need to import the JSON separately to use the extension's initial analysis and state tracking. Import it through SillyTavern's World Info interface only if you want the lorebook entries enabled separately.

Check for duplicate active entries if you have already imported the same World Info.

## Features

- **Initial setup and preference analysis:** Review, select, and edit suggested ABO attributes and preference entries based on character cards and user personas. Clear individual manual locks or reset either or both profiles without deleting RP event history.
- **Condition tracking:** Track individual condition and pheromone output values and update them from supported narrative events.
- **Cycle tracking:** Manage heat, rut, and menstruation stages and their narrative-time forecasts. An explicitly ongoing period in the opening is reflected, and start/end events can be recorded manually from the Cycle tab.
- **Medication and pregnancy:** Track fictional suppressants, inducers, contraception, pregnancy-risk events, and pregnancy state, with a pregnancy-display privacy option.
- **Bonding and relationships:** Track marks, relationship effects, separation stress, and changes with configurable bond rules.
- **Preferences and scenes:** Manage preferences, dislikes, and boundaries. The current-scene view focuses on CHAR, with verified USER scene details available separately.
- **Past chat reanalysis:** Recheck past messages for events and elapsed time, preview the results, and apply selected records.
- **Optional Korean display processing:** Translate or refine user-facing labels and descriptions using selectable processing modes.
- **NPC tracking:** Select NPCs and maintain separate records for the active tracking target. NPC candidates are found in the character's embedded and linked World Info, or added manually.
- **Simultaneous multi-NPC tracking:** For single-card multi-character bots, track USER's relationships with up to 4 NPCs at once. Each reply is analyzed once for everyone present in the scene; NPCs outside the scene are passed to the next RP turn as a one-line summary. The Status tab shows one summary row per person plus a USER-centred relationship table; the Cycle, Pregnancy, Preferences and Scene tabs have a person filter (everyone/one person). NPC-to-NPC relationships are not recorded.

## Getting started

1. Open a roleplay chat and launch **그날의 사정**.
2. Confirm CHAR, USER, or the NPC being tracked, then set ABO attributes.
3. Review and edit initial suggestions before applying them.
4. Continue roleplaying and check the status, cycle, preference, and scene views.
5. For an existing chat, use past-chat state reanalysis or narrative-time synchronization as needed.

### Tracking several NPCs in a multi-character bot

1. On the Status tab, choose **다인 봇** (multi-character bot), then **동시 추적으로 전환** (switch to simultaneous tracking). Until you do, only one NPC is tracked as before. Separate per-NPC records are merged on switching; the originals are kept as a backup.
2. In **명단 관리** (roster), find candidates with **1차 · NPC 찾기** or add people manually (up to 4). Adding alternative names (Hanzi, romanized names, nicknames) improves scene-presence detection.
3. In the Initial setup tab, pick one NPC at a time to get profile suggestions together with USER.
4. Each reply is then analyzed for everyone present. **일반 캐릭터** returns to single-character tracking at any time; **다인 봇** brings the roster back.

## Important notes

- With reasoning (thinking) models, raise **사건 분석 최소 출력 토큰** (minimum analysis output tokens) in Settings; 6000–8000 is recommended for simultaneous multi-NPC tracking.
- AI analysis, historical reanalysis, and optional translation/postprocessing may require additional model/API calls and incur fees.
- AI suggestions and extracted events may be inaccurate. Review results before applying them.
- USER actions are not inferred solely from character narration. Some USER scene fields may therefore remain unavailable.
- Narrative time is not inferred from message counts alone; ambiguous time passage may need manual confirmation.
- Medication, reproductive, and pregnancy calculations are **fictional ABO roleplay mechanics**, not real medical guidance.

## License

- Non-commercial personal use only; commercial use is prohibited.
- Modifications for personal use are allowed; publishing one requires the author's permission and must credit the original author (andnluv) and link the source.
- Redistributing the original or a modified version requires the author's prior permission.
- See [LICENSE](LICENSE) for details.

## Changelog

- **v1.3.1:** Fixes. The setup analysis retries again after a malformed reply. Records survive deleting an earlier message or editing a message (re-analyze the message if its content changed). A response that arrives during an analysis is analyzed afterwards instead of being skipped. Time sync now takes effect in simultaneous tracking and lists plans such as "see you in three days" as unconfirmed instead of elapsed time. A new pregnancy is possible after one has ended, and a recorded ovulation applies to its own cycle only; **existing chats are recalculated on this basis, so their current state may change.** Story time is kept when the persona changes in simultaneous tracking, and text being typed is no longer lost when the panel refreshes. Tab names and small notes stay readable when the panel and SillyTavern use themes of different brightness.
- **v1.3.0:** Simplified Chinese support. The **표시 언어 · 显示语言** setting switches both the interface and the output language of AI analysis, display-name cleanup and post-processing, and Chinese chats are now recognised for time skips, heat/rut, bonding and menstruation. Existing users stay on Korean with no change.
- **v1.2.0:** Redesigned interface: tabs across the top, rose/mint palette in light and dark themes, person tiles with condition and pheromone values on the Status tab, time/sync/reanalysis tools grouped in a '기록 관리' (record tools) drawer, and a single filled primary button per area.
- **v1.1.0:** Simultaneous tracking of up to 4 NPCs in multi-character bots, per-person summary rows and a USER-centred relationship table on the Status tab, per-tab person filter, broader NPC discovery (`# Name` / `등장인물 - Name` profile entries, `Name: age / sex` roster lines, `[NPC] Name — tagline` lines) with fewer false hits from guideline, template and attribute entries, and a fixed window height on wide screens.

For more detailed World Info rules, see `worldinfo/[WI]Geunalui_Sajeong_v1.0.0.md`.
