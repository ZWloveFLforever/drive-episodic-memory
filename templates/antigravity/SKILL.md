---
name: shared-memory-sync
description: Cross-AI episodic memory sync via Google Drive (shared with Gemini App and other AI clients). Trigger whenever the user asks to recall, read, search, save, update, or organize shared memory or references past cross-AI sessions.
---

# Shared Memory Sync (v2.2 · Token-Minimal CLI)

Use the local zero-dependency script `scripts/mem.mjs` instead of multi-step raw `gdrive`/`gdocs` loops. All Drive/Doc IDs are cached in `config.json`.

## Commands (1-Call Operations)

```bash
# 1. Boot: load CORE_PROFILE (~1KB) + LATEST_INDEX (~1.5KB) in 1 call
node <SKILL_DIR>/scripts/mem.mjs boot

# 2. Read a single topic doc (by doc ID or slug)
node <SKILL_DIR>/scripts/mem.mjs read "<slug_or_docId>"

# 3. Search across HOT index + all ARCHIVE_YYYYH1/H2 cold indexes (add --deep for Drive full-text)
node <SKILL_DIR>/scripts/mem.mjs search "<keyword>"

# 4. Save (exact + fuzzy duplicate guard + append-only plain text + 1-line index update + auto-archive)
node <SKILL_DIR>/scripts/mem.mjs save \
  --slug "<short_topic_name>" \
  --status ACTIVE \
  --scope project \
  --summary "<1-line status;HOOK:next_hook>" \
  --tags "tag1,tag2" \
  --file "<path_to_utf8_entry.txt>"
# --scope: project (multi-day -> Projects/) | month (single-day -> YYYY.MM/MMDD_slug)
# --status: ACTIVE | DONE
# --doc-id <id>: append directly to an existing doc (canonical slug is preserved)
# --force-new: bypass POSSIBLE_DUPLICATE conflict guard when confirmed brand-new

# 5. Close a finished project (marks DONE/ARCHIVED + moves Projects/ doc -> YYYY.MM/MMDD_<slug>)
node <SKILL_DIR>/scripts/mem.mjs close "<slug_or_docId>" --summary "<final 1-line summary>"
# add --archive to move straight to ARCHIVE_YYYYH1/H2

# 6. Merge a duplicate doc into the primary doc (appends body, moves duplicate to Trash, cleans index)
node <SKILL_DIR>/scripts/mem.mjs merge "<dup_slug_or_docId>" --into "<target_slug_or_docId>"

# 7. Drop a mistakenly created doc (moves to Trash — never permanently deletes — and removes index line)
node <SKILL_DIR>/scripts/mem.mjs drop "<slug_or_docId>"

# 8. Update CORE_PROFILE (hard ceiling <= 30 non-empty lines; replace in place)
node <SKILL_DIR>/scripts/mem.mjs profile --file "<profile.txt>"
```

## Lifecycle Rules (Auto-Close Signals + Physical Folder Sync)

- **Auto-`DONE` on completion cues**: When a conversation clearly concludes a finite task (e.g., assignment submitted, event finished, abandoned), pass `--status DONE` to `save` (or run `close`) automatically—do not leave it `[ACTIVE]`. For deadline-bound tasks, include `DDL:YYYY-MM-DD` in `--summary`.
- **Stale / expired-DDL nudge**: `boot` flags any `[ACTIVE]` entry idle `>= 30` days or past its `DDL:YYYY-MM-DD` under `=== STALE_CHECK ===`. Ask the user in one casual sentence whether those are finished—**never auto-close without confirmation**.
- **Physical folder sync**: On `close`, `save --status DONE`, or `gc` archival, `mem.mjs` automatically moves the doc out of `Projects/` into its last-updated `YYYY.MM/` folder and prefixes `MMDD_` (Google Drive keeps the exact Doc ID, so URLs never break). Passing `save --scope project --status ACTIVE` revives a doc back into `Projects/`.

## Content Protocol (English Skeleton + User-Language Flesh)

- **Zero human formatting**: plain text ONLY. Never write Markdown headings (`#`), bold (`**`), tables, or prose fluff.
- **Language rule**: Fixed English tags (`WHY`, `STORY`, `PREF`, `HOOK`, `REF`, `[ACTIVE]`, `[DONE]`); all content and replies MUST match the user's current conversation language verbatim (never translate their quotes or jokes into English).
- **Content ratio (strict)**:
  - **70% `WHY` + `STORY`**: how it started, key back-and-forth, user's exact quotes/tone, failures & breakthroughs, stopping point.
  - **20% `PREF` + `HOOK`**: preferences/pet peeves (`+new`, `~old->new` when overturned!) and unresolved hooks/inside jokes.
  - **10% `REF`**: 1–3 concise lines (approach, final paths, 1–2 gotchas; no code dumps or parameter tables).
- **Entry template (`entry.txt`, 150–300 words, append-only)**:
  ```text
  WHY: ...
  STORY: ...
  PREF: +... | ~...
  HOOK: ...
  REF: ...
  ```
- **Long doc guard**: if a topic doc exceeds ~5 appends or ~2500 words, add a 6-line `CURRENT_STATE` snapshot at top or archive old history.
- **Dedup & slug naming before `save`**: If `LATEST_INDEX` is not already in the current conversation context, ALWAYS run `search "<keyword>"` (or `boot`) before `save` to reuse the existing `slug`/`--doc-id`. Name new `--slug` values in the user's conversation language (never invent romanized/pinyin slugs). If `save` exits with `POSSIBLE_DUPLICATE`, inspect the candidates and re-run with `--doc-id <id>` (append) or `--force-new` (confirmed new topic).
- **Quota tip**: Skip calling `read` on an existing topic doc *body* before `save` unless past context is needed—only verify `LATEST_INDEX` via `boot`/`search`.
