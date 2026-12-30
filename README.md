<div align="center">


# Skills-Link

<img src="assets/header-image.jpg" alt="Skills-Link Banner" width="800" />

**One skills folder, every AI app.**

Sync your local `skills` across 41+ AI coding agents with a single command.

Also supports rules sync: `rules-link`

[![npm version](https://badge.fury.io/js/skills-link.svg)](https://badge.fury.io/js/skills-link)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/shanliuling/skills-link?style=social)](https://github.com/shanliuling/skills-link)

English | [中文](./README.zh.md)

</div>

---

## How it works

```
  Claude Code ──┐
  Cursor ───────┤
  Windsurf ─────┤
  Cline ────────┼──▶  ~/AISkills/  ◀──▶  GitHub
  Gemini CLI ───┤        ▲
  Trae ─────────┤        │
  Roo Code ─────┘   Master Directory
                    (single source of truth)
```

Every app's `~/.xxx/skills` becomes a symlink pointing to one master directory. Add or edit a skill once — every app sees it instantly.

---

## Install

```bash
npm i -g skills-link
```

## Quick start

```bash
skills-link
```

That's it. First run walks you through everything — detect apps, import skills, create links.

Run it again anytime to sync changes and check health.

---

## Commands

| Command | Description |
|---------|-------------|
| `skills-link` | Main command — sync skills to all apps |
| `skills-link add <repo>` | Install skill from GitHub |
| `skills-link update [skills...]` | Update installed skills from their source repos |
| `skills-link list` | List local skills |
| `skills-link sync` | Push changes to GitHub |
| `skills-link app` | Manage enabled apps |
| `rules-link` | Sync rules |

### Install skill from GitHub

```bash
# Pick multiple skills from a repo (space to select, a to toggle all)
skills-link add vercel-labs/agent-skills

# Install every skill in the repo, no prompt
skills-link add vercel-labs/agent-skills --all

# Install specific skills (repeat -s or use commas)
skills-link add vercel-labs/agent-skills -s web-design-guidelines
skills-link add vercel-labs/agent-skills -s web-design-guidelines,react-best-practices
```

### Source metadata & updating skills

`skills-link add` writes `.skills-link.json` inside each installed skill directory — recording the source repo URL, path inside the repo, commit and timestamps. Later you can update from those repos:

```bash
skills-link update                  # pick skills interactively (all checked by default)
skills-link update --all            # update all tracked skills
skills-link update --check          # only check for available updates
skills-link update brainstorming    # update specific skills

# Periodic updates: add to cron (e.g. daily at 09:00)
0 9 * * * cd /your/working/dir && skills-link update --all
```

---

## Supported agents

41+ agents out of the box:

| | | | |
|---|---|---|---|
| AdaL | Amp | Antigravity | Augment |
| Claude Code | Cline | CodeBuddy | Codex |
| Command Code | Continue | Cortex Code | Crush |
| Cursor | Droid | Gemini CLI | GitHub Copilot |
| Goose | iFlow CLI | Junie | Kilo Code |
| Kimi Code CLI | Kiro CLI | Kode | MCPJam |
| Mistral Vibe | Mux | Neovate | OpenClaw |
| OpenCode | OpenHands | Pi | Pochi |
| Qoder | Qwen Code | Replit | Roo Code |
| Trae | Trae CN | Windsurf | Zencoder |

Plus a `universal` fallback for any agent not listed. [Add new agents with one line of code.](src/core/path-detect.ts)

---

## Cross-device sync

```bash
# Machine A — push skills to GitHub
skills-link sync

# Machine B — clone and link
skills-link  # automatically pulls from remote
```

---

## Config

`~/AISkills/config.yaml`:

```yaml
masterDir: ~/AISkills

git:
  enabled: true
  remote: https://github.com/you/skills.git
  autoPush: true

apps:
  - name: Claude Code
    skillsPath: ~/.claude/skills
    enabled: true
```

---

## Language

```bash
skills-link --lang zh     # CLI flag
# or set language: zh in config.yaml
```

---

## Requirements

- Node.js 18+
- Windows / macOS / Linux

**Windows** uses Junction links — no admin rights needed.
**macOS / Linux** uses native symlinks.

---

## License

[MIT](./LICENSE)

---

## ⭐ Star History

If skills-link helped you, give it a star — it helps others find it too!

[![Star History Chart](https://api.star-history.com/svg?repos=shanliuling/skills-link&type=Date)](https://star-history.com/#shanliuling/skills-link&type=Date)
