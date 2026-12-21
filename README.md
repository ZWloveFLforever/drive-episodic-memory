# Drive Episodic Memory

**English** | [简体中文](./README.zh-CN.md)

**Zero-backend, token-minimal, human-centric episodic memory synced across Antigravity, Gemini App, and any AI—stored 100% in your own Google Drive.**

Most AI memory tools are built like engineering issue trackers (SQLite, vector databases, code architecture logs, hosted MCP servers). **Drive Episodic Memory** solves a different problem: **keeping your tone, inside jokes, evolving preferences, and ongoing stories seamlessly alive across desktop AI agents (Antigravity) and mobile/web AI (Gemini App)**—with **zero self-hosted servers** and **70–85% lower token overhead**.

---

## Architecture

```mermaid
flowchart LR
    AG["Antigravity Agent<br/>(6-line trigger + 1-call mem.mjs)"] -->|dump-body / batch append| GD
    GA["Gemini App (Web & Mobile)<br/>(Native Google Workspace Connector)"] -->|direct URL read / append| GD
    subgraph GD["Your Own Google Drive (Plain-Text Native Google Docs)"]
        L1["Layer 1: CORE_PROFILE<br/>Hard cap: <= 30 lines (~1 KB)"]
        L2["Layer 2: LATEST_INDEX<br/>Hard cap: <= 25 items (~1.5 KB)"]
        L3["Layer 3: ARCHIVE_YYYYH1/H2<br/>Half-year cold index (0 boot tokens)"]
        DOCS["Projects/ & YYYY.MM/<br/>Append-only plain-text episode logs"]
    end
```

---

## Cross-AI Compatibility Matrix

| AI Tool / Surface | Status | Connection | Template | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity** | ✅ Verified | Read + Write + 1-call `mem.mjs` CLI | [`templates/antigravity/`](./templates/antigravity/) | Live-tested with `gdrive` / `gdocs` plugins |
| **Gemini App (Web & Mobile)** | ✅ Verified | Read + Create + Edit | [`templates/gemini-app/`](./templates/gemini-app/) | Live-tested via native Google Workspace connector |
| **Claude Code** | 🧪 Community Adapter | Read + Write via Drive/Docs MCP | [`templates/claude-code/CLAUDE.md`](./templates/claude-code/CLAUDE.md) | Follows official `CLAUDE.md` spec; PRs & test reports welcome |
| **Codex CLI** *(and `AGENTS.md` agents)* | 🧪 Community Adapter | Read + Write via Drive/Docs MCP | [`templates/codex/AGENTS.md`](./templates/codex/AGENTS.md) | Follows open `AGENTS.md` spec; PRs & test reports welcome |
| **Cursor** | 🧪 Community Adapter | Read + Write via Drive/Docs MCP | [`templates/cursor/shared-memory.mdc`](./templates/cursor/shared-memory.mdc) | Follows official `.cursor/rules/*.mdc` frontmatter (`alwaysApply: false`); PRs welcome |
| **ChatGPT & Claude (Web / Mobile)** | 🧪 Community Adapter | Native Drive read + 6-line handoff block | [`templates/web-apps/CUSTOM_INSTRUCTIONS.md`](./templates/web-apps/CUSTOM_INSTRUCTIONS.md) | Works even when native connectors are read-only on existing Docs |

> [!NOTE]
> Adapters marked **Community Adapter** follow each tool's official configuration format, but have **not yet been live-tested by the author**. If you use Claude Code, Codex, Cursor, ChatGPT, or Claude Web with this protocol, feedback and PRs are very welcome!

---

## Why This Protocol? (6 Real-World Flaws Fixed)

| Problem in Naive Drive Memory Setups | How Drive Episodic Memory v2.0 Fixes It |
| :--- | :--- |
| **1. Duplicate "twin" docs** (AI invents slightly different titles or pinyin slugs across chats) | Every index entry binds the immutable **Google Doc URL/ID**. `mem.mjs save` runs exact + fuzzy tag/slug conflict guards (blocks with `POSSIBLE_DUPLICATE` unless `--doc-id` or `--force-new` is passed), backed by one-command `merge` / `drop` cleanup. |
| **2. Heavy token burn on every save** (6–9 tool round-trips re-sending long chat context + rewriting Google Docs tables) | Idle global rule is shrunk to **6 lines** (~0 idle cost). `mem.mjs save` compresses dedup + append + 1-line index update + auto-archive into **1 command** (saving **70–85%** quota). |
| **3. Index bloat after 6+ months** | **3-layer hard ceilings**: `CORE_PROFILE` (`<= 30` lines) + `LATEST_INDEX` (`<= 25` items; `[DONE]` > 14 days auto-rolls into half-year `ARCHIVE_YYYYH1/H2`). Default boot stays under **~2.5 KB forever**. |
| **4. Human typography wastes tokens & breaks edits** | Uses native **Google Docs** as the container (100% reliable in Gemini App Workspace Connector), but contents are **strictly zero-formatting plain text**—no tables, no bolding, no `#` headings, no filler prose. |
| **5. Stale preferences ("AI remembers what I used to like")** | Explicit preference-invalidation syntax (`PREF: +new \| ~old->new`) plus in-place replacement in `CORE_PROFILE`. |
| **6. Multi-language / translation drift** | **English skeleton + User-language flesh**: fixed short English tags (`[ACTIVE]`, `WHY`, `STORY`, `PREF`, `HOOK`, `REF`) while all content & replies stay verbatim in whatever language you chat in (English, Chinese, Japanese, etc.). |
| **7. Finished projects stuck in `Projects/` forever** | **Lifecycle loop**: `mem.mjs boot` flags `[ACTIVE]` entries idle `>= 30` days or past `DDL:YYYY-MM-DD` (0 extra API calls); `mem.mjs close` (and `save --status DONE` / `gc`) flips status and **physically moves** the doc from `Projects/` to `YYYY.MM/MMDD_<slug>` without changing its Doc ID. |

