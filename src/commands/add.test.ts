/**
 * add.test.ts - add 命令纯函数测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { parseRepoUrl, normalizeSkillNames, getRepoName, findSkillDirs } from './add.js'

describe('parseRepoUrl', () => {
  it('should accept user/repo shorthand', () => {
    expect(parseRepoUrl('vercel-labs/agent-skills')).toBe(
      'https://github.com/vercel-labs/agent-skills',
    )
  })

  it('should normalize https url and strip .git / trailing slash', () => {
    expect(parseRepoUrl('https://github.com/user/repo.git')).toBe(
      'https://github.com/user/repo',
    )
    expect(parseRepoUrl('https://github.com/user/repo/')).toBe(
      'https://github.com/user/repo',
    )
  })

  it('should convert ssh url to https', () => {
    expect(parseRepoUrl('git@github.com:user/repo.git')).toBe(
      'https://github.com/user/repo',
    )
  })

  it('should reject non-github and malformed input', () => {
    expect(parseRepoUrl('https://gitlab.com/user/repo')).toBeNull()
    expect(parseRepoUrl('not-a-repo')).toBeNull()
    expect(parseRepoUrl('user/repo/extra')).toBeNull()
  })
})

describe('normalizeSkillNames', () => {
  it('should return empty array when not provided', () => {
    expect(normalizeSkillNames()).toEqual([])
    expect(normalizeSkillNames(undefined)).toEqual([])
    expect(normalizeSkillNames('')).toEqual([])
  })

  it('should accept a single name', () => {
    expect(normalizeSkillNames('my-skill')).toEqual(['my-skill'])
  })

  it('should split comma separated names and trim spaces', () => {
    expect(normalizeSkillNames('a, b ,c')).toEqual(['a', 'b', 'c'])
  })

  it('should flatten repeated option values', () => {
    expect(normalizeSkillNames(['a', 'b,c'])).toEqual(['a', 'b', 'c'])
  })

  it('should drop empty entries', () => {
    expect(normalizeSkillNames(['a,,', ' ,b'])).toEqual(['a', 'b'])
  })
})

describe('getRepoName', () => {
  it('should derive repo name from url or shorthand', () => {
    expect(getRepoName('https://github.com/YTruman/better-taste')).toBe('better-taste')
    expect(getRepoName('https://github.com/YTruman/better-taste.git')).toBe('better-taste')
    expect(getRepoName('https://github.com/YTruman/better-taste/')).toBe('better-taste')
  })
})

describe('findSkillDirs', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-link-find-test-'))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('should detect root-level SKILL.md', async () => {
    fs.writeFileSync(path.join(root, 'SKILL.md'), '---\nname: better-taste\n---\n')
    fs.mkdirSync(path.join(root, 'skills/alpha'), { recursive: true })
    fs.writeFileSync(path.join(root, 'skills/alpha/SKILL.md'), '---\nname: alpha\n---\n')

    const dirs = await findSkillDirs(root)
    expect(dirs).toEqual([root])
  })

  it('should detect nested skills and skip ignored dirs', async () => {
    fs.mkdirSync(path.join(root, 'skills/alpha'), { recursive: true })
    fs.writeFileSync(path.join(root, 'skills/alpha/SKILL.md'), '---\nname: alpha\n---\n')
    fs.mkdirSync(path.join(root, 'node_modules/pkg'), { recursive: true })
    fs.writeFileSync(path.join(root, 'node_modules/pkg/SKILL.md'), '---\nname: pkg\n---\n')

    const dirs = await findSkillDirs(root)
    expect(dirs).toEqual([path.join(root, 'skills/alpha')])
  })

  it('should match lowercase skill.md', async () => {
    fs.mkdirSync(path.join(root, 'alpha'), { recursive: true })
    fs.writeFileSync(path.join(root, 'alpha/skill.md'), '---\nname: alpha\n---\n')

    const dirs = await findSkillDirs(root)
    expect(dirs).toEqual([path.join(root, 'alpha')])
  })
})
