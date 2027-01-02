/**
 * utils.ts - 通用工具函数
 */

import fs from 'fs'
import path from 'path'
import yaml from 'js-yaml'
import type { SkillInfo } from './scanner.js'

/**
 * 从 SKILL.md 内容中提取 YAML frontmatter 文本
 * 文件必须以 `---` 开头，以下一个 `---` 或 `...` 结束
 */
export function extractFrontmatter(content: string): string | null {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')

  if (lines.length === 0 || lines[0].trim() !== '---') {
    return null
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line === '---' || line === '...') {
      return lines.slice(1, i).join('\n')
    }
  }

  return null
}

/**
 * 查找目录下的 SKILL.md 文件（文件名不区分大小写）
 */
export function findSkillMdFile(skillDir: string): string | null {
  try {
    if (!fs.existsSync(skillDir)) return null

    const entries = fs.readdirSync(skillDir, { withFileTypes: true })
    const skillEntry = entries.find(
      (entry) => entry.isFile() && entry.name.toLowerCase() === 'skill.md',
    )
    return skillEntry ? path.join(skillDir, skillEntry.name) : null
  } catch {
    return null
  }
}

/**
 * 目录是否包含 SKILL.md 文件（不区分大小写）
 */
export function hasSkillMd(skillDir: string): boolean {
  return findSkillMdFile(skillDir) !== null
}

/**
 * 读取 SKILL.md frontmatter 中的 name 属性
 * 文件不存在、无 frontmatter、解析失败或 name 为空时返回 null
 */
export function readSkillFrontmatterName(skillDir: string): string | null {
  try {
    const skillFile = findSkillMdFile(skillDir)
    if (!skillFile) return null

    const content = fs.readFileSync(skillFile, 'utf-8')
    const frontmatter = extractFrontmatter(content)
    if (!frontmatter) return null

    const data = yaml.load(frontmatter)
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const name = (data as Record<string, unknown>).name
      if (typeof name === 'string' && name.trim()) {
        return name.trim()
      }
    }

    return null
  } catch {
    return null
  }
}

/**
 * 获取展示用 skill 名称：优先 SKILL.md 的 name 属性，否则使用文件夹名称
 * fallbackName 用于根目录即 skill 的仓库（临时目录名不可读时回退为仓库名）
 */
export function getSkillDisplayName(skillDir: string, fallbackName?: string): string {
  return readSkillFrontmatterName(skillDir) || fallbackName || path.basename(skillDir)
}

/**
 * 获取 skill 的最后修改时间
 */
export function getSkillModTime(skillPath: string): Date {
  try {
    const skillFile = findSkillMdFile(skillPath)
    if (skillFile) {
      const stats = fs.statSync(skillFile)
      return stats.mtime
    }
    const stats = fs.statSync(skillPath)
    return stats.mtime
  } catch {
    return new Date(0)
  }
}

/**
 * 对 skills 按名称分组，每组内按修改时间降序排列（最新在前）
 */
export function groupAndDedupSkills(skills: SkillInfo[]): SkillInfo[] {
  const groups: Record<string, SkillInfo[]> = {}
  for (const skill of skills) {
    if (!groups[skill.name]) {
      groups[skill.name] = []
    }
    groups[skill.name].push(skill)
  }

  const result: SkillInfo[] = []
  for (const name of Object.keys(groups)) {
    const duplicates = groups[name]
    duplicates.sort(
      (a, b) => getSkillModTime(b.path).getTime() - getSkillModTime(a.path).getTime(),
    )
    result.push(duplicates[0])
  }
  return result
}

export default {
  extractFrontmatter,
  findSkillMdFile,
  hasSkillMd,
  readSkillFrontmatterName,
  getSkillDisplayName,
  getSkillModTime,
  groupAndDedupSkills,
}