---

## Step-by-Step Quickstart (Pick the Path That Fits You)

### Path A: Zero-CLI — Let Antigravity Install It for You (Recommended)

If you already have **Google Antigravity** with the `gdrive` and `gdocs` plugins signed in, **you don't need to type a single command**. Just copy and send this prompt to Antigravity:

```text
Please install the open-source project drive-episodic-memory (https://github.com/ZWloveFLforever/drive-episodic-memory):
1. Download or clone the repository locally;
2. Run `node cli/mem.mjs init --name "AI_Shared_Memory"` to create the 3-layer memory bank in my Google Drive;
3. Install `scripts/mem.mjs`, `config.json`, and `templates/antigravity/SKILL.md` (with `<SKILL_DIR>` replaced by the real path) into my Antigravity `skills/shared-memory-sync/` folder, and add the 6-line trigger from `templates/antigravity/GEMINI.md` to my global `GEMINI.md`;
4. Run `node cli/mem.mjs render-skill --lang en` and send me the ready-to-paste Gemini App Skill description and instructions.
```

Once Antigravity finishes, finish the **Gemini App** side in 10 seconds:
1. Open **Gemini App** (make sure the Google Workspace extension/connector is enabled) → open **`Skills`**;
2. Click **`Create`** (or edit your existing `shared-memory-sync` skill);
3. Set **Name** to `shared-memory-sync`;
4. Paste the generated **Description** and **Instructions** into the matching boxes → click **`Save`**;
5. **Verify**: start a new Gemini chat and ask: *"Read my latest shared memory (`CORE_PROFILE` and `LATEST_INDEX`)."*

---

### Path B: Manual 5-Minute Setup (ZIP or Git)

#### Prerequisites
- **Node.js 18+** (zero `npm install` needed—100% standard library!)
- **Google Antigravity** with the `gdrive` and `gdocs` plugins signed in
- **Gemini App** with the Google Workspace connector enabled (optional, for cross-device sync)

#### Step 1: Download the Repo (Pick One)
- **No Git (easiest)**: click the green **`<> Code` → `Download ZIP`** button at the top of this page and unzip it anywhere.
- **With Git**:
  ```bash
  git clone https://github.com/ZWloveFLforever/drive-episodic-memory.git
  cd drive-episodic-memory
  ```

#### Step 2: Bootstrap Your Google Drive Memory Bank (1 Command)
```bash
node cli/mem.mjs init --name "AI_Shared_Memory"
```
This automatically creates your root folder, `Projects/`, current month `YYYY.MM/`, `CORE_PROFILE`, `LATEST_INDEX`, and `ARCHIVE_YYYYH1/H2`, and writes your private IDs to `cli/config.json` (already in `.gitignore` so you never leak personal IDs).

#### Step 3: Install into Antigravity
1. Copy `cli/mem.mjs`, `cli/config.json`, and `templates/antigravity/SKILL.md` into your Antigravity skills folder (e.g., `~/.gemini/config/skills/shared-memory-sync/`):
   ```text
   ~/.gemini/config/skills/shared-memory-sync/
   ├── SKILL.md
   ├── config.json
   └── scripts/
       └── mem.mjs
   ```
   *(Update `<SKILL_DIR>` in `SKILL.md` to your actual skill folder path.)*
2. Add the 6-line trigger from [`templates/antigravity/GEMINI.md`](./templates/antigravity/GEMINI.md) to your global `~/.gemini/GEMINI.md`.

#### Step 4: Generate & Paste Your Gemini App Skill (1 Command)
```bash
# English template (or use --lang zh for Chinese)
node cli/mem.mjs render-skill --lang en --out gemini-app-skill.local.md
```
Open **Gemini App → Skills → Create** (or edit your existing `shared-memory-sync` skill), paste the generated description and instructions (already pre-filled with your real Drive links!), and hit **Save**.

Verify both sides:
- Ask Gemini App: *"Read my latest shared memory (`CORE_PROFILE` and `LATEST_INDEX`)."*
- Run in Antigravity: `node cli/mem.mjs boot`

---

### Path C: Gemini-App-Only (No Computer / No Antigravity)

If you only use **Gemini App** on phone or web, skip the CLI completely and set up cross-chat memory in 3 steps:

