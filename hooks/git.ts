// 변경 탭 자료: 이 브랜치가 dev(없으면 main, master)에서 갈라진 뒤 바뀐 파일.
// dev·main 위에서 바로 작업 중이면 커밋 안 한 것만 본다.
import type { EngineInterface } from 'claude-code'

import type { Change, Snapshot } from '../types'

const BASES = ['dev', 'main', 'master']
// 한글 파일 이름이 \352\270… 로 바뀌지 않게
const GIT = ['git', '-c', 'core.quotePath=false']

export const EMPTY: Snapshot = { root: '', isGit: false, branch: '', base: '', files: [] }

export async function collect($: EngineInterface, touched: Change[]): Promise<Snapshot> {
  const run = async (argv: string[], cwd?: string) => {
    const r = await $.process.run(argv, cwd ? { cwd } : undefined)
    return r.exitCode === 0 ? r.stdout : null
  }

  const root = (await run([...GIT, 'rev-parse', '--show-toplevel']))?.trim()
  if (!root) {
    // git이 아니면 대화 폴더 기준 상대 경로로 고친 파일만
    const cwd = (await run(['pwd']))?.trim() ?? ''
    const files = touched.map(f => ({
      ...f,
      path: f.path.startsWith(`${cwd}/`) ? f.path.slice(cwd.length + 1) : f.path,
    }))

    return { ...EMPTY, root: cwd, files }
  }
  const branch = (await run([...GIT, 'branch', '--show-current'], root))?.trim() ?? ''

  // 갈라진 지점 찾기
  let base = ''
  let from = 'HEAD'
  if (branch && !BASES.includes(branch)) {
    for (const b of BASES) {
      const at = (await run([...GIT, 'merge-base', 'HEAD', b], root))?.trim()
      if (at) {
        base = b
        from = at
        break
      }
    }
  }

  const numstat = (await run([...GIT, 'diff', '--no-renames', '--numstat', from], root)) ?? ''
  const names = (await run([...GIT, 'diff', '--no-renames', '--name-status', from], root)) ?? ''
  const status = parseStatus((await run([...GIT, 'status', '--porcelain', '-uall'], root)) ?? '')
  // 새로 만든(추적 안 하는) 파일은 diff에 없어서 줄 수를 따로 센다
  const fresh = status.untracked.slice(0, 200)
  const lines = fresh.length > 0 ? parseWc((await run(['wc', '-l', ...fresh], root)) ?? '') : {}

  return { root, isGit: true, branch, base, files: combine(parseNumstat(numstat), parseNameStatus(names), status, lines) }
}

// "3\t1\tsrc/a.ts" → 더한·뺀 줄. 바이너리는 "-"라 0
export function parseNumstat(out: string) {
  const map: Record<string, { add: number; del: number }> = {}
  for (const line of out.split('\n')) {
    const [a, d, path] = line.split('\t')
    if (path) map[path] = { add: Number(a) || 0, del: Number(d) || 0 }
  }

  return map
}

// "A\tsrc/a.ts" → 상태
export function parseNameStatus(out: string) {
  const map: Record<string, Change['status']> = {}
  for (const line of out.split('\n')) {
    const [s, path] = line.split('\t')
    if (s && path) map[path] = s === 'A' ? 'added' : s === 'D' ? 'deleted' : 'modified'
  }

  return map
}

// "XY path" → 커밋 안 한 파일들, 그중 추적 안 하는 파일
export function parseStatus(out: string) {
  const dirty = new Set<string>()
  const untracked: string[] = []
  for (const line of out.split('\n')) {
    if (line.length < 4) continue
    const path = line.slice(3).replace(/^"(.*)"$/, '$1')
    dirty.add(path)
    if (line.startsWith('??')) untracked.push(path)
  }

  return { dirty, untracked }
}

// "  12 src/a.ts" → 줄 수 (마지막 total 줄은 버림)
export function parseWc(out: string) {
  const map: Record<string, number> = {}
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(.+)$/.exec(line)
    if (m && m[2] !== 'total') map[m[2]!] = Number(m[1])
  }

  return map
}

export function combine(
  numstat: Record<string, { add: number; del: number }>,
  names: Record<string, Change['status']>,
  status: { dirty: Set<string>; untracked: string[] },
  lines: Record<string, number>,
): Change[] {
  const files: Change[] = Object.entries(names).map(([path, s]) => ({
    path,
    status: s,
    add: numstat[path]?.add ?? 0,
    del: numstat[path]?.del ?? 0,
    committed: !status.dirty.has(path),
  }))
  for (const path of status.untracked) {
    files.push({ path, status: 'added', add: lines[path] ?? 0, del: 0, committed: false })
  }

  return files.sort((x, y) => x.path.localeCompare(y.path))
}
