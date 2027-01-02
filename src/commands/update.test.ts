/**
 * update.test.ts - update 命令纯函数测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { normalizeNames, resolveRemoteSkillDir } from './update.js'

describe('normalizeNames', () => {
  it('should return empty array for no input', () => {
    expect(normalizeNames()).toEqual([])
    expect(normalizeNames([])).toEqual([])
  })

  it('should split comma separated names and trim', () => {
    expect(normalizeNames(['a, b', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('should drop empty entries', () => {
    expect(normalizeNames(['', 'a,,', ' b '])).toEqual(['a', 'b'])
  })
})

describe('resolveRemoteSkillDir', () => {
  let repoRoot: string

  beforeEach(() => {
    repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-link-update-test-'))
  })

  afterEach(() => {
    fs.rmSync(repoRoot, { recursive: true, force: true })
  })

  function createSkillAt(relPath: string) {
    const dir = path.join(repoRoot, relPath)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: test\n---\n')
    return dir
  }

  it('should resolve by recorded path first', () => {
    const dir = createSkillAt('skills/alpha')
    const result = resolveRemoteSkillDir(repoRoot, 'alpha', 'skills/alpha')

    expect(result).not.toBeNull()
    expect(result!.dir).toBe(dir)
    expect(result!.relativePath).toBe('skills/alpha')
  })

  it('should fall back to matching directory basename when recorded path is stale', () => {
    const dir = createSkillAt('moved/alpha')
    const result = resolveRemoteSkillDir(repoRoot, 'alpha', 'skills/alpha', [dir])

    expect(result).not.toBeNull()
    expect(result!.dir).toBe(dir)
    expect(result!.relativePath).toBe('moved/alpha')
  })

  it('should prefer shallower match when duplicate names exist', () => {
    const shallow = createSkillAt('skills/alpha')
    const deep = createSkillAt('nested/deep/alpha')
    const result = resolveRemoteSkillDir(repoRoot, 'alpha', 'missing/path', [deep, shallow])

    expect(result).not.toBeNull()
    expect(result!.dir).toBe(shallow)
  })

  it('should return null when skill is missing', () => {
    createSkillAt('skills/beta')
    expect(resolveRemoteSkillDir(repoRoot, 'alpha', 'skills/alpha', [])).toBeNull()
  })

  it('should resolve root-level skill with recorded path dot', () => {
    fs.writeFileSync(path.join(repoRoot, 'SKILL.md'), '---\nname: better-taste\n---\n')
    const result = resolveRemoteSkillDir(repoRoot, 'better-taste', '.')

    expect(result).not.toBeNull()
    expect(result!.dir).toBe(repoRoot)
    expect(result!.relativePath).toBe('.')
  })
})
