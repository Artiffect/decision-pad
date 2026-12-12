import { expect, test } from 'claude-code/testing'

import { combine, parseNameStatus, parseNumstat, parseStatus, parseWc } from '../hooks/git'

test('갈라진 뒤 커밋한 파일과 커밋 안 한 파일을 나눈다', async () => {
  const files = combine(
    parseNumstat('10\t2\tsrc/a.ts\n3\t0\tsrc/b.ts\n'),
    parseNameStatus('M\tsrc/a.ts\nA\tsrc/b.ts\n'),
    parseStatus(' M src/a.ts\n'),
    {},
  )
  expect(files).toEqual([
    { path: 'src/a.ts', status: 'modified', add: 10, del: 2, committed: false },
    { path: 'src/b.ts', status: 'added', add: 3, del: 0, committed: true },
  ])
})

test('추적 안 하는 새 파일은 wc 줄 수로 추가한다', async () => {
  const status = parseStatus('?? notes/new.md\n')
  const files = combine({}, {}, status, parseWc('      42 notes/new.md\n'))
  expect(files).toEqual([{ path: 'notes/new.md', status: 'added', add: 42, del: 0, committed: false }])
})

test('바이너리·삭제·total 줄·한글 경로를 처리한다', async () => {
  const files = combine(
    parseNumstat('-\t-\timg/로고.png\n0\t7\told.ts\n'),
    parseNameStatus('M\timg/로고.png\nD\told.ts\n'),
    parseStatus(''),
    parseWc('  3 a.ts\n  5 b.ts\n  8 total\n'),
  )
  expect(files).toEqual([
    { path: 'img/로고.png', status: 'modified', add: 0, del: 0, committed: true },
    { path: 'old.ts', status: 'deleted', add: 0, del: 7, committed: true },
  ])
  expect(parseWc('  3 a.ts\n  8 total\n')).toEqual({ 'a.ts': 3 })
})
