/**
 * skill-meta.ts - skill 来源元数据读写
 *
 * 在 masterDir/<skill>/.skills-link.json 中记录来源仓库地址、仓库内路径、
 * 安装/更新时间与 commit，供 `skills-link update` 定期更新技能使用。
 */

import fs from 'fs'
import path from 'path'
import { hasSkillMd } from './utils.js'

export const SKILL_META_FILENAME = '.skills-link.json'

/** 记录在 skill 根目录下的来源信息 */
export interface SkillMetadata {
  /** 来源仓库地址（规范化后的 HTTPS URL，如 https://github.com/user/repo） */
  repo: string
  /** skill 在仓库内的相对路径（POSIX 分隔符，如 skills/brainstorming） */
  path: string
  /** 首次安装时间（ISO 8601） */
  installedAt: string
  /** 最近一次安装/更新时间（ISO 8601） */
  updatedAt: string
  /** 安装/更新时仓库的 commit hash */
  commit?: string
}

export interface InstalledSkill {
  name: string
  dir: string
  metadata: SkillMetadata
}

export function getSkillMetaPath(skillDir: string): string {
  return path.join(skillDir, SKILL_META_FILENAME)
}

/**
 * 读取 skill 根目录中的来源元数据，不存在或格式错误时返回 null
 */
export function readSkillMetadata(skillDir: string): SkillMetadata | null {
  const metaPath = getSkillMetaPath(skillDir)

  if (!fs.existsSync(metaPath)) {
    return null
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    if (!parsed || typeof parsed !== 'object') return null
    if (typeof parsed.repo !== 'string' || !parsed.repo.trim()) return null

    return {
      repo: parsed.repo,
      path: typeof parsed.path === 'string' && parsed.path ? parsed.path : '.',
      installedAt: typeof parsed.installedAt === 'string' ? parsed.installedAt : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      commit: typeof parsed.commit === 'string' ? parsed.commit : undefined,
    }
  } catch {
    return null
  }
}

/**
 * 写入 skill 来源元数据
 */
export function writeSkillMetadata(skillDir: string, metadata: SkillMetadata): void {
  fs.mkdirSync(skillDir, { recursive: true })
  const content = JSON.stringify(metadata, null, 2) + '\n'
  fs.writeFileSync(getSkillMetaPath(skillDir), content, 'utf-8')
}

/**
 * 列出 masterDir 中带有来源元数据的已安装 skills（按名称排序）
 */
export function listTrackedSkills(masterDir: string): InstalledSkill[] {
  if (!fs.existsSync(masterDir)) return []

  const results: InstalledSkill[] = []

  try {
    const entries = fs.readdirSync(masterDir, { withFileTypes: true })

    for (const entry of entries) {
      if (!entry.isDirectory()) continue

      const dir = path.join(masterDir, entry.name)
      if (!hasSkillMd(dir)) continue

      const metadata = readSkillMetadata(dir)
      if (!metadata) continue

      results.push({ name: entry.name, dir, metadata })
    }
  } catch {
    // 忽略读取错误
  }

  results.sort((a, b) => a.name.localeCompare(b.name))
  return results
}

/**
 * 递归收集目录下的条目，用于内容比较
 */
function collectTree(
  root: string,
  ignoreNames: Set<string>,
  base: string = '',
): Map<string, { type: 'file' | 'dir' | 'symlink'; data?: Buffer; link?: string }> {
  const result = new Map<string, { type: 'file' | 'dir' | 'symlink'; data?: Buffer; link?: string }>()
  const dir = base ? path.join(root, base) : root
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    if (ignoreNames.has(entry.name)) continue

    const rel = base ? `${base}/${entry.name}` : entry.name
    const full = path.join(dir, entry.name)

    if (entry.isSymbolicLink()) {
      result.set(rel, { type: 'symlink', link: fs.readlinkSync(full) })
    } else if (entry.isDirectory()) {
      result.set(`${rel}/`, { type: 'dir' })
      for (const [key, value] of collectTree(root, ignoreNames, rel)) {
        result.set(key, value)
      }
    } else if (entry.isFile()) {
      result.set(rel, { type: 'file', data: fs.readFileSync(full) })
    }
  }

  return result
}

/**
 * 比较两个目录的内容是否一致（默认忽略元数据文件与 .git）
 */
export function directoriesEqual(
  a: string,
  b: string,
  ignoreNames: string[] = [SKILL_META_FILENAME, '.git'],
): boolean {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false

  try {
    const ignore = new Set(ignoreNames)
    const treeA = collectTree(a, ignore)
    const treeB = collectTree(b, ignore)

    if (treeA.size !== treeB.size) return false

    for (const [key, valueA] of treeA) {
      const valueB = treeB.get(key)
      if (!valueB || valueA.type !== valueB.type) return false

      if (valueA.type === 'file') {
        if (!valueA.data || !valueB.data || !valueA.data.equals(valueB.data)) return false
      } else if (valueA.type === 'symlink') {
        if (valueA.link !== valueB.link) return false
      }
    }

    return true
  } catch {
    return false
  }
}

export default {
  SKILL_META_FILENAME,
  getSkillMetaPath,
  readSkillMetadata,
  writeSkillMetadata,
  listTrackedSkills,
  directoriesEqual,
}
