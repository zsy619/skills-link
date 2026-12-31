/**
 * utils.test.ts - skill 名称解析测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import {
  extractFrontmatter,
  readSkillFrontmatterName,
  getSkillDisplayName,
} from './utils.js'

describe('extractFrontmatter', () => {
  it('should extract yaml between --- markers', () => {
    const content = '---\nname: my-skill\ndescription: demo\n---\n# Body\n'
    expect(extractFrontmatter(content)).toBe('name: my-skill\ndescription: demo')
  })

  it('should support ... as closing marker and CRLF line endings', () => {
    const content = '---\r\nname: crlf-skill\r\n...\r\nbody'
    expect(extractFrontmatter(content)).toBe('name: crlf-skill')
  })

  it('should return null when there is no frontmatter', () => {
    expect(extractFrontmatter('# Just markdown\nname: fake')).toBeNull()
    expect(extractFrontmatter('---\nname: unclosed\n')).toBeNull()
  })
})

describe('skill display name', () => {
  let tempRoot: string

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-link-name-test-'))
  })

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  })

  function makeSkillDir(folderName: string, skillContent?: string): string {
    const dir = path.join(tempRoot, folderName)
    fs.mkdirSync(dir, { recursive: true })
    if (skillContent !== undefined) {
      fs.writeFileSync(path.join(dir, 'SKILL.md'), skillContent)
    }
    return dir
  }

  it('should read name from SKILL.md frontmatter', () => {
    const dir = makeSkillDir(
      'folder-name',
      '---\nname: frontmatter-name\ndescription: test\n---\n# Body\n',
    )

    expect(readSkillFrontmatterName(dir)).toBe('frontmatter-name')
    expect(getSkillDisplayName(dir)).toBe('frontmatter-name')
  })

  it('should fall back to folder name when name is missing', () => {
    const dir = makeSkillDir('folder-name', '---\ndescription: no name\n---\n')

    expect(readSkillFrontmatterName(dir)).toBeNull()
    expect(getSkillDisplayName(dir)).toBe('folder-name')
  })

  it('should fall back to folder name when SKILL.md has no frontmatter', () => {
    const dir = makeSkillDir('plain-folder', '# Just a skill\n')

    expect(getSkillDisplayName(dir)).toBe('plain-folder')
  })

  it('should fall back to folder name when SKILL.md is missing', () => {
    const dir = makeSkillDir('empty-folder')

    expect(readSkillFrontmatterName(dir)).toBeNull()
    expect(getSkillDisplayName(dir)).toBe('empty-folder')
  })

  it('should trim name and ignore empty name values', () => {
    const trimmed = makeSkillDir('a', '---\nname: "  spaced  "\n---\n')
    expect(getSkillDisplayName(trimmed)).toBe('spaced')

    const empty = makeSkillDir('b', '---\nname: "   "\n---\n')
    expect(getSkillDisplayName(empty)).toBe('b')
  })

  it('should handle quoted names and numeric-looking names', () => {
    const quoted = makeSkillDir('c', "---\nname: 'quoted-skill'\n---\n")
    expect(getSkillDisplayName(quoted)).toBe('quoted-skill')

    const numeric = makeSkillDir('d', '---\nname: 12345\n---\n')
    expect(getSkillDisplayName(numeric)).toBe('d')
  })

  it('should fall back to folder name on invalid YAML', () => {
    const dir = makeSkillDir('broken', '---\nname: [unclosed\n---\n')

    expect(readSkillFrontmatterName(dir)).toBeNull()
    expect(getSkillDisplayName(dir)).toBe('broken')
  })

  it('should support lowercase skill.md filename', () => {
    const dir = path.join(tempRoot, 'lower')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'skill.md'), '---\nname: lower-name\n---\n')

    expect(getSkillDisplayName(dir)).toBe('lower-name')
  })
})
