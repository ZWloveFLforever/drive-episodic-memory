# Drive Episodic Memory（跨 AI 共享情景记忆协议 v2.2）

[English](./README.md) | **简体中文**

**零自建服务器、极省 token、100% 数据存在你自己 Google Drive 里的跨 AI 共享情景记忆方案——无缝打通 Antigravity、Gemini App（网页/手机端）及任意 AI 助手。**

市面上大多数 AI 记忆工具都是给写代码准备的（SQLite、向量数据库、架构清单、自建 MCP 服务端）。**Drive Episodic Memory** 解决的是另一个痛点：**留住你和 AI 之间的聊天体感、代表性原话、老梗暗号与偏好演变**——不用买服务器、不用折腾数据库，且相比朴素读写方案节省 **70%～85%** 额度。

---

## 架构一览

```mermaid
flowchart LR
    AG["Antigravity 本地代理<br/>（6行极简开关 + 1轮 mem.mjs 脚本）"] -->|dump-body 读取 / batch 追加| GD
    GA["Gemini App（网页 & 手机端）<br/>（原生 Google Workspace 扩展）"] -->|直达链接读写 / 末尾追加| GD
    subgraph GD["你自己的 Google Drive（纯文本原生 Google Docs）"]
        L1["第 1 层：CORE_PROFILE<br/>核心默契卡（硬上限 30 行 / ~1KB）"]
        L2["第 2 层：LATEST_INDEX<br/>近期热索引（硬上限 25 条 / ~1.5KB）"]
        L3["第 3 层：ARCHIVE_YYYYH1/H2<br/>半年分册冷目录（开聊 0 读取）"]
        DOCS["Projects/ 与 YYYY.MM/<br/>只追加纯文本事件日志"]
    end
```

---

## 多端 AI 兼容矩阵

| AI 工具 / 端 | 状态 | 连接方式 | 模板位置 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity** | ✅ 已实测 | 读写全通 + 1 轮 `mem.mjs` 脚本 | [`templates/antigravity/`](./templates/antigravity/) | 已实机跑通 `gdrive` / `gdocs` 插件 |
| **Gemini App（网页 & 手机）** | ✅ 已实测 | 读 + 新建 + 改旧文档全通 | [`templates/gemini-app/`](./templates/gemini-app/) | 已实机跑通原生 Google Workspace 扩展 |
| **Claude Code** | 🧪 社区适配模板 | 需接任意 Google Drive/Docs MCP | [`templates/claude-code/CLAUDE.md`](./templates/claude-code/CLAUDE.md) | 严格按官方 `CLAUDE.md` 规范编写，欢迎实测反馈与 PR |
| **Codex CLI** *(及兼容 `AGENTS.md` 的代理)* | 🧪 社区适配模板 | 需接任意 Google Drive/Docs MCP | [`templates/codex/AGENTS.md`](./templates/codex/AGENTS.md) | 严格按通用 `AGENTS.md` 规范编写，欢迎实测反馈与 PR |
| **Cursor** | 🧪 社区适配模板 | 需接任意 Google Drive/Docs MCP | [`templates/cursor/shared-memory.mdc`](./templates/cursor/shared-memory.mdc) | 严格按 `.cursor/rules/*.mdc` 规范（`alwaysApply: false`），欢迎实测与 PR |
| **ChatGPT & Claude（网页 & 手机）** | 🧪 社区适配模板 | 原生 Drive 秒读 + 6 行交接块写回 | [`templates/web-apps/CUSTOM_INSTRUCTIONS.md`](./templates/web-apps/CUSTOM_INSTRUCTIONS.md) | 适配原生连接器对已有旧文档只读/受限的情况 |

> [!NOTE]
> 标为 **社区适配模板** 的条目严格遵循了各工具的官方配置格式，但**作者手上暂未订阅对应工具，尚未亲自实机验证**。如果你正在用 Claude Code、Codex、Cursor、ChatGPT 或 Claude 网页端，非常欢迎提交 Issue 反馈实测结果或发起 PR！

---

## 为什么做这套 v2.0？（一口气治好 6 个真实痛点）

