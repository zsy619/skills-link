/**
 * skill-meta.test.ts - skill 元数据读写与目录比较测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import {
  SKILL_META_FILENAME,
  getSkillMetaPath,
  readSkillMetadata,
  writeSkillMetadata,
  listTrackedSkills,
  directoriesEqual,
} from './skill-meta.js'

describe('skill-meta', () => {
  let tempRoot: string

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-link-meta-test-'))
  })

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  })

  function createSkill(dir: string, name: string) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${name}\n---\n`)
  }

  it('should read null when metadata does not exist', () => {
    expect(readSkillMetadata(tempRoot)).toBeNull()
  })

  it('should write and read metadata', () => {
    const dir = path.join(tempRoot, 'alpha')
    createSkill(dir, 'alpha')

    const meta = {
      repo: 'https://github.com/user/repo',
      path: 'skills/alpha',
      installedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      commit: 'abc1234',
    }
    writeSkillMetadata(dir, meta)

    expect(fs.existsSync(getSkillMetaPath(dir))).toBe(true)
    expect(readSkillMetadata(dir)).toEqual(meta)
  })

  it('should return null for invalid metadata file', () => {
    const dir = path.join(tempRoot, 'broken')
    createSkill(dir, 'broken')
    fs.writeFileSync(path.join(dir, SKILL_META_FILENAME), '{invalid json')

    expect(readSkillMetadata(dir)).toBeNull()

    fs.writeFileSync(path.join(dir, SKILL_META_FILENAME), JSON.stringify({ path: 'x' }))
    expect(readSkillMetadata(dir)).toBeNull()
  })

  it('should list only skills with metadata', () => {
    const tracked = path.join(tempRoot, 'tracked')
    createSkill(tracked, 'tracked')
    writeSkillMetadata(tracked, {
      repo: 'https://github.com/user/repo',
      path: 'tracked',
      installedAt: '',
      updatedAt: '',
    })

    const untracked = path.join(tempRoot, 'untracked')
    createSkill(untracked, 'untracked')

    const noSkillMd = path.join(tempRoot, 'no-skill-md')
    fs.mkdirSync(noSkillMd, { recursive: true })
    writeSkillMetadata(noSkillMd, {
      repo: 'https://github.com/user/repo',
      path: 'x',
      installedAt: '',
      updatedAt: '',
    })

    const result = listTrackedSkills(tempRoot)
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('tracked')
  })

  it('should compare directories ignoring metadata file', () => {
    const a = path.join(tempRoot, 'a')
    const b = path.join(tempRoot, 'b')
    createSkill(a, 'x')
    createSkill(b, 'x')
    fs.mkdirSync(path.join(a, 'sub'))
    fs.writeFileSync(path.join(a, 'sub', 'file.txt'), 'hello')
    fs.mkdirSync(path.join(b, 'sub'))
    fs.writeFileSync(path.join(b, 'sub', 'file.txt'), 'hello')

    // metadata differences should be ignored
    writeSkillMetadata(a, { repo: 'r', path: 'p', installedAt: '', updatedAt: '' })
    expect(directoriesEqual(a, b)).toBe(true)

    // content difference detected
    fs.writeFileSync(path.join(b, 'sub', 'file.txt'), 'changed')
    expect(directoriesEqual(a, b)).toBe(false)
  })

  it('should detect added or missing files', () => {
    const a = path.join(tempRoot, 'a')
    const b = path.join(tempRoot, 'b')
    createSkill(a, 'x')
    createSkill(b, 'x')
    fs.writeFileSync(path.join(a, 'extra.md'), 'extra')

    expect(directoriesEqual(a, b)).toBe(false)

    fs.writeFileSync(path.join(b, 'extra.md'), 'extra')
    expect(directoriesEqual(a, b)).toBe(true)
  })
})
