# 调研：AI Coding Agent Skill 的源仓库元数据与更新机制

> 调研日期：2026-12-30。所有结论优先来自官方文档、规范、开源仓库源码；未能核实的部分已显式标注 **[未核实]**。
> 与 `skills-link` 相关的重点：**没有任何主流规范把"安装来源"写进 `SKILL.md` 规范字段**；几乎都放在技能目录之外的 lockfile，或技能根目录下的隐藏元数据目录/文件（如 `.openclaw/source-origin.json`、`.clawhub/origin.json`）。

---

## 1. Anthropic / Claude Code Agent Skills

### 1.1 规范与目录结构
- Claude Code 明确说明其 skill 遵循 [Agent Skills](https://agentskills.io) 开放标准，并在此之上扩展（invocation control、subagent、dynamic context 等）。
  - 来源：<https://code.claude.com/docs/en/skills.md>（正文开头 "Claude Code skills follow the Agent Skills open standard…"）
- 目录布局：
  - 个人：`~/.claude/skills/<skill-name>/SKILL.md`
  - 项目：`.claude/skills/<skill-name>/SKILL.md`
  - 嵌套：`<subdir>/.claude/skills/<skill-name>/SKILL.md`
  - 插件：`<plugin>/skills/<skill-name>/SKILL.md`
  - 支持目录级 symlink（`<skill-name>` 可软链到磁盘其他位置的目录）。
  - 来源：<https://code.claude.com/docs/en/skills.md>（"Choose where skills load" / "Skill folders also follow these rules"）
- `SKILL.md` 由 YAML frontmatter（文件第一行必须是 `---`）+ Markdown body 组成。无法解析 YAML 时仍加载 skill，但所有字段视为未设置。
  - 来源：<https://code.claude.com/docs/en/skills.md>（"Frontmatter reference"）

### 1.2 Frontmatter 字段
Claude Code 自身字段（Claude Code 特有，其他生态可能报错）：`name`、`description`、`when_to_use`、`argument-hint`、`arguments`、`disable-model-invocation`、`user-invocable`、`allowed-tools`、`disallowed-tools`、`model`、`effort`、`context`、`agent`、`background`、`hooks`、`paths`、`shell`、`metadata`、`license`、`compatibility`。
- `metadata` 字段：free-form YAML map，**Claude Code 不解释其内容**，仅供外部工具读取；允许自定义 key（例如 entitlement/catalog）。不能复用 `paths` 等 frontmatter 字段名。
- 跨生态（claude.ai / Skills API / `package_skill.py`）只允许 spec 的 6 个字段：`name`、`description`、`license`、`compatibility`、`metadata`、`allowed-tools`；出现额外字段会硬报错：
  `Unexpected key(s) in SKILL.md frontmatter: argument-hint. Allowed properties are: allowed-tools, compatibility, description, license, metadata, name`
- 来源：<https://code.claude.com/docs/en/skills.md>（"Frontmatter reference" 与 "Using skill frontmatter outside Claude Code"）

**关键结论**：Claude Code 官方**没有**在 `SKILL.md` 规范中定义 `repository` / `source` / `version` 字段。`metadata` 是官方留出的自由扩展位，但它是 frontmatter 的一部分，会被 `package_skill.py` / claude.ai 上传校验接受（因为是允许的 6 字段之一）。

### 1.3 Claude Code 的 skill / plugin 更新机制
- 本地 `.claude/skills/` 的 skill 没有内置 `update` 命令；要么手工修改，要么通过 plugin/marketplace 管理。
- Plugin 通过 `.claude-plugin/marketplace.json` 分发，每个 plugin 条目的 `source` 字段声明来源：
  - 相对路径字符串（如 `"./plugins/my-first-plugin"`）
  - 或对象：`{ "source": "github", "repo": "org/repo" }`、`{ "source": "git-subdir", "url": "...", "path": "..." }`、`url` 等；git 源可固定 `ref` / `sha`。
  - 来源：<https://code.claude.com/docs/en/plugins/marketplaces.md>（"Choose a plugin source" 表格）
- 本地相对路径 marketplace 的编辑在下次启动或 `/reload-plugins` 生效；远程 git marketplace 安装后进入 plugin cache，更新机制见 "Host and maintain a marketplace"（本次未展开读取具体更新步骤）。**[部分核实：marketplace 文档只读了本地文件，未读取 host-marketplace.md]**

---

## 2. Agent Skills 开放规范（agentskills.io）

来源：<https://agentskills.io/specification.md>（完整规范）

### 2.1 目录结构
```
skill-name/
├── SKILL.md          # Required: metadata + instructions
├── scripts/          # Optional: executable code
├── references/       # Optional: documentation
├── assets/           # Optional: templates, resources
└── ...               # Any additional files or directories
```

### 2.2 Frontmatter 字段表
| Field | Required | Constraints |
|---|---|---|
| `name` | Yes | ≤64 chars，lowercase `a-z0-9` 和 `-`，不能以 `-` 开头或结尾，不能有 `--`，**必须与父目录名一致** |
| `description` | Yes | ≤1024 chars，非空，说明 what + when |
| `license` | No | license 名称或指向内置 LICENSE 文件 |
| `compatibility` | No | ≤500 chars，环境要求 |
| `metadata` | No | `map<string, string>` 任意键值对；"Clients can use this to store additional properties not defined by the Agent Skills spec"；建议 key 唯一避免冲突；示例 `author`、`version` |
| `allowed-tools` | No | 空格分隔的预批准工具字符串（实验性） |

规范**没有** `repository`、`source`、`url`、`origin`、`version`（version 只作为 `metadata` 示例）等顶层规范字段。

### 2.3 "Progressive disclosure" 相关
- 启动时仅加载 `name` + `description`；命中后才读完整 `SKILL.md`；`scripts/` / `references/` / `assets/` 按需加载。
- 来自 <https://agentskills.io/specification.md> 的 "Progressive disclosure" 章节（本次抓取中同时见 llms 索引的其他页面，未逐页抓取）。

---

## 3. vercel-labs/skills CLI（`npx skills` / skills.sh）

源码：<https://github.com/vercel-labs/skills>（本地克隆 main 分支核读）
文档：<https://github.com/vercel-labs/skills/blob/main/README.md>、<https://github.com/vercel-labs/skills/blob/main/docs/commands.md>

### 3.1 存储位置：**两级 lockfile，不写每个 skill 根目录**
1. **项目级 lockfile**：`<project>/skills-lock.json`（`src/lock/local.ts`：`LOCAL_LOCK_FILE = 'skills-lock.json'`）
2. **全局 lockfile**：`~/.agents/.skill-lock.json`（`src/lock/global.ts`：`LOCK_FILE = '.skill-lock.json'`；若设置 `XDG_STATE_HOME` 则为 `$XDG_STATE_HOME/skills/.skill-lock.json`）
3. 安装的目标目录为 `.agents/skills/<name>/`（项目）或 `~/.agents/skills/<name>/`（全局），再按需 symlink / copy 到各 agent 目录（如 `.claude/skills/`）。来源：README "Lock File Content Hash"、docs/commands.md `skills install` 章节。

### 3.2 项目 lockfile schema（`skills-lock.json`，version 2）
来自 `src/lock/local.ts` 的 `LocalSkillLockEntry` / `LocalSkillLockFile`：
```ts
interface LocalSkillLockFile {
  version: number; // 当前 2
  skills: Record<string, LocalSkillLockEntry>;
}
interface LocalSkillLockEntry {
  source: string;                 // 如 "owner/repo" 或 URL
  sourceUrl?: string;
  ref?: string;                   // 如 tag/branch
  commit?: string;                // 已安装的 Git commit；restore pin 到它，update 前进它
  sourceType: string;             // "github" | "git" | "gitlab" | "download" | "local" | "well-known" 等
  skillPath?: string;             // 仓库内 skill 子目录
  skillName?: string;             // 用 --rename 时的原始 skill 名
  version?: string;
  via?: string;                   // 由哪个 package.json 的 `skills` 字段声明
  computedHash: string;           // 安装文件内容的 SHA-256（空 = v1 迁移未验证）
  computedHashScope?: 'skill-file';
  subagents?: string[];
  eveHash?: string;
  wellKnownDigest?: string;
  installMode?: 'copy';
}
```
- 注释：项目 lock entry 特意**无时间戳**，"so parallel branches auto-merge without conflicts"（`src/lock/local.ts`）。
- 实例（来自测试 fixture，`src/commands/list.test.ts`）：
  ```json
  {
    "version": 2,
    "skills": {
      "tracked-skill": { "source": "owner/repo", "sourceType": "github", "computedHash": "<sha256>" }
    }
  }
  ```
- 文档示例（`skills check --json` 输出，非 lock 本身）含 `name`, `scope`, `source`, `status`, `hash`, `latestHash`, `modified`（docs/commands.md）。

### 3.3 全局 lockfile schema（`~/.agents/.skill-lock.json`，version 3）
来自 `src/lock/global.ts`：
```ts
interface SkillLockEntry {
  source: string;
  sourceType: string;
  sourceUrl: string;
  ref?: string;
  commit?: string;
  skillPath?: string;
  skillName?: string;
  skillFolderHash: string;   // GitHub tree SHA（v3 新增）
  installedAt: string;       // ISO timestamp
  updatedAt: string;
  pluginName?: string;
  sourceBaseUrl?: string;
  wellKnownDigest?: string;
  installMode?: 'copy';
}
interface SkillLockFile {
  version: number;           // 当前 3
  skills: Record<string, SkillLockEntry>;
  dismissed?: DismissedPrompts;
  lastSelectedAgents?: string[];
  lastSelectedScope?: Scope;
}
```
- 来源：`src/lock/global.ts`（`CURRENT_VERSION = 3; // v3 adds skillFolderHash (GitHub tree SHA)`）。
- 局部变量名 `sourceUrl`、`sourceBaseUrl` 也参与 `matchesUpdateSource` 的匹配（`src/commands/update/source.ts`）。

### 3.4 关于 `metadata.json`
- `src/skills/hash.ts` 里 `const EXCLUDE_FILES = new Set(['metadata.json'])`，用于内容 hash 时跳过 skill 根目录的 `metadata.json`（向前兼容旧版本）。
- 当前 `src/` 中**没有任何代码写入 `metadata.json`**（仅此一处引用）。因此不应假定当前 `skills` CLI 会把来源信息写入 skill 根目录。**[已核实源码仅 hash 排除]**

### 3.5 变更检测与更新流程
- `npx skills check`（只读）：对比 lock 中的 hash 与远端最新 tree hash / 当前磁盘 hash；报告 `up_to_date` / `outdated` / `missing` / `modified` / `skipped` / `failed`；对 GitHub HTTPS 已知 commit 的项生成 `https://github.com/<repo>/compare/<installed>..<upstream>` 链接。来源：docs/commands.md "skills check"。
- `npx skills update [skills...]`（会真正重装）：
  - 按 lock entry 的 `source` / `sourceType` / `ref` / `commit` / `skillPath` 重新解析并拉取。GitHub 源优先走 GitHub API tree（匿名 → `GITHUB_TOKEN`/`GH_TOKEN` → `gh api`），失败时回退到 git clone；Git 源还会做 commit 年龄/签名校验（`git.minimumAge`、`git.verifiedOnly`）。
  - 通过比较 `skillFolderHash`（全局，GitHub tree SHA）或 `computedHash`（项目，安装文件 SHA-256）判断是否变化；更新时推进 `commit` 并回填旧 entry 缺失的 `commit`（README "Lock file content hash"）。
  - 本地路径安装项无法检查上游，`update`/`check` 会 skip 并提示用 `npx skills add` 重新安装。
  - `--discover`：对已跟踪的 Git 源跑一次 `add` 发现，安装源里新增的 skill。
  - `--prune`：删除上游已移除且本地字节完全匹配的项目 skill。
  - `--bypass-audit`：默认公开 GitHub 更新会先查 skills.sh 安全审计（medium+ 风险需确认）。
  - `--json` 输出：`{name, scope, source, status: updated|up_to_date|failed|skipped, hash, error?, reason?}`。
  - 来源：docs/commands.md "skills update"；源码 `src/commands/update/update.ts`、`src/commands/update/source.ts`。
- 恢复机制：`npx skills install` 从 `skills-lock.json` 还原；Git 项按 lock 中的 `commit` 拉取（支持 `--frozen-lockfile`），npm `sync` 类似。来源：docs/commands.md "skills install" / "skills sync"。

### 3.6 CLI 发现/其他元数据
- `SKILL.md` frontmatter 中 `metadata.internal: true`（或 `"true"`/`"1"`）可隐藏内部 skill；`INSTALL_INTERNAL_SKILLS=1` 显示。来源：docs/creating-skills.md。
- 仓库根可放 `skills.sh.json` 自定义发现路径（`{"paths": ["./tools/skills"]}`）。来源：docs/creating-skills.md。
- 识别 `.claude-plugin/marketplace.json` / `plugin.json` 以兼容 Claude Code 插件市场。来源：docs/creating-skills.md。
- `--rename` 重命名后，lock 的 key 和 `SKILL.md` 里的 `name` 都改为新名，原名称保存在 `skillName`；`update`/`check`/`install`/`sync` 会保留重命名。来源：docs/commands.md "Renaming a skill"。

---

## 4. OpenClaw / ClawHub

### 4.1 OpenClaw 原生安装（`openclaw skills`）
官方文档：<https://docs.openclaw.ai/cli/skills.md>、<https://docs.openclaw.ai/skills.md>
源码：<https://github.com/openclaw/openclaw>（`src/skills/lifecycle/...`、`src/skills/loading/skill-entry-metadata.ts`）

**支持的来源类型**：
- `@owner/<slug>`（ClawHub）
- `skills-sh:<owner>/<repo>/<slug>`（外部 skills.sh 列表，解析到 GitHub commit，标注 "Not scanned by ClawHub"）
- `git:<owner>/<repo>@<ref>`
- `./path/to/skill`（本地目录，`--as <slug>` 改名）
- 来源：<https://docs.openclaw.ai/cli/skills.md> "Install skills" 表格

**元数据存储：**
1. **每个 skill 根目录内的隐藏文件**（源码 `src/skills/lifecycle/source-install-metadata.ts`）：
   - 安装/从 path/git 安装后写入 `<skill-dir>/.openclaw/source-origin.json`
   - 写入前会删除 `<skill-dir>/.clawhub` 和 `.clawdhub`（避免 git/path 安装被误认为 ClawHub 托管）
   - 读取逻辑见 `src/skills/loading/skill-entry-metadata.ts`，只读取 `slug` / `name`（文件上限 16 KiB）
   - 类型（`src/skills/lifecycle/workspace-types.ts`）：
     ```ts
     export type SkillSourceOrigin = {
       version: 1;
       source: "path" | "git";
       spec: string;        // 安装时原始 spec
       slug: string;
       name?: string;
       installedAt: number;
       git?: {
         url: string;
         ref?: string;
         commit?: string;
         resolvedAt: string;
       };
     };
     ```
2. **ClawHub lockfile**：`<workspace>/.clawhub/lock.json`（源码 `DOT_DIR = ".clawhub"`；legacy `.clawdhub`）
   - `ClawHubSkillsLockfile = { version: 1, skills: Record<slug, ClawHubSkillLockEntry> }`
   - `ClawHubSkillLockEntry` 基于 `ClawHubSkillOrigin`（`workspace-types.ts`）：
     ```ts
     export type ClawHubSkillOrigin = ClawHubSkillRef & {
       version: 1;
       registry: string;
       installedVersion: string;
       installedAt: number;
       sourceUrl?: string;
       artifact?: { kind: ...; sha256: string; integrity: string };
       skillFile?: { path: string; sha256: string };
       fileTreeSha256?: string;
     };
     // ClawHubSkillLockEntry 另加 version: string, verification?: ClawHubSkillVerificationLock
     ```
3. `openclaw skills verify` 输出中的 `openclaw.verifiedSourceUrl` 为 ClawHub 解析出的精确 commit 源地址。来源：<https://docs.openclaw.ai/cli/skills.md> "Verify a skill"。

**更新流程（`openclaw skills update`）：**
- 仅对 ClawHub 安装的 skill 生效；Git 和本地目录安装的 skill **不会**被 `update` 更新（文档明确："reinstall Git and local skills to update them"）。
- 执行 `update <ref>` 或 `update --all [--global]`；若本地文件有改动则停止，需 `--force` 才覆盖；旧版安装未记录 file digest 的需强制更新一次。来源：<https://docs.openclaw.ai/cli/skills.md> "Update skills"。
- 源码 `src/skills/lifecycle/clawhub.ts`：`updateSkillsFromClawHub` 读取 lockfile，解析 `resolveRequestedUpdateSlug` / `resolveTrackedUpdateTarget`，重新安装并返回 `{ ok, results: [{ slug, version, changed, targetDir, warning? }] }`。

### 4.2 ClawHub 独立 CLI（`clawhub`）
官方文档：<https://docs.openclaw.ai/clawhub/cli.md>、<https://docs.openclaw.ai/clawhub.md>
源码：<https://github.com/openclaw/clawhub>（`packages/clawhub/src/skills.ts`、`schema/schemas.ts`、`cli/commands/skills.ts`）

**安装写两份元数据**（文档 "install @owner/slug"）：
1. `<workdir>/.clawhub/lock.json`（legacy `.clawdhub/lock.json`）
2. `<skill>/.clawhub/origin.json`（legacy `.clawdhub/origin.json`）——**写在每个 skill 根目录下**

源码 `SkillOrigin`（`packages/clawhub/src/skills.ts`）：
```ts
export type SkillOrigin = {
  version: 1;
  registry: string;
  slug: string;
  ownerHandle?: string;
  sourceRef?: string;
  sourceKind?: "skills-sh";
  sourceRepository?: string;
  sourcePath?: string;
  sourceUrl?: string;
  canonicalRef?: string;
  clawhubScan?: "unscanned" | "scanned";
  trustLabel?: string;
  artifactIdentity?: string;
  installedVersion: string;
  installedAt: number;
  fingerprint?: string;   // 安装文件 SHA-256 指纹
};
```
Lockfile schema（`packages/clawhub/src/schema/schemas.ts`）：
```ts
export const LockfileSchema = type({
  version: "1",
  skills: {
    "[string]": {
      version: "string|null",
      installedAt: "number",
      ownerHandle: "string?",
      sourceRef: "string?",
      sourceKind: '"skills-sh"?',
      sourceRepository: "string?",
      sourcePath: "string?",
      sourceUrl: "string?",
      canonicalRef: "string?",
      clawhubScan: '"unscanned"|"scanned"?',
      trustLabel: "string?",
      pinned: "boolean?",
      pinReason: "string?",
    },
  },
});
```
- 注意 lockfile 条目本身**不存 fingerprint**；fingerprint 存在 `origin.json` 里。
- 计算 fingerprint 时**排除** `.clawhub/origin.json` 与 `.clawdhub/origin.json`（`listInstalledSkillFiles({ excludeOrigin: true })`），避免元数据本身影响改动检测。指纹算法：每个文件 `path:sha256` 按 path 排序后用 `\n` 拼接，再 SHA-256（`buildSkillFingerprint`）。

**更新流程（`cmdUpdate`，`cli/commands/skills.ts`）：**
1. 读 `<workdir>/.clawhub/lock.json`；支持 `update <ref>` / `update --all`；`pinned` 的 skill 默认跳过，`--force` 也不覆盖。
2. 计算本地文件 fingerprint；与 `origin.json` 的 `fingerprint` 比较：
   - 相同：无本地改动，直接更新；
   - 不同/缺失：视为 local changes，默认拒绝，需 `--force` 或交互确认。
3. 通过 ClawHub registry 解析最新版本（`resolveSkillsShCatalogInstall` / `resolveLatestSkillInstall`），下载 zip 替换 skill 目录。
4. 写回 `<skill>/.clawhub/origin.json`（新 `installedVersion`、`installedAt`、新 `fingerprint`、刷新 `sourceRepository`/`sourcePath`/`sourceUrl` 等）与 `.clawhub/lock.json`。
5. 若 lock 中版本/source 元数据无变化，则打印 `up to date`。
- 来源：`packages/clawhub/src/cli/commands/skills.ts`（`cmdInstall` / `cmdUpdate`）、文档 <https://docs.openclaw.ai/clawhub/cli.md> "install" / "update"。

---

## 5. 其他工具

### 5.1 obra/superpowers
仓库：<https://github.com/obra/superpowers>（README.md）
- 不把 skill 作为独立可追踪对象，而是打包为各 agent 的 plugin / extension：
  - Claude Code: `/plugin install superpowers@claude-plugins-official` 或 `obra/superpowers-marketplace`
  - Antigravity: `agy plugin install https://github.com/obra/superpowers`（README 说 "Reinstall with the same command to update."）
  - Devin: `devin plugins update superpowers`；Gemini CLI: `gemini extensions update superpowers`
  - Codex / Cursor / Copilot / Droid 等通过各自 plugin marketplace。
- 仓库根有 `.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`.cursor-plugin/plugin.json`、`.codex-plugin/plugin.json`、`.antigravity-plugin/plugin.json`、`gemini-extension.json` 等多平台 manifest。
- **未发现 per-skill 源仓库元数据文件**（未逐一查看所有隐藏文件，仅确认顶层 manifest 形态）。更新完全由宿主 agent 的 plugin 机制负责。**[部分核实]**

### 5.2 其他生态的说明
- Claude Code 插件市场（见 1.3）是"来源元数据"的另一种模式：来源写在**市场清单** `marketplace.json` 的 plugin entry `source` 中，而不是 skill 目录中。
- 本次未调研 Cursor、Codex、Gemini CLI、OpenCode 等的内置 skill 更新实现（这些 host 多依赖自身 plugin/extension 机制，未核实其是否有 lockfile）。**[未核实]**

---

## 6. 横向对比总结

| 方案 | 来源元数据位置 | Format | 是否含每个 skill 的内容 hash/commit | 更新命令 |
|---|---|---|---|---|
| Agent Skills spec | 无（`metadata` map 可自定义） | `metadata: {}` | 无约定 | 无 |
| Claude Code | skill 目录本身无 | `SKILL.md` frontmatter + plugin manifest | Claude Code 不解释 `metadata` | 无内置（plugin marketplace 管） |
| vercel-labs/skills | 项目 `skills-lock.json`；全局 `~/.agents/.skill-lock.json`；**不写入 skill 目录** | JSON lockfile（v2 / v3） | 是：`computedHash`（SHA-256 全目录）或 `skillFolderHash`（GitHub tree SHA）+ `commit`/`ref`/`skillPath` | `npx skills check` / `npx skills update` / `install` |
| OpenClaw（ClawHub） | `<skill>/.clawhub/origin.json` + `<workspace>/.clawhub/lock.json` | 两个 JSON（v1） | 是：`fingerprint`（origin.json）、`fileTreeSha256`、lock `version`/`installedVersion` | `clawhub update` / `openclaw skills update`（仅 ClawHub 源） |
| OpenClaw（git / local source install） | `<skill>/.openclaw/source-origin.json` | JSON（`version:1`） | 存 `git.{url,ref,commit,resolvedAt}`，但 `openclaw skills update` **不更新**它们 | 需重新 `install` |
| superpowers | 无 per-skill；依赖宿主 plugin marketplace | 多平台 `plugin.json` | 宿主管理 | 宿主插件更新命令 |

---

## 7. 对 `skills-link` 的设计建议

1. **不要污染规范字段**：`SKILL.md` 的开放规范只有 6 个字段（`name`/`description`/`license`/`compatibility`/`metadata`/`allowed-tools`）。若要在 skill 内写来源，只应写进 `metadata`（字符串↔字符串 map，注意值必须是字符串），不要新增顶层 `repository` 等字段——Claude Code 上传/打包会因未知 top-level key 硬失败。
2. **推荐 Layer 1：skill 根目录隐藏元数据**，便于"单个 skill 目录被拷走仍知道来源"：
   - 路径建议：`<skill>/.skills-link/origin.json`（参考 `.openclaw/source-origin.json`、`.clawhub/origin.json` 的做法）。
   - 字段建议至少包含：
     ```json
     {
       "schemaVersion": 1,
       "sourceType": "github|git|local|well-known",
       "source": "owner/repo",
       "sourceUrl": "https://github.com/owner/repo",
       "ref": "main",
       "commit": "<40-hex sha>",
       "skillPath": "skills/foo",
       "skillName": "foo",
       "installedVersion": "...",
       "installedAt": "ISO-8601",
       "fingerprint": "<sha256 installed files>",
       "fingerprintAlgorithm": "skills-link/v1"
     }
     ```
   - 计算 fingerprint 时**必须排除自身元数据目录**（参考 clawhub 的 `excludeOrigin` 与 vercel 的 `EXCLUDE_FILES = ['metadata.json']`），否则每次都判定为本地修改。
   - 不要写绝对本地路径或含 token 的 URL（vercel 明确会从 lock 中省略含 query/userinfo 的 URL）。
3. **推荐 Layer 2：项目/全局 lockfile** 作为可提交、支持并发合并的清单：
   - 项目：`skills-lock.json`（或 `.skills-link.json`），全局：`~/.agents/.skill-lock.json` 风格。
   - entry 除了 source 信息外，存 `commit`（支持精确还原）+ `contentHash`（检测本地改动）+ `skillPath`（支持 monorepo 子目录）；项目级 entry 避免时间戳以便 git 自动合并（vercel 的做法）。
   - 更新流程：`check`（只读：对比 lock hash vs 上游当前 skill 内容 hash，同时对比磁盘 hash 判断是否 modified）→ `update`（默认拒绝覆盖有本地修改的 skill，除非 `--force`；更新后写回新 commit/hash；支持 `--discover` 发现上游新增 skill、`--prune` 清理上游删除项）。
4. **更新检测算法选择**：
   - 对 Git 源：拉取远端树/commit 后只对 lock 中记录的 `skillPath` 子目录计算内容 hash 对比；同时记录上游 `commit`，可生成 compare URL 并支持 pin 还原。
   - 内容 hash 算法要**可移植**：路径统一 `/`，按 raw UTF-8 path 字节排序，文本文件 CRLF→LF，framed hash（`path\0len\0content`），见 vercel 的 README 算法；避免依赖 locale 排序（vercel v1 曾因 `localeCompare` 不可移植而升级 v2）。
5. **兼容生态**：读取时可同时识别 `.skills-link/`、`.clawhub/origin.json`、`.openclaw/source-origin.json` 以及根级 `skills-lock.json` / `.agents/.skill-lock.json` 作为来源回退；写入时只写自己的隐藏元数据 + lockfile，不覆盖他人文件。

---

## 8. 来源清单

- Agent Skills spec: <https://agentskills.io/specification.md>
- Claude Code skills docs: <https://code.claude.com/docs/en/skills.md>
- Claude Code plugin marketplaces: <https://code.claude.com/docs/en/plugins/marketplaces.md>
- vercel-labs/skills: <https://github.com/vercel-labs/skills>（README.md、docs/commands.md、docs/creating-skills.md、src/lock/local.ts、src/lock/global.ts、src/lock/file.ts、src/skills/hash.ts、src/commands/update/update.ts、src/commands/update/source.ts、src/commands/add/pipeline.ts、src/commands/list.test.ts）
- OpenClaw CLI skills: <https://docs.openclaw.ai/cli/skills.md>、<https://docs.openclaw.ai/skills.md>
- OpenClaw source: <https://github.com/openclaw/openclaw>（`src/skills/lifecycle/source-install-metadata.ts`、`src/skills/lifecycle/workspace-types.ts`、`src/skills/lifecycle/clawhub-store.ts`、`src/skills/lifecycle/clawhub.ts`、`src/skills/lifecycle/source-install.ts`、`src/skills/loading/skill-entry-metadata.ts`）
- ClawHub docs: <https://docs.openclaw.ai/clawhub.md>、<https://docs.openclaw.ai/clawhub/cli.md>
- ClawHub source: <https://github.com/openclaw/clawhub>（`packages/clawhub/src/skills.ts`、`packages/clawhub/src/schema/schemas.ts`、`packages/clawhub/src/cli/commands/skills.ts`）
- superpowers: <https://github.com/obra/superpowers>（README.md）
