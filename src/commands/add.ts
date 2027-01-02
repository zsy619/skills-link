/**
 * add.ts - 从 GitHub 安装 skills
 *
 * 支持两种格式：
 * 1. GitHub URL: https://github.com/user/repo
 * 2. shorthand: user/repo
 *
 * 使用方式：
 *   skills-link add user/repo                    # 多选要安装的 skill（空格选择，a 全选）
 *   skills-link add user/repo -a                 # 安装仓库中的全部 skill
 *   skills-link add user/repo -s my-skill        # 直接安装指定的 skill（可重复传入或用逗号分隔）
 */

import fs from 'fs'
import path from 'path'
import os from 'os'
import { simpleGit } from 'simple-git'
import inquirer from 'inquirer'
import { logger } from '../core/logger.js'
import { readConfig } from '../core/config.js'
import { t } from '../core/i18n.js'
import { readSkillMetadata, writeSkillMetadata } from '../core/skill-meta.js'
import { getSkillDisplayName, hasSkillMd } from '../core/utils.js'

export interface AddOptions {
  skill?: string | string[]  // 指定要安装的 skill 名称（可重复传入或用逗号分隔）
  all?: boolean              // 安装仓库中的全部 skill，跳过选择
}

/** 扫描时忽略的目录 */
const IGNORED_DIRS = new Set(['.git', 'node_modules'])

export async function runAdd(args: string[], options: AddOptions = {}) {
  const config = readConfig()
  if (!config) {
    logger.error(t('add.noConfig'))
    logger.hint(t('add.runSetupFirst'))
    return
  }

  const masterDir = config.masterDir

  if (!fs.existsSync(masterDir)) {
    logger.error(t('add.masterDirNotExist'))
    return
  }

  // 解析输入
  if (args.length === 0) {
    logger.error(t('add.usage'))
    logger.log(t('add.usageExample'))
    return
  }

  const repoUrl = parseRepoUrl(args[0])

  if (!repoUrl) {
    logger.error(t('add.invalidUrl'))
    return
  }

  logger.info(t('add.cloning', { url: repoUrl }))

  // 创建临时目录
  const tempDir = path.join(os.tmpdir(), `skills-link-add-${process.pid}-${Date.now()}`)

  try {
    // 克隆仓库
    const git = simpleGit()
    await git.clone(repoUrl, tempDir, ['--depth', '1'])

    // 读取仓库当前 commit，用于记录元数据
    let headCommit: string | null = null
    try {
      headCommit = (await simpleGit(tempDir).revparse(['HEAD'])).trim() || null
    } catch {
      headCommit = null
    }

    // 查找 SKILL.md 文件（支持仓库根目录本身就是 skill 的情况）
    const skillDirs = await findSkillDirs(tempDir)

    if (skillDirs.length === 0) {
      logger.error(t('add.noSkillFound'))
      return
    }

    // 根目录即 skill 的仓库回退名为仓库名，而不是临时目录名
    const repoName = getRepoName(repoUrl)
    const skillNameOf = (dir: string): string =>
      getSkillDisplayName(dir, dir === tempDir ? repoName : undefined)

    // 1. 确定要安装的 skill
    const targets = await resolveTargets(skillDirs, tempDir, options, repoName)

    // null 表示解析失败（已输出错误信息）
    if (targets === null) {
      return
    }

    if (targets.length === 0) {
      logger.warn(t('add.noSkillSelected'))
      return
    }

    // 2. 处理与 master 目录中已有 skill 的冲突（一次性询问，不逐个确认）
    // 技能名称即技能所在文件夹：优先取 SKILL.md 的 name，否则取原文件夹名
    const conflicts = targets.filter((dir) =>
      fs.existsSync(path.join(masterDir, skillNameOf(dir))),
    )

    let overwrite = false
    if (conflicts.length > 0) {
      logger.newline()
      logger.warn(t('add.conflictsFound', { count: conflicts.length }))
      for (const dir of conflicts) {
        logger.log(`  - ${skillNameOf(dir)}`)
      }

      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: t('add.conflictPrompt'),
          choices: [
            { name: t('add.skipExisting'), value: 'skip' },
            { name: t('add.overwriteAll'), value: 'overwrite' },
            { name: t('common.cancel'), value: 'cancel' },
          ],
          default: 'skip',
        },
      ])

      if (action === 'cancel') {
        logger.info(t('common.cancelled'))
        return
      }

      overwrite = action === 'overwrite'
    }

    // 3. 批量安装
    logger.newline()
    logger.info(t('add.installing', { count: targets.length }))

    let installedCount = 0
    let skippedCount = 0
    let failedCount = 0
    const handledNames = new Set<string>()

    for (const dir of targets) {
      const name = skillNameOf(dir)

      // 仓库内同名 skill 只安装第一个
      if (handledNames.has(name)) {
        logger.warn(t('add.duplicateSkipped', { name }))
        skippedCount++
        continue
      }
      handledNames.add(name)

      const destDir = path.join(masterDir, name)

      let existingInstalledAt: string | undefined

      if (fs.existsSync(destDir)) {
        if (!overwrite) {
          logger.info(t('add.skipped', { name }))
          skippedCount++
          continue
        }

        existingInstalledAt = readSkillMetadata(destDir)?.installedAt

        try {
          fs.rmSync(destDir, { recursive: true, force: true })
        } catch (error) {
          logger.error(
            t('add.installFailed', { name, error: (error as Error).message }),
          )
          failedCount++
          continue
        }
      }

      try {
        // 复制到 masterDir（使用 copy 避免跨设备问题），文件夹名即技能名
        copyDirRecursive(dir, destDir)

        // 在 skill 根目录记录来源仓库信息，便于后续 skills-link update
        const now = new Date().toISOString()
        writeSkillMetadata(destDir, {
          repo: repoUrl,
          path: path.relative(tempDir, dir).replace(/\\/g, '/') || '.',
          installedAt: existingInstalledAt || now,
          updatedAt: now,
          commit: headCommit || undefined,
        })

        logger.success(t('add.installed', { name }))
        installedCount++
      } catch (error) {
        logger.error(
          t('add.installFailed', { name, error: (error as Error).message }),
        )
        failedCount++
      }
    }

    // 4. 结果汇总
    logger.newline()
    if (installedCount > 0) {
      logger.success(t('add.installedCount', { count: installedCount }))
    }
    if (skippedCount > 0) {
      logger.info(t('add.skippedCount', { count: skippedCount }))
    }
    if (failedCount > 0) {
      logger.error(t('add.failedCount', { count: failedCount }))
    }

    if (failedCount === 0) {
      logger.success(t('add.done'))
    }
  } finally {
    // 确保清理临时目录
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  }
}

