import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Answer, Question } from '../types'

type Ui = ReturnType<EngineInterface['ui']['resolve']>

// 저장 모양이 바뀌면 shape 이름을 올린다 (예전 값은 버려짐)
export const questions = atom({ plugin: 'decision-pad', key: 'questions' } as const, [], { shape: 'questions-1' })
export const answers = atom({ plugin: 'decision-pad', key: 'answers' } as const, {}, { shape: 'answers-1' })
export const step = atom({ plugin: 'decision-pad', key: 'step' } as const, 0)
export const extra = atom({ plugin: 'decision-pad', key: 'extra' } as const, '')
export const typing = atom({ plugin: 'decision-pad', key: 'typing' } as const, -1)

// 새 답이 오면 질문을 바꾸고 고른 것들을 비운다
export async function load($: EngineInterface, found: Question[]) {
  await update($, questions, () => found)
  await update($, answers, () => ({}))
  await update($, step, () => 0)
  await update($, extra, () => '')
  await update($, typing, () => -1)
}

// 보낼 글. 질문이 하나면 "a) 라벨", 여럿이면 줄마다 "Q1: a) 라벨". 덧붙일 말은 빈 줄 뒤에.
export function compose(list: Question[], picked: Record<string, Answer>, note: string): string {
  const lines = list.map((q, i) => {
    const a = picked[String(i)]
    const option = q.options.find(o => o.key === a?.key)
    const value = a?.typed ? a.typed : option ? `${option.key}) ${option.label}` : '—'
    const named = /^Q\d+$/.test(q.id) ? q.id : ''
    const head = named || (list.length > 1 ? `Q${i + 1}` : '')

    return head ? `${head}: ${value}` : value
  })

  return [lines.join('\n'), note.trim()].filter(Boolean).join('\n\n')
}

// "이름: 설명"이면 둘로 나눈다 (보내는 글은 원래 선택지 그대로)
export function splitLabel(label: string): [string, string] {
  const i = label.indexOf(': ')

  return i > 0 ? [label.slice(0, i), label.slice(i + 2)] : [label, '']
}

// 터미널 칸 수: 한글·한자·전각은 2칸
export function textWidth(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    const wide =
      (c >= 0x1100 && c <= 0x115f) ||
      (c >= 0x2e80 && c <= 0xa4cf) ||
      (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0xfe30 && c <= 0xfe4f) ||
      (c >= 0xff00 && c <= 0xff60) ||
      (c >= 0xffe0 && c <= 0xffe6) ||
      c >= 0x1f300
    n += wide ? 2 : 1
  }

  return n
}

// 막대를 줄마다 그리려고 직접 줄을 나눈다 (띄어쓰기 기준, 긴 단어는 자름)
export function wrapLines(text: string, cols: number): string[] {
  if (text === '') return []
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line === '' ? word : `${line} ${word}`
    if (textWidth(next) <= cols) {
      line = next
      continue
    }
    if (line !== '') lines.push(line)
    line = ''
    for (const ch of word) {
      if (textWidth(line + ch) > cols) {
        lines.push(line)
        line = ''
      }
      line += ch
    }
  }
  if (line !== '') lines.push(line)

  return lines
}

export const isDone = (list: Question[], picked: Record<string, Answer>) =>
  list.every((_, i) => Boolean(picked[String(i)]?.key || picked[String(i)]?.typed))