| 常见 Drive 记忆方案的痛点 | 本项目 v2.0 的根治方案 |
| :--- | :--- |
| **1. 容易建出“双胞胎文档”**（换个窗口 AI 自由起名或编拼音，同一件事存成两篇） | 目录每行**绑死完整 Google Docs 链接/ID**；脚本 `save` 内置精确去重 + 模糊标签/标题防撞车拦截（疑似重复直接拒建报 `POSSIBLE_DUPLICATE`，需传 `--doc-id` 或 `--force-new`），并配 `merge` / `drop` 一键善后。 |
| **2. 每次写记忆巨费额度**（长对话末尾跑 6～9 轮工具反复重吞上下文 + 改 Google Docs 表格易报错重试） | 全局规则瘦身为 **6 行小开关**（平时聊天几乎 0 负担）；`mem.mjs save` 将查重 + 追加 + 改索引 1 行 + 自动归档压缩成 **1 条命令**，实测省 **70%～85%** 额度。 |
| **3. 聊半年后目录爆炸，AI 看不过来** | **三层硬封顶**：`CORE_PROFILE`（≤30 行）+ `LATEST_INDEX`（≤25 条，`[DONE]` 超 14 天自动滚入半年分册 `ARCHIVE_YYYYH1/H2`）。用三年开聊也永远只读 **~2.5 KB**。 |
| **4. 排版给人类看白烧 token 且难改** | 外壳保留原生 **Google Docs**（确保 Gemini App 的 Workspace Connector 搜读最稳），但内容**彻底零排版纯文本**——无表格、无粗体、无 `#` 标题装饰、无废话过渡句。 |
| **5. AI 死记老黄历（偏好改了还按旧的聊）** | 强制写入偏好覆写语法（`PREF: +新偏好 \| ~旧偏好->新偏好`），跨项目偏好在 `CORE_PROFILE` 原地替换。 |
| **6. 开源多语言与中英串味** | **英文极简骨架 + 用户母语血肉**：固定极短英文标签（`[ACTIVE]`、`WHY`、`STORY`、`PREF`、`HOOK`、`REF`），正文与回复永远原汁原味跟随用户当前聊天语言，零翻译腔、全球通用。 |
| **7. 做完的短期项目永远赖在 `Projects/` 里** | **自动生命周期闭环**：`mem.mjs boot` 本地检测超 30 天未更新或 `DDL:YYYY-MM-DD` 过期的 `[ACTIVE]` 项轻声提醒；`mem.mjs close`（及 `save --status DONE` / `gc`）自动改状态并**物理搬家**回 `YYYY.MM/MMDD_短名`（文档 ID 不变，链接不断）。 |

---

## 保姆级上手教程（选最适合你的 1 种）

### 方式一：最省心 · 零命令行，直接让 Antigravity 帮你装（强烈推荐）

如果你已经装好了 **Google Antigravity** 并登录了 `gdrive` / `gdocs` 插件，**一行命令都不用自己敲**，直接复制下面这段话发给 Antigravity：

```text
请帮我安装开源项目 drive-episodic-memory（仓库地址：https://github.com/ZWloveFLforever/drive-episodic-memory）：
1. 把项目下载/克隆到本地；
2. 帮我运行 node cli/mem.mjs init --name "AI_Shared_Memory"，在我的 Google Drive 自动建好三层记忆库；
3. 把 scripts/mem.mjs、config.json 和 templates/antigravity/SKILL.zh-CN.md（改名为 SKILL.md，并替换好实际 <SKILL_DIR> 路径）装进我的 Antigravity skills/shared-memory-sync/ 目录，再把 templates/antigravity/GEMINI.zh-CN.md 的 6 行触发规则写进我的全局 GEMINI.md；
4. 运行 node cli/mem.mjs render-skill --lang zh，直接把生成好的 Gemini App Skill「说明」和「指令」发给我，我复制粘贴过去就行。
```

等 Antigravity 吐出结果后，你只需要在 **Gemini App** 里动动鼠标完成最后 10 秒：
1. 打开 **Gemini App**（确认已开启 Google Workspace 关联应用）→ 点顶部或侧边栏的 **`Skill`**；
2. 点 **`创建`**（如果以前建过，直接点开原有的 `shared-memory-sync` 编辑）；
3. **「名称」**填：`shared-memory-sync`；
4. 把 Antigravity 生成的 **「说明」** 和 **「指令」** 分别全选粘贴进对应输入框 → 点右上角 **`保存`**；
5. **验货**：新开一个 Gemini 对话，发一句：**“帮我读一下最新记忆（CORE_PROFILE 和 LATEST_INDEX）。”** 能准确读出来就大功告成！

