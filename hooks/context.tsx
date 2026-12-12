import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { ContextSnap } from '../types'
import { middle } from './changes'

type Ui = ReturnType<EngineInterface['ui']['resolve']>
type Item = ContextSnap['items'][number]
// $.session.messages()에서 쓰는 부분만
type Message = {
  role: 'user' | 'assistant'
  text: string
  toolUses: { tool: string; input: Record<string, unknown>; text?: string }[]
  toolResults?: unknown[]
}

export const EMPTY_CONTEXT: ContextSnap = {
  model: '',
  tokens: 0,
  window: 0,
  percent: 0,
  categories: [],
  items: [],
  skills: [],
  memory: [],
}
export const context = atom({ plugin: 'decision-pad', key: 'context' } as const, EMPTY_CONTEXT, { shape: 'context-4' })


// 뒤를 …로 자른다 (도구 이름처럼 앞부분이 중요한 글)
export function cutEnd(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`
}

export async function refreshContext($: EngineInterface) {
  // summary: 로컬 추정이라 요청을 보내지 않는다
  const usage = await $.session.usage({ breakdown: 'summary' })
  const model = await $.session.model()
  const messages = await $.session.messages()
  const ctx = usage.context
  const categories = (ctx.breakdown?.categories ?? [])
    .filter(c => c.kind === 'used' && c.tokens > 0)
    .map(c => ({ name: c.name, tokens: c.tokens, color: c.color }))
    .sort((a, b) => b.tokens - a.tokens)
  // 상태 줄과 같이 자동 압축이 시작되는 창 기준 (모델 전체 창보다 작을 수 있음)
  const window = ctx.breakdown?.rawMaxTokens ?? ctx.window
  const snap: ContextSnap = {
    model: modelName(model),
    tokens: ctx.tokens ?? 0,
    window,
    percent: window > 0 ? Math.round(((ctx.tokens ?? 0) / window) * 100) : 0,
    categories,
    items: bigItems(messages),
    skills: usedSkills(messages),
    memory: (ctx.breakdown?.memoryFiles ?? []).map(f => ({
      name: f.path.split('/').pop()!,
      type: f.type,
      tokens: f.tokens,
    })),
  }
  await update($, context, () => snap)
}

export const armed = atom({ plugin: 'decision-pad', key: 'clearArmed' } as const, false)

// Compact: 바로 실행. 답하는 중이면 거절되니 알려 준다
async function compact($: EngineInterface) {
  void $.ui.toast('Compacting…')
  const r = await $.session.compact().catch(() => null)
  if (!r) return void $.ui.toast("Can't compact while Claude is working")
  if ('skip' in r && r.skip) return void $.ui.toast(`Compact skipped: ${r.skip}`)
  await refreshContext($)
}

// Clear: 한 번 누르면 확인 상태, 5초 안에 다시 누르면 /clear
async function clear($: EngineInterface) {
  if (!(await read($, armed))) {
    await update($, armed, () => true)
    void $.clock.sleep(5000).then(() => update($, armed, () => false))
    return
  }
  await update($, armed, () => false)
  await $.command.run({ command: 'clear' })
}

// 글자 4개를 1토큰으로 어림한다
const estimate = (chars: number) => Math.ceil(chars / 4)

// 도구 호출 하나(입력 + 결과), 내 메시지 하나를 한 항목으로 잡아 큰 순서로
export function bigItems(messages: Message[], count = 5): Item[] {
  const items: Item[] = []
  for (const m of messages) {
    if (m.role === 'user' && !m.toolResults?.length && m.text) {
      items.push({ label: 'You', detail: '', tokens: estimate(m.text.length) })
    }
    for (const u of m.toolUses) {
      const size = JSON.stringify(u.input).length + (u.text?.length ?? 0)
      items.push({ label: u.tool.split('__').pop()!, detail: target(u.input), tokens: estimate(size) })
    }
  }

  return items.sort((a, b) => b.tokens - a.tokens).slice(0, count)
}

// Skill 도구로 불러온 스킬: 같은 스킬은 한 번만, 불러온 순서대로
export function usedSkills(messages: Message[]): string[] {
  const found = new Set<string>()
  for (const m of messages) {
    for (const u of m.toolUses) {
      if (u.tool === 'Skill' && typeof u.input.skill === 'string') found.add(u.input.skill.split(':').pop()!) // "plugin:skill" → "skill"
    }
  }

  return [...found]
}

// "claude-opus-5-5" → "Opus 5.5"
export function modelName(id: string): string {
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(id)

  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}.${m[3]}` : id
}

