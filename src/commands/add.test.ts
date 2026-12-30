/**
 * add.test.ts - add 命令纯函数测试
 */

import { describe, it, expect } from 'vitest'
import { parseRepoUrl, normalizeSkillNames } from './add.js'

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
