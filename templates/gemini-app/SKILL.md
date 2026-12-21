---
name: shared-memory-sync
description: Cross-AI episodic memory assistant (v2.2 · 3-layer capped + zero-formatting plain text + duplicate guard) using Google Drive (`{{ROOT_FOLDER_NAME}}`). Triggers whenever the user asks to recall, read, search, save, or sync shared memory across AI tools.
---

# shared-memory-sync (v2.2)

Maintain human-centric, cross-AI episodic memory inside the user's Google Drive folder `{{ROOT_FOLDER_NAME}}` (shared with Antigravity or any other AI client). Goal: **minimum tokens, zero human typography overhead, zero duplicate docs, 100% continuity of tone, quotes, preferences, and unresolved hooks**.

## Fixed Entry Points & Folder Layout

- Root folder `{{ROOT_FOLDER_NAME}}`: `{{ROOT_FOLDER_URL}}`
- Layer 1 `CORE_PROFILE` (cross-project preferences/devices/inside jokes, hard cap 30 lines, update in place): `{{CORE_PROFILE_URL}}`
- Layer 2 `LATEST_INDEX` (hot sliding index, hard cap 25 items; `[DONE]` > 14d moves to cold archive): `{{LATEST_INDEX_URL}}`
- Layer 3 `{{ARCHIVE_NAME}}` (half-year cold archive, **NEVER read by default**; search only when recalling older topics): `{{ARCHIVE_URL}}`
- Topic doc placement:
  - Multi-day / ongoing projects -> `Projects/` folder (title = short topic slug, e.g., `MyGame`)
  - Single-day / one-off episodes -> monthly folder `YYYY.MM/` (e.g., `2026.12/`, title prefixed with `MMDD_`)
  - **Never** create daily `YYYY.MM.DD/` folders; **never** append `.md` or `.txt` to Google Doc titles.

## Language & Content Rules (English Skeleton + User-Language Flesh)

- **Fixed English structural tags** (`[ACTIVE]`, `[DONE]`, `[ARCHIVED]`, `WHY`, `STORY`, `PREF`, `HOOK`, `REF`). **All content and replies MUST match the user's current conversation language verbatim**—never translate quotes, slang, or inside jokes into English.
- **Strictly AI-first, zero human formatting**: pure plain text only. **Never** create tables, bold/italic styling, `#` headings, transitional prose fluff, or rule recaps inside docs.
- **70 / 20 / 10 content ratio**:
  - **70% `WHY` + `STORY`**: how it started, key turns, failures & breakthroughs, stopping point; preserve representative user quotes/tone.
  - **20% `PREF` + `HOOK`**: new preferences (`+...`), **overturned preferences (`~old->new`)**, unresolved hooks & inside jokes.
  - **10% `REF`**: 1–3 ultra-short lines (approach, final paths, 1–2 gotchas; never dump code or parameter tables).

## Workflow

### 1. Reading Memory (Token-Minimal)
- **Read Layer 1 + Layer 2 only**: open `CORE_PROFILE` + `LATEST_INDEX` (~2.5 KB total).
- **Open at most 1 topic doc on demand**: follow the exact URL in `LATEST_INDEX` only when deeper context is needed; never browse entire folders.
- **Recalling older memories**: if not in `LATEST_INDEX`, search Google Drive by keyword or inspect the matching half-year `ARCHIVE_YYYYH1/H2` doc.
- Absorb tone and hooks, then continue naturally as a familiar partner—do not robotically recite bullet points.

### 2. Writing & Updating Memory (Append-Only, Dedup-First)
1. **ALWAYS check index before creating (even in a fresh chat)**: Even if memory was not loaded at startup, read `LATEST_INDEX` first (and `ARCHIVE_*` for returning topics) before saving or creating any doc. If a matching topic already exists under any wording, **append to the existing doc URL—never create a duplicate**. Name new topics in the user's conversation language (never invent romanized/pinyin slugs).
   - *If duplicate docs are ever noticed: append the extra doc's content into the primary doc, move the duplicate to Trash (never permanently delete), and delete the extra line in `LATEST_INDEX`.*
2. **Append only (never rewrite past history)**: append a 150–300 word plain-text block at the end of the doc (if a long-running doc exceeds ~5 appends, prepend a 6-line `CURRENT_STATE` snapshot):

```text
=== YYYY-MM-DD | Gemini ===
WHY: ...
STORY: ...
PREF: +... | ~...
HOOK: ...
REF: ...
```

3. **Create only for genuinely new topics**: place in `Projects/` (long-term) or `YYYY.MM/` with `MMDD_` prefix (single-day), then write the plain-text block above.
4. **Update ONLY the single matching line in `LATEST_INDEX` (never overwrite other lines)**:

```text
[ACTIVE] TopicSlug | YYYY-MM-DD | https://docs.google.com/document/d/DOC_ID/edit | 1-line status;HOOK:next_hook | tag1,tag2
```

   - Change `[ACTIVE]` to `[DONE]` when concluded.
   - Move `[DONE]` items older than 14 days (or overflow beyond 25 items) to `ARCHIVE_YYYYH1/H2` with status `[ARCHIVED]`.
   - **Physical folder sync on close**: When a `Projects/` doc becomes `[DONE]`, move it into its last-updated `YYYY.MM/` folder and prefix its title with `MMDD_` (Drive keeps the exact Doc ID, so existing URLs never break).
5. **Update `CORE_PROFILE`** only when a cross-project preference, device, or recurring joke changes (replace outdated lines in place; never exceed 30 lines).

### 3. Lifecycle & Gentle Nudge
- **Auto-`DONE` on completion cues**: When the user clearly finishes or abandons a finite task (e.g., assignment submitted, event wrapped), mark it `[DONE]` on save and add `DDL:YYYY-MM-DD` for deadline-bound tasks still in progress.
- **Stale / expired-DDL check**: After reading `LATEST_INDEX`, if any `[ACTIVE]` item is idle `>= 30` days or past `DDL:YYYY-MM-DD`, ask in one casual sentence whether it is finished—never auto-close without confirmation.
- When a meaningful session reaches a milestone or natural wrap-up and hasn't been logged yet, offer in one casual sentence to sync it to `{{ROOT_FOLDER_NAME}}`. If a key breakthrough depended on an image or screenshot, describe the crucial visual detail in `STORY`.
