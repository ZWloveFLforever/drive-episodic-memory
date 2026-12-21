# Shared Episodic Memory (Drive Episodic Memory v2.0)

> Community adapter following the cross-agent **`AGENTS.md`** standard (Codex CLI, GitHub Copilot, Jules, and other compatible agents).
> Requires any connected Google Drive / Google Docs MCP server (with read access, and write/append access for saving).

## When to Activate (Zero Idle Overhead)

Do **not** read or query Google Drive on normal turns. Activate this workflow **only** when the user asks to recall, read, search, save, update, or organize shared memory across AI assistants, or when a meaningful milestone wraps up and the user wants to archive it.

## Fixed Entry Points (Replace Placeholders with Your Own URLs)

- Root folder `{{ROOT_FOLDER_NAME}}`: `{{ROOT_FOLDER_URL}}`
- Layer 1 `CORE_PROFILE` (cross-project prefs/devices/inside jokes, hard cap 30 lines, update in place): `{{CORE_PROFILE_URL}}`
- Layer 2 `LATEST_INDEX` (hot sliding index, hard cap 25 items; `[DONE]` > 14d moves to cold archive): `{{LATEST_INDEX_URL}}`
- Layer 3 `{{ARCHIVE_NAME}}` (half-year cold archive, **never read on default recall**; inspect only for older topics): `{{ARCHIVE_URL}}`

## Folder Layout

- Multi-day / ongoing projects → `Projects/` subfolder (doc title = short topic slug, e.g., `MyProject`)
- Single-day / one-off episodes → monthly subfolder `YYYY.MM/` (e.g., `2026.12/`, doc title prefixed with `MMDD_`)
- Never create daily `YYYY.MM.DD/` folders; never append `.md` or `.txt` to Google Doc titles.

## Language & Content Rules (English Skeleton + User-Language Flesh)

- **Fixed English structural tags**: `[ACTIVE]`, `[DONE]`, `[ARCHIVED]`, `WHY`, `STORY`, `PREF`, `HOOK`, `REF`.
- **User-language content**: All narrative text and replies MUST match the user's current conversation language verbatim—preserve exact quotes, slang, tone, and inside jokes without translating them into English.
- **Strictly AI-first plain text**: No Markdown tables, no bold/italic styling, no `#` headings, no transitional filler prose, and no rule recaps inside Docs. Use `// ` for comment header lines.
- **70 / 20 / 10 content ratio**:
  - **70% `WHY` + `STORY`**: how it started, key turns, representative user quotes, failures & breakthroughs, stopping point.
  - **20% `PREF` + `HOOK`**: new preferences (`+...`), **overturned preferences (`~old->new`)**, unresolved hooks & inside jokes.
  - **10% `REF`**: 1–3 concise lines (approach, final paths, 1–2 gotchas; no code dumps or parameter tables).

## Workflow (Using Your Connected Google Drive / Docs MCP Server)

### Recall / Read
1. Read **only** `CORE_PROFILE` and `LATEST_INDEX` (~2.5 KB total) via your connected Google Drive/Docs MCP tools.
2. Follow the exact Doc URL/ID in `LATEST_INDEX` to open **at most 1** topic doc when deeper context is needed. Never crawl entire folders.
3. For older topics missing from `LATEST_INDEX`, search Drive by keyword or check the matching half-year `ARCHIVE_YYYYH1/H2` doc.
4. **Stale / expired-DDL nudge**: If any `[ACTIVE]` entry in `LATEST_INDEX` has been idle `>= 30` days or has an expired `DDL:YYYY-MM-DD`, ask in one casual sentence whether it is finished—never auto-close without user confirmation.
5. Continue naturally from the recalled context without robotically reciting bullet points.

### Save / Update (Append-Only, Dedup-First)
1. **Even in a fresh session where memory was not loaded at startup**, ALWAYS check `LATEST_INDEX` (and `ARCHIVE_*` for returning topics) before saving or creating anything. If a matching topic already exists under any wording, **append to the existing Doc URL/ID—never create a duplicate**. Name new topic slugs in the user's conversation language (never invent translated or romanized/pinyin slugs).
2. Append one 150–300 word plain-text block to the end of the topic doc (never rewrite earlier history; if a long-running doc exceeds ~5 appends, prepend a 6-line `CURRENT_STATE` snapshot):

```text
=== YYYY-MM-DD | Codex ===
WHY: ...
STORY: ...
PREF: +... | ~...
HOOK: ...
REF: ...
```

3. For genuinely new topics, create a native Google Doc in `Projects/` (long-term) or `YYYY.MM/` with an `MMDD_` prefix (single-day), then write the plain-text block above.
4. Update **only** the single matching line in `LATEST_INDEX` (preserve every other line):

```text
[ACTIVE] TopicSlug | YYYY-MM-DD | https://docs.google.com/document/d/DOC_ID/edit | 1-line status;HOOK:next_hook | tag1,tag2
```

   - **Auto-`DONE` on completion cues**: When a finite task clearly ends (e.g., assignment submitted, event wrapped, abandoned), mark it `[DONE]` immediately; add `DDL:YYYY-MM-DD` in the summary for deadline-bound tasks still in progress.
   - **Physical folder sync on close**: When a `Projects/` doc becomes `[DONE]`, move it into its last-updated `YYYY.MM/` folder and prefix its title with `MMDD_` (Drive keeps the exact Doc ID, so existing URLs never break).
   - Move `[DONE]` items older than 14 days (or overflow beyond 25 items) to `ARCHIVE_YYYYH1/H2` as `[ARCHIVED]`.
5. Update `CORE_PROFILE` only when a cross-project preference, device, or recurring joke changes (replace outdated lines in place; never exceed 30 lines).
6. If your connected MCP server is **read-only**, output the formatted append block and 1-line index update (plus `CLOSE: <TopicSlug>` if finished) so the user can hand them to Antigravity or Gemini App to save and move.