/**
 * 解析要安装的 skill 列表
 * - 指定了 -s/--skill：按名称精确匹配（可多个）
 * - 指定了 -a/--all 或仓库只有一个 skill：全部安装
 * - 否则：checkbox 多选
 *
 * 返回 null 表示解析失败（错误信息已输出）
 */
async function resolveTargets(
  skillDirs: string[],
  repoRoot: string,
  options: AddOptions,
  fallbackName?: string,
): Promise<string[] | null> {
  const skillNameOf = (dir: string): string =>
    getSkillDisplayName(dir, dir === repoRoot ? fallbackName : undefined)
  const requested = normalizeSkillNames(options.skill)

  if (requested.length > 0) {
    const targets: string[] = []
    const missing: string[] = []

    for (const name of requested) {
      const matches = skillDirs.filter(
        (dir) => skillNameOf(dir) === name || path.basename(dir) === name,
      )

      if (matches.length === 0) {
        missing.push(name)
        continue
      }

      if (matches.length > 1) {
        logger.warn(
          t('add.duplicateName', {
            name,
            path: path.relative(repoRoot, matches[0]),
          }),
        )
      }

      targets.push(matches[0])
    }

    if (missing.length > 0) {
      logger.error(t('add.skillNotFound', { name: missing.join(', ') }))
      logger.log(t('add.availableSkills'))
      for (const dir of skillDirs) {
        logger.log(`  - ${skillNameOf(dir)}`)
      }
      return null
    }

    return targets
  }

  if (options.all || skillDirs.length === 1) {
    return [...skillDirs]
  }

  // 多选：同名 skill 附带相对路径以便区分
  const nameCount = new Map<string, number>()
  for (const dir of skillDirs) {
    const name = skillNameOf(dir)
    nameCount.set(name, (nameCount.get(name) || 0) + 1)
  }

  logger.log(t('add.skillsFoundInRepo', { count: skillDirs.length }))

  const { selected } = await inquirer.prompt<{ selected: string[] }>([
    {
      type: 'checkbox',
      name: 'selected',
      message: t('add.selectSkills'),
      pageSize: 15,
      choices: skillDirs.map((dir) => {
        const name = skillNameOf(dir)
        const duplicated = (nameCount.get(name) || 0) > 1
        const label = duplicated
          ? `${name} (${path.relative(repoRoot, dir) || '.'})`
          : name
        return { name: label, value: dir }
      }),
      validate: (answer: string[]) =>
        answer.length > 0 ? true : t('add.noSkillSelected'),
    },
  ])

  return selected || []
}

/**
 * 规范化 -s/--skill 参数：支持数组、重复传入与逗号分隔
 */
export function normalizeSkillNames(skill?: string | string[]): string[] {
  if (!skill) return []

  const list = Array.isArray(skill) ? skill : [skill]

  return list
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * 解析输入为 Git URL
 */
export function parseRepoUrl(input: string): string | null {
  // HTTPS/HTTP URL
  if (input.startsWith('https://') || input.startsWith('http://')) {
    try {
      const url = new URL(input)
      if (url.hostname === 'github.com') {
        const normalized = input.replace(/\.git$/, '').replace(/\/+$/, '')
        return normalized
      }
    } catch {
      return null
    }
    return null
  }

  // SSH URL (git@github.com:user/repo)
  if (input.startsWith('git@github.com:')) {
    const match = input.match(/^git@github\.com:(.+)$/)
    if (match) {
      return `https://github.com/${match[1].replace(/\.git$/, '')}`
    }
    return null
  }

  // user/repo 格式
  if (/^[\w.-]+\/[\w.-]+$/.test(input)) {
    return `https://github.com/${input}`
  }

  return null
}

/**
 * 递归复制目录
 */
export function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true })
  const entries = fs.readdirSync(src, { withFileTypes: true })

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

/**
 * 从 GitHub 仓库 URL 推导仓库名（用于根目录即 skill 的仓库作为回退名称）
 */
export function getRepoName(repoUrl: string): string {
  const cleaned = repoUrl.replace(/\.git$/, '').replace(/\/+$/, '')
  const segment = cleaned.split('/').filter(Boolean).pop() || ''
  return segment || 'skill'
}

/**
 * 递归查找包含 SKILL.md 的目录（支持仓库根目录本身就是 skill 的情况）
 */
export async function findSkillDirs(dir: string): Promise<string[]> {
  if (hasSkillMd(dir)) {
    return [dir]
  }

  const results: string[] = []
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue
      }

      // 递归搜索子目录（子目录包含 SKILL.md 时会直接返回该子目录）
      const subDirs = await findSkillDirs(fullPath)
      results.push(...subDirs)
    }
  }

  return results
}

export default { runAdd }
