/**
 * update.ts - 根据记录的来源仓库更新已安装的 skills
 *
 * 读取每个 skill 根目录下的 .skills-link.json，按仓库分组 shallow clone
 * 后对比 commit / 目录内容，有新版本则覆盖更新并刷新元数据。
 *
 * 使用方式：
 *   skills-link update                    # 多选要更新的 skill（默认全选）
 *   skills-link update -a                 # 更新所有记录了来源的 skill
 *   skills-link update --check            # 只检查是否有更新
 *   skills-link update brainstorming      # 更新指定 skill
 */

import fs from 'fs'
import path from 'path'
import os from 'os'
import { simpleGit } from 'simple-git'
import inquirer from 'inquirer'
import { logger } from '../core/logger.js'
import { ensureConfig } from '../core/config.js'
import {
  writeSkillMetadata,
  listTrackedSkills,
  directoriesEqual,
  type InstalledSkill,
  type SkillMetadata,
} from '../core/skill-meta.js'
import { findSkillDirs, copyDirRecursive } from './add.js'
import { t } from '../core/i18n.js'
import { getSkillDisplayName, hasSkillMd } from '../core/utils.js'

export interface UpdateOptions {
  all?: boolean    // 更新全部已记录来源的 skill
  check?: boolean  // 仅检查更新，不写入
}

/**
 * 规范化命令行传入的 skill 名称：支持逗号分隔与重复参数
 */