// width: 패널 본문 폭 (구분선 길이), onSent: 보낸 뒤 할 일 (보던 탭으로 돌아가기)
export async function choiceView($: EngineInterface, ui: Ui, width: number, onSent: () => Promise<void>) {
  const { Box, Text, Button, Input } = ui
  const list = await read($, questions)
  if (list.length === 0) return <Text dimColor>No pending decision</Text>

  const at = Math.min(await read($, step), list.length - 1)
  const q = list[at]!
  const picked = await read($, answers)
  const note = await read($, extra)
  const open = await read($, typing)
  const mine = picked[String(at)]

  // 고르면 다음 질문으로 넘어간다
  const pick = async (a: Answer) => {
    await update($, answers, all => ({ ...all, [String(at)]: a }))
    await update($, typing, () => -1)
    if (at < list.length - 1) await update($, step, () => at + 1)
  }
  const go = (to: number) => update($, step, () => Math.max(0, Math.min(list.length - 1, to)))

  const done = isDone(list, picked)
  // 안 고른 질문을 추천 답으로 채운 것
  const recommended: Record<string, Answer> = { ...picked }
  list.forEach((one, i) => {
    const best = one.options.find(o => o.isRecommended)
    if (!picked[String(i)] && best) recommended[String(i)] = { key: best.key }
  })
  const canRecommend = !done && isDone(list, recommended)

  // 사용자가 버튼을 눌러 보낸 턴으로 기록한다
  const send = async (picks: Record<string, Answer>) => {
    await $.prompt.submit({
      text: compose(list, picks, note),
      asUser: true,
      consent: 'Pressed Send in the decision-pad panel',
    })
    await load($, [])
    await onSent()
  }
  const hasPreview = Object.keys(picked).length > 0 || note.trim() !== ''

  return (
    <Box flexDirection="column" gap={1}>
      {/* 질문 카드 */}
      <Box flexDirection="column" borderStyle="round" paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Box flexDirection="row" gap={1}>
            {q.id !== '' && (
              <Text backgroundColor="permission" color="inverseText" bold>
                {` ${q.id} `}
              </Text>
            )}
            <Text bold>{q.title}</Text>
          </Box>
          {list.length > 1 && (
            <Box flexDirection="row">
              {list.map((_, i) => (
                <Text key={`dot-${i}`} color={i === at ? 'permission' : undefined} dimColor={i !== at}>
                  {i === at || picked[String(i)] ? '●' : '○'}
                </Text>
              ))}
            </Box>
          )}
        </Box>
        {q.text !== '' && q.text !== q.title && <Text>{q.text}</Text>}
        {q.recommend !== '' && (
          <Box flexDirection="row">
            <Text color="success">{'▎'}</Text>
            <Text dimColor>{q.recommend}</Text>
          </Box>
        )}
      </Box>

      {/* 선택지: 줄마다 왼쪽 막대. 고른 것은 연보라 굵은 막대 + 이름 배경 */}
      <Box flexDirection="column" gap={1}>
        {q.options.map(o => {
          const on = mine?.key === o.key
          const [name, detail] = splitLabel(o.label)
          // 버튼 앞 칸(1) + "a: "(3) + 막대와 띄움(2)을 빼고 남은 폭
          const cols = Math.max(8, width - 7)
          const names = wrapLines(name, cols)
          const lastFits = textWidth(names[names.length - 1]!) + 2 <= cols
          const bar = <Text color="permission" dimColor={!on}>{on ? '▌ ' : '▏ '}</Text>
          const rec = <Text color="success" bold>{' *'}</Text>

          return (
            <Button key={`opt-${at}-${o.key}`} plain hotkey={o.key} onPress={() => pick({ key: o.key })}>
              <Box flexDirection="column">
                {names.map((line, i) => (
                  <Box key={`n-${i}`} flexDirection="row">
                    {bar}
                    {on ? (
                      <Text backgroundColor="permission" color="inverseText" bold>
                        {line}
                      </Text>
                    ) : (
                      <Text bold>
                        {line}
                      </Text>
                    )}
                    {o.isRecommended && lastFits && i === names.length - 1 && rec}
                  </Box>
                ))}
                {o.isRecommended && !lastFits && (
                  <Box flexDirection="row">
                    {bar}
                    {rec}
                  </Box>
                )}
                {wrapLines(detail, cols).map((line, i) => (
                  <Box key={`d-${i}`} flexDirection="row">
                    {bar}
                    <Text dimColor>{line}</Text>
                  </Box>
                ))}
              </Box>
            </Button>
          )
        })}
        <Button key={`typed-${at}`} plain onPress={() => update($, typing, () => at)}>
          {mine?.typed ? (
            <Text backgroundColor="permission" color="inverseText" bold>
              {` ✎ ${mine.typed} `}
            </Text>
          ) : (
            <Text dimColor>{' ✎ Write my own'}</Text>
          )}
        </Button>
        {open === at && (
          <Input
            key={`input-${at}`}
            placeholder="Type and press Enter"
            value={mine?.typed ?? ''}
            autoFocus
            onSubmit={v => (v.trim() ? pick({ typed: v.trim() }) : update($, typing, () => -1))}
          />
        )}
      </Box>

      {list.length > 1 && (
        <Box flexDirection="row" justifyContent="space-between">
          <Button key="prev" plain dimColor={at === 0} onPress={() => go(at - 1)}>
            ◀ Prev
          </Button>
          <Button key="next" plain dimColor={at === list.length - 1} onPress={() => go(at + 1)}>
            Next ▶
          </Button>
        </Box>
      )}

      {/* 보내기 카드: 덧붙일 말, 보낼 글, 버튼 */}
      <Box flexDirection="column" borderStyle="round" paddingX={1}>
        <Text color="bashBorder" bold>
          Note
        </Text>
        <Input
          key="extra"
          placeholder="(optional)"
          value={note}
          onInput={v => update($, extra, () => v)}
          onSubmit={v => update($, extra, () => v)}
        />
        {hasPreview && <Text dimColor>{'─'.repeat(Math.max(4, width - 4))}</Text>}
        {hasPreview &&
          compose(list, picked, note)
            .split('\n')
            .map((line, i) => (
              <Box key={`pv-${i}`} flexDirection="row">
                <Text dimColor>{'→ '}</Text>
                <Text dimColor>{line}</Text>
              </Box>
            ))}
        <Text> </Text>
        <Box flexDirection="row" gap={2}>
          {/* 다 고르면 연보라 알약, 아니면 흐린 글씨 */}
          <Button
            key="send"
            plain
            onPress={() => (done ? send(picked) : $.ui.toast('Some questions are unanswered'))}
          >
            {done ? (
              <Text backgroundColor="permission" color="inverseText" bold>
                {' ▶ Send '}
              </Text>
            ) : (
              <Text color="permission" bold>
                {' ▶ Send '}
              </Text>
            )}
          </Button>
          {canRecommend && (
            <Button key="all-recommended" plain onPress={() => send(recommended)}>
              <Text>
                <Text color="success" bold>
                  {'* '}
                </Text>
                <Text color="permission">Use recommended</Text>
              </Text>
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  )
}