---

### 方式二：手动 5 分钟安装（不会 Git 也能装）

#### 准备工作
- 已安装 **Node.js 18+**（零第三方依赖，无需 `npm install`）
- **Google Antigravity** 已登录 `gdrive` 和 `gdocs` 插件
- **Gemini App** 已开启 Google Workspace 关联应用（可选，用于手机/网页端互通）

#### 第 1 步：下载项目（二选一）
- **不会 Git（最简单）**：点本页面右上角绿色按钮 **`<> Code` → `Download ZIP`**，下载后当普通压缩包解压到本地文件夹。
- **会用 Git**：
  ```bash
  git clone https://github.com/ZWloveFLforever/drive-episodic-memory.git
  cd drive-episodic-memory
  ```

#### 第 2 步：一键初始化 Google Drive 记忆库（1 条命令）
```bash
node cli/mem.mjs init --name "AI_Shared_Memory"
```
脚本会自动在你的 Google Drive 创建根目录、`Projects/`、当月文件夹 `YYYY.MM/` 以及 `CORE_PROFILE`、`LATEST_INDEX`、`ARCHIVE_YYYYH1/H2`，并把你的私有 ID 写入本地 `cli/config.json`（已加入 `.gitignore`，不会误传泄露）。

#### 第 3 步：装进 Antigravity
1. 把 `cli/mem.mjs`、`cli/config.json` 和 `templates/antigravity/SKILL.zh-CN.md`（改名为 `SKILL.md`）放进你的 Antigravity Skill 目录（如 `~/.gemini/config/skills/shared-memory-sync/`）：
   ```text
   ~/.gemini/config/skills/shared-memory-sync/
   ├── SKILL.md
   ├── config.json
   └── scripts/
       └── mem.mjs
   ```
   *（把 `SKILL.md` 里的 `<SKILL_DIR>` 换成你的实际路径。）*
2. 把 [`templates/antigravity/GEMINI.zh-CN.md`](./templates/antigravity/GEMINI.zh-CN.md) 里的 6 行触发规则加进你的全局 `~/.gemini/GEMINI.md`。

#### 第 4 步：一键生成 Gemini App 专属 Skill 并粘贴验货
```bash
node cli/mem.mjs render-skill --lang zh --out gemini-app-skill.local.md
```
打开 **Gemini App → `Skill` → `创建`**（或编辑现有技能），把 `gemini-app-skill.local.md` 里自动填好你真实 Drive 链接的 **「说明」** 和 **「指令」** 复制粘贴进去，点 **`保存`**。

最后验货：
- 在 Gemini App 里问一句：**“帮我读一下最新记忆（CORE_PROFILE 和 LATEST_INDEX）。”**
- 在 Antigravity 终端里跑一句：`node cli/mem.mjs boot`

---

### 方式三：纯 Gemini App 零代码版（不用电脑 / 不装 Antigravity）

如果你平时只用手机或网页版 **Gemini App**，完全可以跳过命令行，3 步直接用上同款跨对话记忆：

1. **在自己的 Google Drive 建好基础目录**：
   - 新建一个总文件夹（例如 `AI_Shared_Memory`），在里面新建一个 `Projects` 子文件夹；
   - 在总文件夹里新建 2 个空白的 **Google 文档**：分别命名为 `CORE_PROFILE` 和 `LATEST_INDEX`（可选再建一个当期半年冷目录 `ARCHIVE_2026H2`），分别记下这几个文件夹/文档的分享链接。
2. **填进 Skill 模板**：
   - 打开本仓库的 [`templates/gemini-app/SKILL.zh-CN.md`](./templates/gemini-app/SKILL.zh-CN.md)；
   - 把里面的 `{{ROOT_FOLDER_NAME}}`、`{{ROOT_FOLDER_URL}}`、`{{CORE_PROFILE_URL}}`、`{{LATEST_INDEX_URL}}`、`{{ARCHIVE_NAME}}`、`{{ARCHIVE_URL}}` 替换成你自己的文件夹名和链接。
3. **粘贴进 Gemini App**：
   - 打开 **Gemini App → `Skill` → `创建`**（确保已开启 Google Workspace 关联应用），名称填 `shared-memory-sync`，贴好说明和指令后点 **`保存`** 即可开始跨对话无缝续聊！

---

## 常见问题（FAQ）

