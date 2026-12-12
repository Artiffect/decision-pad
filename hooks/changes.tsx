import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Change, EditorId } from '../types'
import { collect, EMPTY } from './git'

type Ui = ReturnType<EngineInterface['ui']['resolve']>

// Snapshot 모양이 바뀌면 shape 이름을 올린다
export const changes = atom({ plugin: 'decision-pad', key: 'changes' } as const, EMPTY, { shape: 'changes-2' })
export const touched = atom({ plugin: 'decision-pad', key: 'touched' } as const, [], { shape: 'touched-1' })

export async function refresh($: EngineInterface) {
  const snap = await collect($, await read($, touched))
  await update($, changes, () => snap)
}

// 열 수 있는 편집기: 버튼 이름 → macOS 앱 이름 (open -a로 열어서 터미널 명령이 없어도 됨)
export const EDITORS: { id: EditorId; label: string; app: string }[] = [
  { id: 'zed', label: 'Zed', app: 'Zed' },
  { id: 'antigravity', label: 'Antigravity', app: 'Antigravity IDE' },
  { id: 'cursor', label: 'Cursor', app: 'Cursor' },
  { id: 'intellij', label: 'IntelliJ', app: 'IntelliJ IDEA' },
]
export const editor = atom({ plugin: 'decision-pad', key: 'editor' } as const, 'zed')

// 대화를 시작할 때 지난번에 고른 편집기를 불러온다
export async function loadEditor($: EngineInterface) {
  const saved = await $.store.get('editor')
  const found = EDITORS.find(e => e.id === saved)
  if (found) await update($, editor, () => found.id)
}

async function pickEditor($: EngineInterface, id: EditorId) {
  await update($, editor, () => id)
  await $.store.set('editor', id)
}

// Edit/Write 한 파일을 기록한다 (같은 파일은 한 번만)
export async function record($: EngineInterface, path: string, existed: boolean) {
  const entry: Change = { path, status: existed ? 'modified' : 'added', add: 0, del: 0, committed: false }
  await update($, touched, list => (list.some(f => f.path === path) ? list : [...list, entry]))
}

// 트리의 한 줄: 폴더면 file이 없다
// 홈 폴더를 ~로 줄인다
export function shortHome(path: string): string {
  return path.replace(/^\/(Users|home)\/[^/]+(?=\/|$)/, '~')
}

// 트리 한 줄: 폴더 줄(file 없음) 또는 파일 줄. guide는 앞에 그릴 선 (├ └ │)
export type Row = { name: string; guide: string; file?: Change }
type Node = { dirs: Map<string, Node>; files: Change[] }

// 폴더 트리로 편다. 폴더 안에 폴더 하나뿐이면 "src/hooks/"처럼 한 줄로 합친다
export function toRows(files: Change[]): Row[] {
  const top: Node = { dirs: new Map(), files: [] }
  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    let node = top
    for (const part of shortHome(f.path).split('/').slice(0, -1)) {
      let next = node.dirs.get(part)
      if (!next) {
        next = { dirs: new Map(), files: [] }
        node.dirs.set(part, next)
      }
      node = next
    }
    node.files.push(f)
  }

  const rows: Row[] = []
  const walk = (node: Node, lead: string, top: boolean) => {
    const entries = [...[...node.dirs].map(([name, child]) => ({ name, child })), ...node.files.map(file => ({ file }))]
    entries.forEach((entry, i) => {
      const last = i === entries.length - 1
      const guide = top ? '' : `${lead}${last ? '└ ' : '├ '}`
      const childLead = top ? '' : `${lead}${last ? '  ' : '│ '}`
      if ('file' in entry) {
        rows.push({ name: entry.file.path.split('/').pop()!, guide, file: entry.file })
        return
      }
      let label = `${entry.name}/`
      let inner = entry.child
      while (inner.files.length === 0 && inner.dirs.size === 1) {
        const [n, c] = [...inner.dirs][0]!
        label += `${n}/`
        inner = c
      }
      rows.push({ name: label, guide })
      walk(inner, childLead, false)
    })
  }
  walk(top, '', true)

  return rows
}

