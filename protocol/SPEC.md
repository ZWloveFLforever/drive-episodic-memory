# Drive Episodic Memory Protocol (v2.0 Specification)

## 1. Design Philosophy

Most AI memory tools are built for software engineering facts (architecture decisions, APIs, vector embeddings). **Drive Episodic Memory** is designed for **human-centric continuity across AI surfaces** (desktop agents like Antigravity + mobile/web assistants like Gemini App) with:

- **Zero self-hosted infrastructure**: 100% of your data lives in your own Google Drive as native Google Docs.
- **AI-first, zero human typography**: Google Docs is used as the universal container (because Gemini App's native Workspace Connector searches and edits Google Docs most reliably), while document contents are strictly plain text—no tables, no bolding, no Markdown headings, no filler prose.
- **Bounded startup cost forever**: A 3-layer hard-capped architecture keeps default boot context under **~2.5 KB** even after 3 years and 500+ memories.
- **English skeleton + User-language flesh**: Structural tags are fixed short English tokens so scripts and global templates work everywhere, while all narrative content strictly matches the user's conversation language verbatim (preserving tone, jokes, and quotes without translation drift).

---

## 2. Directory Layout (Hybrid Monthly + Projects)

```text
<ROOT_FOLDER>/
├── CORE_PROFILE          # Layer 1: cross-project persona & prefs (<= 30 lines, ~1 KB)
├── LATEST_INDEX          # Layer 2: hot sliding-window index (<= 25 entries, ~1.5 KB)
├── ARCHIVE_YYYYH1        # Layer 3: half-year cold index (0 tokens on boot)
├── ARCHIVE_YYYYH2        # Layer 3: half-year cold index (0 tokens on boot)
├── Projects/             # Multi-day / ongoing projects (single doc per project)
│   └── <TopicSlug>
└── YYYY.MM/              # Single-day episodes grouped by month (max 12 folders/year)
    └── MMDD_<TopicSlug>
```

**Why native Google Docs instead of `.md` / `.txt`?**
Native Google Docs enjoy first-class indexing, search, and read/write support in Gemini App's Google Workspace Connector, whereas raw `.md` files can suffer inconsistent discovery across clients. Storing plain text *inside* native Google Docs combines 100% Gemini App reliability with zero formatting overhead.

---

## 3. Three-Layer Hard Ceilings

| Layer | Document | Hard Limit | Update Rule | Loaded on Boot? |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `CORE_PROFILE` | `<= 30` non-empty lines | Overwrite outdated lines **in place** | Yes (~1 KB) |
| **2** | `LATEST_INDEX` | `<= 25` entries | Line-level upsert; `[DONE]` > 14d or overflow rolls to Layer 3 | Yes (~1.5 KB) |
| **3** | `ARCHIVE_YYYYH1/H2` | Sharded per half-year | Append/upsert on archival; revive back to Layer 2 if reopened | **No (0 tokens)** |

### Index Line Grammar (Layer 2 & Layer 3)

```text
// FORMAT: [STATUS] SLUG | UPDATED | URL | SUMMARY_AND_HOOK | TAGS
[ACTIVE] TopicSlug | 2026-12-19 | https://docs.google.com/document/d/<DOC_ID>/edit | 1-line status;HOOK:next_hook | tag1,tag2
```

- `STATUS`: `ACTIVE` | `DONE` | `ARCHIVED`
- `URL`: full `https://docs.google.com/document/d/<DOC_ID>/edit` link (provides immutable identity to prevent duplicate docs, clickable access for humans, and direct resolution in Gemini App).
- Comment header lines use `// ` (not `# `) so plain-text writers never trigger Markdown-rejection guards.

---

## 4. Append-Only Episode Block Format

Every session update appends one 150–300 word plain-text block to the end of the topic doc—**never rewriting earlier history**:

```text
=== YYYY-MM-DD | <ClientName> ===
WHY: <trigger, goal, or spark>
STORY: <key turns, exact user quotes, failures & breakthroughs, stopping point>
PREF: +<new preference> | ~<old preference>-><new preference>
HOOK: <unresolved question, next step, or callback joke>
REF: <1-3 lines: high-level approach, final file paths, 1-2 gotchas>
```

### Content Allocation (70 / 20 / 10)
- **70% `WHY` + `STORY`**: Narrative continuity and authentic voice.
- **20% `PREF` + `HOOK`**: Preference evolution (explicit `~old->new` invalidation prevents stale habits!) and open hooks.
- **10% `REF`**: Minimal technical signposts—no code dumps or parameter tables.

### Single-Document Bloat Guard
When a long-running project doc exceeds **~5 appends or ~2,500 words**, prepend a 6-line `CURRENT_STATE` block at the top of the doc (or archive the old log as `<Slug>_Archive_YYYY` and continue in a fresh primary doc).

---

## 5. Lifecycle & Physical Folder Sync

1. **Auto-`DONE` on completion cues**: When a conversation clearly wraps up a finite task (e.g., assignment submitted, event finished, abandoned), clients mark the entry `[DONE]` right away instead of leaving it `[ACTIVE]`. Deadline-bound active tasks may carry `DDL:YYYY-MM-DD` in the summary field.
2. **Stale & expired-DDL check (zero extra API calls)**: On boot, `mem.mjs boot` inspects `LATEST_INDEX` and flags any `[ACTIVE]` entry idle `>= 30` days (`staleActiveDays`) or past its `DDL:YYYY-MM-DD`. Clients gently ask the user once—**never auto-close without confirmation**.
3. **Physical folder sync on close / archival**: Running `mem.mjs close <slug>` (or `save --status DONE`, or `gc` archival) automatically moves any `[DONE]`/`[ARCHIVED]` doc out of `Projects/` into its last-updated `YYYY.MM/` folder and prefixes the filename with `MMDD_`. Because Google Drive preserves the Doc ID across moves and renames, **every link in `LATEST_INDEX` and `ARCHIVE_*` stays 100% valid**. Passing `save --scope project --status ACTIVE` moves a revived doc back into `Projects/`.

## 6. Concurrency & Deduplication Guarantees

1. **Deduplication**: Before creating a new document, normalize the candidate slug (strip `.md`/`.txt`, `MMDD_` prefix, spaces, punctuation, lowercase) and check both `LATEST_INDEX` and `ARCHIVE_*`. Any match appends to the existing `DOC_ID`.
2. **Low-conflict writes**:
   - Topic bodies are strictly **append-only**, so concurrent sessions from two clients add separate timestamped blocks without erasing each other.
   - Index updates re-read `LATEST_INDEX` fresh, mutate only the single matching `DOC_ID` line, and preserve any unrecognized lines written by another client.
3. **Zero-overhead idle rule**: Keep your agent's always-loaded global rule file under ~6 lines (a pure trigger pointing to the on-demand Skill), eliminating background token burn during non-memory chats.