- **1. 我的记忆隐私安全吗？作者看得到吗？**  
  完全安全。所有记忆 100% 存在**你自己个人的 Google Drive** 里，作者和其他任何人都完全看不到；你本地的 `cli/config.json` 也默认被 `.gitignore` 排除，不会意外泄露文档 ID。
- **2. 我平时聊英语 / 日语 / 其他语言，需要自己改模板吗？**  
  不需要。协议采用**「极简英文骨架 + 母语血肉」**设计——标签固定用简短英文，但正文内容与回复永远自动跟随你当前聊天的语言，原汁原味保住你的原话、吐槽和老梗。
- **3. 为什么不直接存 `.md` 文件，而要用纯文本的 Google Docs？**  
  因为 Gemini App 的 Google Workspace 关联应用对**原生 Google Docs** 的搜索、读取和编辑最稳定（纯 `.md` 文件偶尔会出现搜不到或读不全的情况）。把纯文本直接放进原生 Google Docs 里，既能保证 Gemini App 100% 稳读稳写，又不会浪费排版 token。

---

## 常用命令速查（`cli/mem.mjs`）

```bash
node cli/mem.mjs boot                       # 1 轮拉齐 CORE_PROFILE + LATEST_INDEX
node cli/mem.mjs read "<短名或文档ID>"        # 精准读单篇记忆（走 dump-body 零转义噪声）
node cli/mem.mjs search "<关键词>"           # 跨热索引 + 全部半年冷目录搜关键词
node cli/mem.mjs search "<关键词>" --deep    # 同时触发 Google Drive 全文搜索
node cli/mem.mjs save \
  --slug "我的项目" \
  --status ACTIVE \
  --scope project \
  --summary "完成v1;DDL:2026-12-30;HOOK:下一步待测" \
  --tags "标签1,标签2" \
  --file entry.txt                          # 防重名护栏+末尾追加+更新索引+自动冷归档
  # 可选：--doc-id <id>（直连旧文档追加）| --force-new（确认全新主题时放行）
node cli/mem.mjs close "我的项目"            # 一键结案并把 Projects/ 文档搬回 YYYY.MM/MMDD_我的项目
node cli/mem.mjs merge "重复短名" --into "我的项目" # 合并重复文档、移入回收站并清理索引
node cli/mem.mjs drop "误建短名"             # 误建文档移入回收站（不永久删除）并删索引行
node cli/mem.mjs profile --file profile.txt # 原地更新 CORE_PROFILE（自动校验 <= 30 行）
node cli/mem.mjs gc                         # 手动执行冷归档整理（DONE 超 14 天 / 热表超 25 条）+ 同步目录
```

---

## 路线图

- **下一步 — 独立轻量 MCP Server（`drive-episodic-memory-mcp`）**：摆脱对 Antigravity 插件 CLI 的依赖，自带 Google 账号授权，直接向 **Claude Code、Codex、Cursor、Windsurf、Cline、Antigravity** 暴露 `memory_boot`、`memory_read`、`memory_search`、`memory_save`、`memory_profile` 五个标准 MCP 工具，实现全 Harness 开箱直连读写。

## 完整文档

- 协议规范全文：[简体中文 (`protocol/SPEC.zh-CN.md`)](./protocol/SPEC.zh-CN.md) | [English (`protocol/SPEC.md`)](./protocol/SPEC.md)
- 虚构示范样例：[`examples/`](./examples/)（含示例 `CORE_PROFILE`、`LATEST_INDEX` 与中英双语纯文本追加日志）
- 已实测模板：[`templates/antigravity/`](./templates/antigravity/) · [`templates/gemini-app/`](./templates/gemini-app/) · 三层空白模板位于 [`templates/`](./templates/)
- 社区适配模板（待实测反馈）：[`claude-code/CLAUDE.md`](./templates/claude-code/CLAUDE.md) · [`codex/AGENTS.md`](./templates/codex/AGENTS.md) · [`cursor/shared-memory.mdc`](./templates/cursor/shared-memory.mdc) · [`web-apps/CUSTOM_INSTRUCTIONS.md`](./templates/web-apps/CUSTOM_INSTRUCTIONS.md)

## 隐私提醒

切勿把 `cli/config.json` 或 `*.local.md` 提交到公开仓库——它们包含你私人的 Google Drive 链接与文档 ID，[`.gitignore`](./.gitignore) 默认已将其排除。

## 开源协议

[MIT License](./LICENSE)
