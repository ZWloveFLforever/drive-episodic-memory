---
name: shared-memory-sync
description: 跨端情景记忆同步助手（基于 Google Drive，与 Gemini App 等多端共享）。当用户要求回忆、读取、搜索、写入或整理共享记忆，或提及过往跨 AI 协作脉络时触发。
---

# Shared Memory Sync (v2.2 · 极省额度脚本版)

优先使用本地零依赖脚本 `scripts/mem.mjs` 完成 1 轮读写，不要反复调用零散的 `gdrive`/`gdocs` 命令。所有固定 ID 缓存在 `config.json`。

## 一键命令

```powershell
# 1. 启动速读：1 条命令拉取 CORE_PROFILE (~1KB) + LATEST_INDEX (~1.5KB)
node "<SKILL_DIR>\scripts\mem.mjs" boot

# 2. 精准只读单篇主题（支持文档 ID 或短名）
node "<SKILL_DIR>\scripts\mem.mjs" read "<短名或文档ID>"

# 3. 跨热索引 + 半年冷目录搜关键词（加 --deep 触发 Drive 全文搜）
node "<SKILL_DIR>\scripts\mem.mjs" search "<关键词>"

# 4. 一键存档（精确+模糊防重名护栏 + 末尾追加纯文本 + 精准更新 1 行索引 + 自动冷归档）
node "<SKILL_DIR>\scripts\mem.mjs" save `
  --slug "<唯一短名>" `
  --status ACTIVE `
  --scope project `
  --summary "<一句话状态;HOOK:未完悬念>" `
  --tags "标签1,标签2" `
  --file "<utf8_entry.txt路径>"
# --scope: project (跨天大项目 -> Projects/) | month (单日事件 -> YYYY.MM/MMDD_短名)
# --status: ACTIVE | DONE
# --doc-id <id>: 直接追加到指定旧文档（保留原规范短名）
# --force-new: 确认是全新独立主题时跳过 POSSIBLE_DUPLICATE 拦截

# 5. 一键结案（标记 DONE/ARCHIVED + 自动把 Projects/ 文档搬回 YYYY.MM/MMDD_短名）
node "<SKILL_DIR>\scripts\mem.mjs" close "<短名或文档ID>" --summary "<结案一句话摘要>"
# 加 --archive 可直接滚入 ARCHIVE_YYYYH1/H2

# 6. 合并重复文档（把重复文档内容追加进主文档，重复文档移入回收站并清理索引）
node "<SKILL_DIR>\scripts\mem.mjs" merge "<重复短名或ID>" --into "<主文档短名或ID>"

# 7. 撤回误建文档（仅移入回收站，绝不永久删除，并删除对应索引行）
node "<SKILL_DIR>\scripts\mem.mjs" drop "<短名或文档ID>"

# 8. 更新核心默契卡 CORE_PROFILE（硬上限 30 行，原地替换）
node "<SKILL_DIR>\scripts\mem.mjs" profile --file "<profile.txt>"
```

## 生命周期规则（防忘结案 + 物理文件夹自动搬家）

- **明确收尾自动标 `[DONE]`**：对话里出现“已提交 / 作业交完 / 结束 / 放弃”等明确结案信号时，`save` 直接传 `--status DONE`（或直接调 `close`）；有明确截止日的短期任务在 `--summary` 里顺手带上 `DDL:YYYY-MM-DD`。
- **超期轻提醒（绝不擅自结案）**：`boot` 会在末尾用 `=== STALE_CHECK ===` 提示超过 30 天未更新或 `DDL:YYYY-MM-DD` 已过期的 `[ACTIVE]` 项目。顺口问用户一句是否结束，确认后再结案。
- **物理文件夹同步**：调用 `close`、`save --status DONE` 或 `gc` 冷归档时，`mem.mjs` 会自动把文档从 `Projects/` 移回其最后更新月份的 `YYYY.MM/` 文件夹并补上 `MMDD_` 前缀（Drive 文档 ID 不变，链接永不断链）。用 `save --scope project --status ACTIVE` 可随时把旧项目挪回 `Projects/`。

## 写入铁律（英文骨架 + 用户母语血肉）

- **零人类排版**：纯文本！严禁 `#` 标题、`**` 加粗、表格和废话过渡句。
- **语言自适应**：固定英文标签（`WHY`/`STORY`/`PREF`/`HOOK`/`REF`、`[ACTIVE]`/`[DONE]`），**所有内容与回复永远跟随用户当前对话语言**，原汁原味保留用户原话、吐槽和老梗。
- **70 / 20 / 10 配比**：
  - **70% `WHY` + `STORY`**：起因、关键来回、代表性原话、翻车与破局转折、收尾状态；
  - **20% `PREF` + `HOOK`**：新增偏好 `+...`、**推翻旧偏好 `~旧->新`**、未解悬念与暗号；
  - **10% `REF`**：1～3 行极简路标（大概做法、产物路径、1～2 条坑点），禁止贴大段代码和参数表。
- **追加块模板（150～300 字，只追加不重写旧历史）**：
  ```text
  WHY: ...
  STORY: ...
  PREF: +... | ~...
  HOOK: ...
  REF: ...
  ```
- **写入前查重与起名铁律**：若当前对话上下文里还没有 `LATEST_INDEX`，**存档前必须先跑 `search` 或 `boot` 对齐老名字**。新主题 `--slug` 一律用用户当前聊天的母语短名（中文聊天用中文短名，严禁硬编拼音/英文 slug）。若 `save` 报 `POSSIBLE_DUPLICATE` 拦截，查看候选列表后二选一：加 `--doc-id <id>` 追加，或加 `--force-new` 确认新建。
- **省额度提醒**：省的是不读旧文档*正文*，不是跳过 `LATEST_INDEX` 目录核对。