export function normalizeNames(args: string[] = []): string[] {
  return args
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * 将路径转换为 POSIX 风格
 */
function toPosix(p: string): string {
  return p.replace(/\\/g, '/')
}

/**
 * 在克隆下来的仓库中找到 skill 对应的目录
 * 优先按元数据记录的相对路径定位，找不到再按名称匹配
 */
export function resolveRemoteSkillDir(
  repoRoot: string,
  skillName: string,
  recordedPath: string,
  repoSkillDirs?: string[],
): { dir: string; relativePath: string } | null {
  if (recordedPath === '.') {
    if (hasSkillMd(repoRoot)) {
      return { dir: repoRoot, relativePath: '.' }
    }
  } else if (recordedPath) {
    const candidate = path.join(repoRoot, recordedPath)
    if (
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isDirectory() &&
      hasSkillMd(candidate)
    ) {
      return {
        dir: candidate,
        relativePath: toPosix(recordedPath),
      }
    }
  }

  const candidates = repoSkillDirs ?? []
  const matched = candidates
    .filter(
      (dir) =>
        path.basename(dir) === skillName ||
        getSkillDisplayName(dir, dir === repoRoot ? skillName : undefined) === skillName,
    )
    .sort((a, b) => a.length - b.length)[0]

  if (matched) {
    return {
      dir: matched,
      relativePath: toPosix(path.relative(repoRoot, matched)) || '.',
    }
  }

  return null
}

/**
 * 克隆仓库并返回 HEAD commit（失败抛错）
 */
export async function cloneRepoForUpdate(repoUrl: string, destDir: string): Promise<string | null> {
  const git = simpleGit()
  await git.clone(repoUrl, destDir, ['--depth', '1'])

  try {
    const head = await simpleGit(destDir).revparse(['HEAD'])
    return head.trim() || null
  } catch {
    return null
  }
}

export async function runUpdate(skillArgs: string[] = [], options: UpdateOptions = {}) {
  const { exists, config } = ensureConfig()
  if (!exists || !config) return

  if (!fs.existsSync(config.masterDir)) {
    logger.error(t('update.masterDirNotExist'))
    return
  }

  const tracked = listTrackedSkills(config.masterDir)

  if (tracked.length === 0) {
    logger.warn(t('update.noTrackedSkills'))
    logger.hint(t('update.noTrackedSkillsHint'))
    return
  }

  // 1. 确定要更新的 skills
  let selected: InstalledSkill[]

  if (skillArgs.length > 0) {
    const requested = normalizeNames(skillArgs)
    const matches = (skill: InstalledSkill, name: string) =>
      skill.name === name || getSkillDisplayName(skill.dir) === name
    const missing = requested.filter(
      (name) => !tracked.some((s) => matches(s, name)),
    )

    if (missing.length > 0) {
      logger.error(t('update.skillNotFound', { name: missing.join(', ') }))
      return
    }

    selected = tracked.filter((s) => requested.some((name) => matches(s, name)))
  } else if (options.all) {
    selected = tracked
  } else {
    const { picked } = await inquirer.prompt<{ picked: InstalledSkill[] }>([
      {
        type: 'checkbox',
        name: 'picked',
        message: t('update.selectSkills'),
        pageSize: 15,
        choices: tracked.map((skill) => ({
          name: `${getSkillDisplayName(skill.dir).padEnd(24)} ${skill.metadata.repo}`,
          value: skill,
          checked: true,
        })),
        validate: (answer: InstalledSkill[]) =>
          answer.length > 0 ? true : t('update.noSkillSelected'),
      },
    ])

    selected = picked || []
  }

  if (selected.length === 0) {
    logger.warn(t('update.noSkillSelected'))
    return
  }

  logger.title(t('update.title'))
  logger.newline()

  // 2. 按仓库分组，每个仓库只 clone 一次
  const repoGroups = new Map<string, InstalledSkill[]>()
  for (const skill of selected) {
    const list = repoGroups.get(skill.metadata.repo) || []
    list.push(skill)
    repoGroups.set(skill.metadata.repo, list)
  }

  let updatedCount = 0
  let upToDateCount = 0
  let availableCount = 0
  let failedCount = 0

  for (const [repo, skills] of repoGroups) {
    logger.info(t('update.checkingRepo', { repo, count: skills.length }))

    const tempDir = path.join(
      os.tmpdir(),
      `skills-link-update-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    )

    try {
      const headCommit = await cloneRepoForUpdate(repo, tempDir)
      const repoSkillDirs = await findSkillDirs(tempDir)

      for (const skill of skills) {
        const displayName = getSkillDisplayName(skill.dir)
        try {
          const resolved = resolveRemoteSkillDir(
            tempDir,
            skill.name,
            skill.metadata.path,
            repoSkillDirs,
          )

          if (!resolved) {
            failedCount++
            logger.error(
              t('update.skillMissingInRepo', { name: displayName, repo }),
            )
            continue
          }

          // 技能名称即技能所在文件夹：若 SKILL.md 中的 name 与当前文件夹不一致，需要重命名目录
          const nextName = getSkillDisplayName(
            resolved.dir,
            resolved.relativePath === '.' ? skill.name : undefined,
          )
          const needsRename = nextName !== skill.name
          const targetDir = needsRename
            ? path.join(path.dirname(skill.dir), nextName)
            : skill.dir

          // 变更检测：commit 一致或目录内容一致且无需重命名则视为已是最新
          const sameCommit = Boolean(
            skill.metadata.commit &&
              headCommit &&
              skill.metadata.commit === headCommit,
          )
          const sameContent =
            !needsRename &&
            (sameCommit || directoriesEqual(resolved.dir, skill.dir))

          if (sameContent) {
            upToDateCount++
            logger.info(t('update.upToDate', { name: displayName }))
            continue
          }

          const fromCommit = skill.metadata.commit
            ? skill.metadata.commit.slice(0, 7)
            : '?'
          const toCommit = headCommit ? headCommit.slice(0, 7) : '?'

          if (options.check) {
            availableCount++
            logger.warn(
              t('update.updateAvailable', {
                name: nextName,
                from: fromCommit,
                to: toCommit,
              }),
            )
            continue
          }

          // 目标目录已被其他 skill 占用时，避免误删
          if (needsRename && fs.existsSync(targetDir)) {
            failedCount++
            logger.error(
              t('update.updateFailed', {
                name: nextName,
                error: `target directory already exists: ${nextName}`,
              }),
            )
            continue
          }

          // 覆盖安装，保留 installedAt 等信息
          fs.rmSync(skill.dir, { recursive: true, force: true })
          copyDirRecursive(resolved.dir, targetDir)

          const now = new Date().toISOString()
          const nextMeta: SkillMetadata = {
            ...skill.metadata,
            path: resolved.relativePath,
            updatedAt: now,
            commit: headCommit || skill.metadata.commit,
          }
          writeSkillMetadata(targetDir, nextMeta)

          // 同步本地引用，供后续日志/汇总使用
          skill.dir = targetDir
          skill.name = nextName

          updatedCount++
          logger.success(
            t('update.updated', {
              name: nextName,
              from: fromCommit,
              to: toCommit,
            }),
          )
        } catch (error) {
          failedCount++
          logger.error(
            t('update.updateFailed', {
              name: displayName,
              error: (error as Error).message,
            }),
          )
        }
      }
    } catch (error) {
      failedCount += skills.length
      logger.error(
        t('update.repoAccessFailed', {
          repo,
          error: (error as Error).message,
        }),
      )
    } finally {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true })
      }
    }
  }

  // 3. 汇总
  logger.newline()

  if (options.check) {
    if (availableCount > 0) {
      logger.warn(t('update.updatesAvailable', { count: availableCount }))
      logger.hint(t('update.checkHint'))
    } else if (failedCount === 0) {
      logger.success(t('update.allUpToDate'))
    }
  } else {
    if (updatedCount > 0) {
      logger.success(t('update.updatedCount', { count: updatedCount }))
    }
    if (upToDateCount > 0) {
      logger.info(t('update.upToDateCount', { count: upToDateCount }))
    }
    if (failedCount > 0) {
      logger.error(t('update.failedCount', { count: failedCount }))
    }
    if (updatedCount === 0 && failedCount === 0) {
      logger.success(t('update.allUpToDate'))
    }
  }
}

export default { runUpdate }
