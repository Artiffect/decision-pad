import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Tab } from '../types'
import { changesView, loadEditor, record, refresh } from './changes'
import { choiceView, load } from './choice'
import { contextView, refreshContext } from './context'
import { parse } from './parse'

const PANE = 'decision-pad'
const TITLE = 'decision-pad'

// 탭 순서
const TABS: { id: Tab; label: string }[] = [
  { id: 'choice', label: 'Decide' },
  { id: 'changes', label: 'Changes' },
  { id: 'context', label: 'Context' },
]

// 지금 보고 있는 탭. 다시 불러와도(reload) 유지된다.
const tab = atom({ plugin: 'decision-pad', key: 'tab' } as const, 'choice')
// 질문 때문에 선택 탭으로 바꾸기 전에 보던 탭
const returnTab = atom({ plugin: 'decision-pad', key: 'returnTab' } as const, '')

// 보낸 뒤 보던 탭으로 돌아간다
async function back($: EngineInterface) {
  let to: Tab | '' = ''
  await update($, returnTab, r => {
    to = r

    return '' as const
  })
  if (to) await update($, tab, () => to as Tab)
}

// 파일을 고친 직후: 기록하고 변경 탭을 새로 읽는다
async function afterEdit($: EngineInterface, path: string, existed: boolean) {
  await record($, path, existed)
  await refresh($)
}

// 도구가 끝날 때마다 컨텍스트 숫자를 새로 받되, 5초에 한 번까지만
let contextAt = 0
async function afterTool($: EngineInterface) {
  const now = Date.now()
  if (now - contextAt < 5000) return
  contextAt = now
  await refreshContext($)
}

export const register: Register = on => {
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    void afterTool($)

    return result
  })


  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const result = await next(e)
    await afterEdit($, e.file_path, true)

    return result
  })
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const existed = await $.fs.stat(e.file_path).then(
      () => true,
      () => false,
    )
    const result = await next(e)
    await afterEdit($, e.file_path, existed)

    return result
  })

  // 대화를 시작하면 /decision-pad 명령을 등록하고 패널을 연다
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'decision-pad',
      description: 'Open the panel (optional tab: decide, changes, context)',
    })
    void $.ui.open({ id: PANE, title: TITLE, columns: 56 })
    void refresh($) // 처음 한 번 모아 둔다
    void refreshContext($)
    void loadEditor($)

    return next(e)
  })

  // 자동으로 안 열렸을 때 직접 여는 명령
  // "/decision-pad changes"처럼 탭 이름을 주면 그 탭으로 연다
  on('command.run', { command: 'decision-pad' }, async ($, e) => {
    const want = TABS.find(t => t.label.toLowerCase() === e.args.trim().toLowerCase())
    if (want) await update($, tab, () => want.id)
    await $.ui.open({ id: PANE, title: TITLE, columns: 56 })

    return { text: 'Opened decision-pad.' }
  })

  // 메인 대화의 답이 끝나면 질문을 다시 읽는다 (하위 에이전트 답은 무시)
  on('turn.complete', async ($, e, next) => {
    if (!e.agentId && e.reason === 'answer') {
      const found = parse(e.answer ?? '')
      await load($, found)
      // 질문이 오면 선택 탭으로 바꾸고, 보던 탭을 기억한다
      if (found.length > 0) {
        let before: Tab = 'choice'
        await update($, tab, cur => {
          before = cur

          return 'choice' as const
        })
        if (before !== 'choice') await update($, returnTab, () => before)
      }
    }
    // 답이 끝날 때마다 새로 읽는다 (Bash로 바꾼 파일, 커밋 등)
    if (!e.agentId) {
      await refresh($)
      await refreshContext($)
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const current = await read($, tab)
    const width = Math.max(10, e.props.bodyColumns ?? 30)

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          {TABS.map(t => (
            <Button
              key={`tab-${t.id}`}
              plain
              onPress={async () => {
                await update($, tab, () => t.id)
                if (t.id === 'changes') await refresh($)
                if (t.id === 'context') await refreshContext($)
              }}
            >
              {t.id === current ? (
                <Text backgroundColor="permission" color="inverseText" bold>
                  {` ${t.label} `}
                </Text>
              ) : (
                <Text dimColor>{` ${t.label} `}</Text>
              )}
            </Button>
          ))}
        </Box>
        <Text dimColor>{'─'.repeat(width)}</Text>
        <Box marginTop={1} width={width} flexDirection="column">
          {current === 'choice' ? (
            await choiceView($, ui, width, () => back($))
          ) : current === 'changes' ? (
            await changesView($, ui, width)
          ) : (
            await contextView($, ui, width)
          )}
        </Box>
      </Box>
    )
  })
}
