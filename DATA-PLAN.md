# Data Plan

## Context provenance
- `受眾是中學生，我希望喺佢哋返學搭車嘅碎片時間，可以有個空間使用` (prior user statement; mobile-first commute sessions are the core loop)
- `之後我會將呢一個空間變成開源專案，所以我希望可以應用到喺任何學生度，使用者安裝嘅時候，會問佢一啲乜問題去產生呢一個空間` (prior user statement; first-run personalisation questionnaire, subject-extensible schema)
- `架構支援所有科目，但第一版只做英文` + `15 分鐘至 30 分鐘` + `解釋語言可以俾使用者選擇` + `社交競賽係核心賣點，要有多啲社交競賽嘅遊戲` + `公平性係應該所有人做同一組題` + `係要連線使用嘅，因為要用到 Muse 去做` + `個名用 Quizlingo，而家整第一版` (prior user statements; confirmed v1 spec)
- `現時未有資料來源` (prior user statement; v1 ships an original built-in English question bank authored for this space — no textbook or DSE paper text copied — plus user-uploaded private materials and AI-generated questions)

## Tested sources
### ctx.inference (AI question generation + writing grading)
**Used by**: `generateQuestions`, `gradeWriting` actions
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-inference.ts` (schema-constrained completion asking for one original MCQ)
**Sample output**: `{"prompt":"Because of Typhoon Signal No. 8, the school put off the inter-house basketball final...","options":[4 options],"answerIndex":1,"explanation":"'Put off' means to postpone..."}`
**Processing**: Generated questions are validated against the zod schema, stored in the `questions` table with source `ai`, and merged with the built-in bank. Writing/short-answer grading returns score + feedback in the user's chosen explanation language. Failures surface as an in-page notice; the built-in bank keeps every mode playable without inference.

### Bundled speech tool (listening exercises)
**Used by**: built-in listening questions (fixed scripts recorded at build time, shipped as owned mp3 assets under `client/src/assets/`, played via `<audio>`)
**Test command**: `/opt/hatch/bin/tts speak --output /tmp/quizlingo-probe.mp3 --text-stdin` with stdin `The library will close at six o'clock this evening.`
**Sample output**: `{"ok":true,"bytes":72548,"path":"/tmp/quizlingo-probe.mp3"}`
**Processing**: One recording per listening script, English, default voice; transcript revealed only after answering. AI-generated listening items (runtime text) show the script as a reading-style prompt instead of pretending to have audio.

## Long-term data behavior
- **Refresh policy**: No external feed; nothing to refresh on a schedule. All state changes come from the user, connected friends, or the owner's Muse via actions; every write calls `ctx.invalidateQueries()` so shared viewers stay current.
- **Growth**: Attempts, sessions, mistakes, materials, challenges and entries accumulate; question bank grows via AI generation and assistant-added questions. Built-in bank lives in server code (not seed rows) so it ships with the open-source template.
- **Ordering**: Mistake review queue ordered by due date then wrong count; leaderboard by score then duration; materials newest first.
- **Time semantics**: Streaks and daily challenge use the viewer's local calendar date passed from the client; stored timestamps are instants rendered viewer-local. Exam date is a plain date.

## Rejected approaches
- **Tried**: Seeding the question bank as migration rows.
  **Why rejected**: Migrations create structure, not content; a code-resident bank also travels with the open-source template and can be extended per subject.
- **Tried**: Browser `speechSynthesis` for listening.
  **Why rejected**: Listening scripts are fixed at build time, so they are recorded with the bundled speech tool and shipped as owned assets per the spoken-audio playbook.
- **Tried**: Copying past-paper/DSE items for realism.
  **Why rejected**: Copyright; v1 uses original items in past-paper style, clearly labelled as practice in that style, not real papers.

## Game layer (v2)
- `將成套遊戲化元素加入 Quizlingo` (prior user statement; full gamification spec confirmed in follow-up: account/skill levels + weekly league, titles by rarity, item backpack, daily missions + reward chest with published odds and 10-chest pity, limited-time events, adventure map with boss stages, knowledge-card collection + badge wall, social additions — team boss, ambush/revenge, improvement board, class league, friend streaks — instant feedback with combo/sound/vibration/comeback questions, adaptive flow difficulty)
- Catalogs and pure rules live in `server/src/game.ts`; state in `inventory`, `unlocks`, `mission_claims`, `chest_opens` plus game columns on `profiles` (migration 0003). Mission progress, skill XP/levels, league standings and improvement board are derived from attempts/sessions, not stored counters.
- Coins are earned only by playing; the chest and shop never accept real money, odds are shown in the UI, and items never affect challenge scoring (same set, same rules for every entrant). Streaks pause instead of resetting; shields cover missed days. Mascot 小Q is an original book sprite, not copied from any existing app.

## Adventure map artwork (v3)
- `關於冒險地圖，我想你再優化，去生成一張卡通嘅地圖，真係似足一個遊戲嘅地圖樣` (prior user statement)
- Original cartoon fantasy map illustration generated at build time with `media.image_gen` (1024×1792, no baked-in text/labels, not copied from any game), saved as owned asset `client/src/assets/adventure-map.webp`. Zone names, stars and lock/current/cleared states are UI overlays pinned to the painted path; the dashed footprint trail is an SVG overlay. Image load failure falls back to a painted-gradient background with nodes still tappable.

## Adventure map expansion: 12 chapters + boss battles (v5)
- `每個關卡都要有唔同嘅 boss 角色，冒險地圖要幫我諗更加多嘅章節` + follow-up spec (prior user statements; 12 chapters shallow-to-deep across the six skills, each with an original boss: name, one-line personality, weakness skill, HP; correct answers damage the boss, combo crits, wrong answers cost a heart but never punish progress; first clear pays a boss chest of coins + title fragment + knowledge card; locked bosses are silhouettes)
- Chapters: 1 詞彙森林·古樹守衛， 2 文法城堡·時態騎士， 3 閱讀海港·迷霧船長， 4 聆聽電台·雜音DJ, 5 作文工房·墨水魔像， 6 綜合峽谷·雙頭巨魔， 7 同義詞沼澤·變色蜥蜴王， 8 句子迷宮·標點蜘蛛后， 9 推理圖書館·謎語貓頭鷹， 10 速度車站·快嘴鸚鵡， 11 議論競技場·辯論獅王， 12 DSE終極塔·終極考官魔王 (all-skills final). Catalog + battle rules in `server/src/game.ts` (`ZONES`, `simulateBossBattle`); the server replays graded answers to decide win/stars, client mirrors the damage formula for live HP.
- Boss portraits: 12 original cartoon characters generated at build time with `media.image_gen` as three 2×2 sheets in one unified chibi style (no text, not copied from any game), cropped to owned 512×512 assets `client/src/assets/boss-<zone>.webp`. Map reuses the v3 illustrated artwork in two scrolling segments （基礎篇/進階篇， second mirrored + dusk-tinted) with boss avatars pinned on the winding trail.
- Progress preservation: original six zone ids/skills unchanged; legacy boss sessions (note = skill, ≥70%) map to their original zone's clear/stars, legacy zone unlocks still apply, and new clears/stars/rewards persist as `unlocks` rows (boss-clear / boss-stars / boss-reward) — no migration, nothing reset. Chapter unlock = previous boss cleared (enforced in `startSession`), shown in the UI with the exact condition.
