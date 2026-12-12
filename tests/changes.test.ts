import { expect, test } from 'claude-code/testing'

import type { Change } from '../types'
import { bar, middle, shortHome, toRows } from '../hooks/changes'

const file = (path: string): Change => ({ path, status: 'modified', add: 1, del: 0, committed: true })

test('막대: 가장 큰 파일은 5칸, 작아도 1칸, 더한·뺀 비율대로', async () => {
  expect(bar(120, 0, 120)).toEqual([5, 0, 0])
  expect(bar(1, 0, 120)).toEqual([1, 0, 4])
  expect(bar(34, 12, 120)).toEqual([1, 1, 3])
  expect(bar(0, 0, 120)).toEqual([0, 0, 5])
})

test('긴 이름은 가운데를 줄여 정확히 그 길이로 만든다', async () => {
  expect(middle('a.ts', 10)).toBe('a.ts')
  const cut = middle('very-long-file-name.test.ts', 12)
  expect(cut).toHaveLength(12)
  expect(cut).toContain('…')
  expect(cut.startsWith('very-')).toBe(true)
})

test('트리: 폴더 하나뿐인 폴더는 합치고, 마지막은 └ 나머지는 ├', async () => {
  const rows = toRows([file('src/a.ts'), file('src/lib/deep/c.ts'), file('src/b.ts'), file('README.md')])
  expect(rows.map(r => [r.guide, r.name])).toEqual([
    ['', 'src/'],
    ['├ ', 'lib/deep/'],
    ['│ └ ', 'c.ts'],
    ['├ ', 'a.ts'],
    ['└ ', 'b.ts'],
    ['', 'README.md'],
  ])
})

test('트리: 홈 폴더 밖 절대 경로는 ~부터 묶는다', async () => {
  const rows = toRows([file('/Users/kim/.claude/CLAUDE.md'), file('/Users/kim/.claude/memory/a.md')])
  expect(rows.map(r => r.name)).toEqual(['~/.claude/', 'memory/', 'a.md', 'CLAUDE.md'])
})

test('홈 폴더는 ~로 줄인다', async () => {
  expect(shortHome('/Users/kim/.claude/CLAUDE.md')).toBe('~/.claude/CLAUDE.md')
  expect(shortHome('hooks/a.ts')).toBe('hooks/a.ts')
})