1. **Create the folders and docs in your Google Drive**:
   - Create a root folder (e.g., `AI_Shared_Memory`) and a `Projects` subfolder inside it;
   - Create 2 blank **Google Docs** inside the root folder: `CORE_PROFILE` and `LATEST_INDEX` (plus optionally a half-year cold index like `ARCHIVE_2026H2`), and copy their URLs.
2. **Fill in the Skill template**:
   - Open [`templates/gemini-app/SKILL.md`](./templates/gemini-app/SKILL.md);
   - Replace `{{ROOT_FOLDER_NAME}}`, `{{ROOT_FOLDER_URL}}`, `{{CORE_PROFILE_URL}}`, `{{LATEST_INDEX_URL}}`, `{{ARCHIVE_NAME}}`, and `{{ARCHIVE_URL}}` with your own folder name and URLs.
3. **Paste into Gemini App**:
   - Open **Gemini App → Skills → Create** (with the Google Workspace connector enabled), name it `shared-memory-sync`, paste the description and instructions, and click **Save**.

---

## FAQ

- **1. Is my memory private? Can the author or anyone else see it?**  
  Yes, 100% private. Everything lives solely inside **your own Google Drive**; nobody else can access it. Your local `cli/config.json` is excluded via `.gitignore` so private IDs are never committed by accident.
- **2. What if I chat in Japanese, Spanish, Chinese, or mixed languages?**  
  It works out of the box. The protocol uses an **English skeleton + user-language flesh**: structural tags stay short fixed English tokens, while every memory entry and reply matches whatever language you naturally speak—preserving exact quotes, slang, and tone.
- **3. Why plain-text Google Docs instead of `.md` files?**  
  Gemini App's Google Workspace connector searches, reads, and edits **native Google Docs** far more reliably than raw `.md` files (which can intermittently fail to surface in search). Storing zero-formatting plain text *inside* native Google Docs gives you 100% Gemini App reliability without wasting typography tokens.

---

## CLI Cheat Sheet (`cli/mem.mjs`)

```bash
node cli/mem.mjs boot                       # 1-call read: CORE_PROFILE + LATEST_INDEX
node cli/mem.mjs read "<slug_or_docId>"     # Read one topic doc cleanly (via dump-body)
node cli/mem.mjs search "<keyword>"         # Search HOT + all half-year ARCHIVE indexes
node cli/mem.mjs search "<keyword>" --deep  # Also run Drive full-text search
node cli/mem.mjs save \
  --slug "MyProject" \
  --status ACTIVE \
  --scope project \
  --summary "Built v1;DDL:2026-12-30;HOOK:test on mobile" \
  --tags "demo,v1" \
  --file entry.txt                          # Dedup guard + append + 1-line index update + auto-archive
  # Optional: --doc-id <id> (append directly) | --force-new (bypass POSSIBLE_DUPLICATE guard)
node cli/mem.mjs close "MyProject"          # Mark DONE & move Projects/ doc -> YYYY.MM/MMDD_MyProject
node cli/mem.mjs merge "dup-slug" --into "MyProject" # Append duplicate, trash duplicate, clean index
node cli/mem.mjs drop "mistaken-slug"       # Move mistaken doc to Drive Trash & remove index line
node cli/mem.mjs profile --file profile.txt # Update CORE_PROFILE (enforces <= 30 lines)
node cli/mem.mjs gc                         # Archive DONE > 14d / overflow > 25 & sync folders
```

---

## Roadmap

- **Next — Standalone Zero-Antigravity MCP Server (`drive-episodic-memory-mcp`)**: Expose `memory_boot`, `memory_read`, `memory_search`, `memory_save`, and `memory_profile` directly over MCP with built-in Google OAuth so **Claude Code, Codex, Cursor, Windsurf, Cline, and Antigravity** can all read/write the same 3-layer Google Drive bank out of the box—no Antigravity CLI dependency required.

## Documentation

- Full Protocol Specification: [English (`protocol/SPEC.md`)](./protocol/SPEC.md) | [简体中文 (`protocol/SPEC.zh-CN.md`)](./protocol/SPEC.zh-CN.md)
- Fictional Example Bank: [`examples/`](./examples/) (sample `CORE_PROFILE`, `LATEST_INDEX`, and multilingual append-only log)
- Verified Templates: [`templates/antigravity/`](./templates/antigravity/) · [`templates/gemini-app/`](./templates/gemini-app/) · starter docs in [`templates/`](./templates/)
- Community Adapters (untested by author): [`claude-code/CLAUDE.md`](./templates/claude-code/CLAUDE.md) · [`codex/AGENTS.md`](./templates/codex/AGENTS.md) · [`cursor/shared-memory.mdc`](./templates/cursor/shared-memory.mdc) · [`web-apps/CUSTOM_INSTRUCTIONS.md`](./templates/web-apps/CUSTOM_INSTRUCTIONS.md)

## Privacy Note

Never commit `cli/config.json` or `*.local.md` files—they contain your private Google Drive folder and document IDs. Both are ignored by default in [`.gitignore`](./.gitignore).

## License

[MIT](./LICENSE)