// 도구마다 알아보기 쉬운 대상: 파일 이름, 명령 첫 줄, 찾는 말…
export function target(input: Record<string, unknown>): string {
  for (const key of ['file_path', 'command', 'skill', 'pattern', 'description', 'url', 'query']) {
    const v = input[key]
    if (typeof v !== 'string' || !v) continue

    return key === 'file_path' ? v.split('/').pop()! : v.split('\n')[0]!
  }

  return ''
}

// 1234 → "1.2k", 84000 → "84k"
export function k(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n < 1000) return String(n)

  return n < 10000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n / 1000)}k`
}

// 순위 색: 1 노랑, 2 흰색, 3 분홍. 4위부터 흐리게
const RANK = ['warning', 'text', 'bashBorder']

// 가장 큰 것 대비 크기로 숫자 색: 절반 이상 빨강, 5분의 1 이상 노랑
export function heat(n: number, top: number): string | undefined {
  if (top === 0) return undefined
  if (n / top >= 0.5) return 'error'

  return n / top >= 0.2 ? 'warning' : undefined
}

// 가장 큰 기록의 도구 이름 색
const TOOL_COLOR: Record<string, string> = {
  Read: 'suggestion',
  Grep: 'suggestion',
  Glob: 'suggestion',
  Bash: 'bashBorder',
  Edit: 'permission',
  Write: 'permission',
  Skill: 'warning',
  You: 'permission',
}

export async function contextView($: EngineInterface, ui: Ui, width: number) {
  const { Box, Text, Button } = ui
  const snap = await read($, context)
  const isArmed = await read($, armed)
  if (snap.window === 0) return <Text dimColor>No usage yet</Text>

  // 사용률 색: 80% 미만 초록, 80% 이상 노랑, 90% 이상 빨강 (글씨색만)
  const tone = snap.percent >= 90 ? 'error' : snap.percent >= 80 ? 'warning' : 'success'
  const left = Math.max(0, snap.window - snap.tokens)
  const inner = width - 4 // 카드 테두리와 여백을 뺀 폭
  // 전체 막대: 분류별 색으로 창 크기 대비 칸을 칠한다
  const barWidth = Math.max(10, inner)
  const cells = snap.categories.map(c => ({ color: c.color, n: Math.round((c.tokens / snap.window) * barWidth) }))
  const filled = Math.min(barWidth, cells.reduce((n, c) => n + c.n, 0))
  // 분류는 상위 4개, 나머지는 "Other (N)"으로 묶는다
  const shown = snap.categories.slice(0, 4)
  const rest = snap.categories.slice(4)
  const rows =
    rest.length > 0
      ? [
          ...shown,
          { name: `Other (${rest.length})`, tokens: rest.reduce((n, c) => n + c.tokens, 0), color: 'inactive' },
        ]
      : shown
  const top = Math.max(1, ...rows.map(r => r.tokens))
  const lineWidth = Math.max(4, inner - 24) // " ■ " 3 + 이름 14 + 숫자 6 + 간격
  // 좁은 패널: 분류 막대·단위·설명을 빼고 이름과 숫자만 남긴다
  const narrow = inner < 32

  // 구역 카드: 제목 앞 색 막대, 오른쪽에 흐린 단위
  const section = (key: string, accent: string, title: string, body: JSX.Element[], note = '', unit = true) => (
    <Box key={key} flexDirection="column" borderStyle="round" paddingX={1}>
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Box flexDirection="row">
          <Text color={accent}>▍</Text>
          <Text bold>
            {title}
          </Text>
          {note !== '' && !narrow && <Text dimColor>{` ${note}`}</Text>}
        </Box>
        {unit && !narrow && <Text dimColor>tokens</Text>}
      </Box>
      {body}
    </Box>
  )

  return (
    <Box flexDirection="column">
      {/* 사용량 */}
      <Box flexDirection="column" borderStyle="round" paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Text backgroundColor="permission" color="inverseText" bold>
            {` ${snap.model} `}
          </Text>
          <Text color={tone} bold>{`${snap.percent}% used`}</Text>
        </Box>
        <Box flexDirection="row">
          {cells.map((c, i) => (
            <Text key={`cell-${i}`} color={c.color}>
              {'■'.repeat(c.n)}
            </Text>
          ))}
          <Text dimColor>{'□'.repeat(barWidth - filled)}</Text>
        </Box>
        <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
          <Box flexShrink={0}>
            <Text>
              <Text color="bashBorder" bold>
                {k(snap.tokens)}
              </Text>
              <Text dimColor>{` / ${k(snap.window)} tokens`}</Text>
            </Text>
          </Box>
          <Box flexShrink={0}>
            <Text>
              <Text dimColor>{'· '}</Text>
              <Text color="suggestion" bold>
                {k(left)}
              </Text>
              <Text dimColor>{' left'}</Text>
            </Text>
          </Box>
        </Box>
      </Box>

      {section(
        'using',
        'suggestion',
        "What's using it",
        rows.map((c, i) => (
          <Box key={`cat-${i}`} flexDirection="row">
            <Text color={c.color}>{' ■ '}</Text>
            <Box width={narrow ? Math.max(4, inner - 8) : 14}>
              <Text color={c.color}>{middle(c.name, narrow ? Math.max(4, inner - 9) : 13)}</Text>
            </Box>
            {!narrow && (
              <Box flexGrow={1}>
                <Text color={c.color}>{'━'.repeat(Math.max(1, Math.round((c.tokens / top) * lineWidth)))}</Text>
              </Box>
            )}
            <Box width={6} justifyContent="flex-end">
              <Text color={c.color} bold>
                {k(c.tokens)}
              </Text>
            </Box>
          </Box>
        )),
      )}

      {section(
        'loaded',
        'autoAccept',
        'Loaded',
        [
          // 소제목은 한 줄 따로, 내용은 3칸 들여 쓴다. 넘친 줄도 같은 들여쓰기
          <Text key="skills-title" color="bashBorder" bold>
            {' Skills'}
          </Text>,
          <Box key="skills" flexDirection="row" flexWrap="wrap" columnGap={1} paddingLeft={3}>
            {snap.skills.length === 0 && <Text dimColor>none</Text>}
            {snap.skills.map((name, i) => (
              <Box key={`skill-${i}`} flexShrink={0}>
                <Text color="suggestion">
                  {name}
                  {i < snap.skills.length - 1 && <Text dimColor>{' ·'}</Text>}
                </Text>
              </Box>
            ))}
          </Box>,
          ...(snap.memory.length > 0
            ? [
                <Text key="mem-title" color="bashBorder" bold>
                  {' Memory'}
                </Text>,
              ]
            : []),
          ...snap.memory.map((f, i) => (
            <Box key={`mem-${i}`} flexDirection="row" justifyContent="space-between" gap={1} paddingLeft={3}>
              <Text color="warning">{middle(f.name, Math.max(4, inner - 10))}</Text>
              <Text bold>{k(f.tokens)}</Text>
            </Box>
          )),
        ],
        '',
        false,
      )}

      {snap.items.length > 0 &&
        section(
          'largest',
          'bashBorder',
          'Largest items',
          snap.items.map((it, i) => {
            // 설명이 없으면 도구 이름에 칸을 다 주고, 있으면 폭에 따라 9~13칸. 이름은 뒤를 자른다
            const showDetail = it.detail !== '' && !narrow
            const labelWidth = !showDetail ? Math.max(6, inner - 12) : inner >= 50 ? 13 : 9

            return (
              <Box key={`item-${i}`} flexDirection="row" justifyContent="space-between" gap={1}>
                <Box flexDirection="row" gap={1}>
                  <Text color={RANK[i]} dimColor={i >= RANK.length} bold={i < RANK.length}>{` ${i + 1}`}</Text>
                  <Box width={labelWidth}>
                    <Text color={TOOL_COLOR[it.label]} bold>
                      {cutEnd(it.label, labelWidth - 1)}
                    </Text>
                  </Box>
                  {showDetail && <Text dimColor>{middle(it.detail, Math.max(4, inner - labelWidth - 9))}</Text>}
                </Box>
                <Text color={heat(it.tokens, snap.items[0]?.tokens ?? 0)} bold>
                  {k(it.tokens)}
                </Text>
              </Box>
            )
          }),
          '(est.)',
        )}

      {/* 버튼 */}
      <Box flexDirection="row" gap={2} marginTop={1}>
        <Button key="compact" plain onPress={() => compact($)}>
          <Text backgroundColor="permission" color="inverseText" bold>
            {' Compact '}
          </Text>
        </Button>
        <Button key="clear" plain onPress={() => clear($)}>
          {isArmed ? (
            <Text backgroundColor="error" color="inverseText" bold>
              {' Press again to clear '}
            </Text>
          ) : (
            <Text color="error">{' Clear '}</Text>
          )}
        </Button>
      </Box>
    </Box>
  )
}