// 5칸 막대 → [더한 칸, 뺀 칸, 빈 칸]. 가장 많이 바뀐 파일이 꽉 찬 5칸
export function bar(add: number, del: number, max: number, size = 5): [number, number, number] {
  const total = add + del
  if (max === 0 || total === 0) return [0, 0, size]
  const filled = Math.max(1, Math.round((total / max) * size))
  const plus = Math.round((add / total) * filled)

  return [plus, filled - plus, size - filled]
}

// 긴 이름은 가운데를 …로 줄인다
export function middle(text: string, max: number): string {
  if (text.length <= max) return text
  const head = Math.ceil((max - 1) / 2)

  return `${text.slice(0, head)}…${text.slice(text.length - (max - 1 - head))}`
}

// 상태는 이름 색으로: 새 파일 초록, 고친 파일 노랑, 지운 파일 빨강
const STATUS_COLOR = {
  added: 'success',
  modified: 'warning',
  deleted: 'error',
} as const

export async function changesView($: EngineInterface, ui: Ui, width: number) {
  const { Box, Text, Button } = ui
  const snap = await read($, changes)
  const current = await read($, editor)
  const picked = EDITORS.find(e => e.id === current) ?? EDITORS[0]!
  // 파일을 누르면 편집기로 폴더째 연다
  const open = async (path: string) => {
    const r = await $.process.run(['open', '-a', picked.app, snap.root, path.startsWith('/') ? path : `${snap.root}/${path}`]).catch(() => null)
    if (!r || r.exitCode !== 0) void $.ui.toast(`Couldn't open with ${picked.label}`)
  }

  const files = snap.files
  const add = files.reduce((n, f) => n + f.add, 0)
  const del = files.reduce((n, f) => n + f.del, 0)
  const dirty = files.filter(f => !f.committed).length
  const max = Math.max(0, ...files.map(f => f.add + f.del))

  // 카드 안 폭: 테두리·여백(4)과 버튼 앞 칸(1)을 뺀 것
  const inner = Math.max(16, width - 5)

  // 숫자 칸은 가장 긴 "+12 −3"에 맞춘다. 폭이 좁으면 막대, 더 좁으면 숫자까지 뺀다
  const nums = (f: Change) => [f.add > 0 ? `+${f.add}` : '', f.del > 0 ? `−${f.del}` : ''].filter(Boolean).join(' ')
  const numWidth = Math.max(0, ...files.map(f => nums(f).length)) + 1
  const showNums = snap.isGit && inner >= 26
  const showBar = showNums && inner >= 40

  // 파일 줄은 버튼이라 왼쪽에 한 칸이 붙는다. 폴더 줄도 한 칸 띄워 선을 맞춘다
  const treeRow = (key: string, r: Row) => {
    if (!r.file) {
      return (
        <Box key={key} flexDirection="row">
          <Text dimColor>{` ${r.guide}`}</Text>
          <Text dimColor>
            {middle(r.name, Math.max(4, inner - r.guide.length))}
          </Text>
        </Box>
      )
    }
    const f = r.file
    // 선 + 숫자 칸 + 막대 6을 뺀 나머지가 이름 칸
    const nameWidth = Math.max(4, inner - r.guide.length - (showNums ? numWidth : 0) - (showBar ? 6 : 0))
    const [plus, minus, empty] = bar(f.add, f.del, max)

    return (
      <Button key={key} plain onPress={() => open(f.path)}>
        <Box flexDirection="row">
          <Text dimColor>{r.guide}</Text>
          <Box width={nameWidth}>
            <Text color={STATUS_COLOR[f.status]} bold={f.status !== 'deleted'} dimColor={f.status === 'deleted'}>
              {middle(r.name, nameWidth)}
            </Text>
          </Box>
          {showNums && (
            <Box width={numWidth} flexDirection="row" justifyContent="flex-end" gap={1}>
              {f.add > 0 && <Text color="success">{`+${f.add}`}</Text>}
              {f.del > 0 && <Text color="error">{`−${f.del}`}</Text>}
            </Box>
          )}
          {showBar && <Text> </Text>}
          {showBar && <Text color="success">{'■'.repeat(plus)}</Text>}
          {showBar && <Text color="error">{'■'.repeat(minus)}</Text>}
          {showBar && <Text dimColor>{'□'.repeat(empty)}</Text>}
        </Box>
      </Button>
    )
  }

  // 파일 묶음 하나를 ▍제목 카드로
  const fileCard = (id: string, accent: string, title: string, list: Change[]) =>
    list.length > 0 && (
      <Box key={`card-${id}`} flexDirection="column" borderStyle="round" paddingX={1}>
        <Box flexDirection="row" gap={1}>
          <Box flexDirection="row">
            <Text color={accent}>▍</Text>
            <Text bold>
              {title}
            </Text>
          </Box>
          <Text dimColor>{String(list.length)}</Text>
        </Box>
        {toRows(list).map((r, i) => treeRow(`${id}-${i}`, r))}
      </Box>
    )

  // 요약 카드 아래쪽: 구분선, "Open in" 제목, 그 아래 편집기 버튼 줄
  const editorRows = [
    <Text key="ed-rule" dimColor>
      {'─'.repeat(Math.max(4, width - 4))}
    </Text>,
    <Text key="ed-title" color="bashBorder" bold>
      Open in
    </Text>,
    <Box key="ed-list" flexDirection="row" flexWrap="wrap">
      {EDITORS.map(ed => (
        <Button key={`ed-${ed.id}`} plain onPress={() => pickEditor($, ed.id)}>
          {ed.id === picked.id ? (
            <Text backgroundColor="permission" color="inverseText" bold>
              {` ${ed.label} `}
            </Text>
          ) : (
            <Text dimColor>{` ${ed.label} `}</Text>
          )}
        </Button>
      ))}
    </Box>,
  ]

  return (
    <Box flexDirection="column" gap={1}>
      {/* 요약 카드 */}
      {!snap.isGit ? (
        <Box flexDirection="column" borderStyle="round" paddingX={1}>
          <Box flexDirection="row" gap={1}>
            <Text backgroundColor="permission" color="inverseText" bold>
              {' log '}
            </Text>
            <Text dimColor>Not a git repo</Text>
          </Box>
          <Text>{`${files.length} ${files.length === 1 ? 'file' : 'files'} edited this session`}</Text>
          {editorRows}
        </Box>
      ) : (
        <Box flexDirection="column" borderStyle="round" paddingX={1}>
          {/* 좁으면 글자를 쪼개지 않고 덩어리째 다음 줄로 넘긴다 */}
          <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" columnGap={1}>
            <Box flexDirection="row" flexShrink={0} gap={1}>
              <Text backgroundColor="permission" color="inverseText" bold>
                {` ${snap.branch || 'HEAD'} `}
              </Text>
              <Text dimColor>{snap.base ? `vs ${snap.base}` : 'uncommitted'}</Text>
            </Box>
            <Box flexShrink={0}>
              <Text dimColor>{`${files.length} ${files.length === 1 ? 'file' : 'files'}`}</Text>
            </Box>
          </Box>
          <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" columnGap={1}>
            <Box flexDirection="row" flexShrink={0} gap={1}>
              <Text color="success">{`+${add}`}</Text>
              <Text color="error">{`−${del}`}</Text>
            </Box>
            {dirty > 0 && (
              <Box flexShrink={0}>
                <Text color="warning">{`${dirty} uncommitted`}</Text>
              </Box>
            )}
          </Box>
          {editorRows}
        </Box>
      )}

      {files.length === 0 && <Text dimColor>No changes</Text>}
      {snap.isGit ? (
        [
          fileCard('dirty', 'warning', 'Uncommitted', files.filter(f => !f.committed)),
          fileCard('done', 'success', 'Committed', files.filter(f => f.committed)),
        ]
      ) : (
        fileCard('session', 'bashBorder', 'Edited this session', files)
      )}
    </Box>
  )
}
