import { expect, test } from 'claude-code/testing'

import { bigItems, k, modelName, target, usedSkills, heat } from '../hooks/context'

test('내 메시지와 도구 호출을 큰 순서로 잡고, 결과만 담긴 줄은 세지 않는다', async () => {
  const items = bigItems(
    [
      { role: 'user', text: 'x'.repeat(400), toolUses: [] },
      {
        role: 'assistant',
        text: '',
        toolUses: [
          { tool: 'Read', input: { file_path: '/a/big.ts' }, text: 'y'.repeat(4000) },
          { tool: 'Bash', input: { command: 'ls' }, text: 'z' },
        ],
      },
      { role: 'user', text: 'w'.repeat(8000), toolUses: [], toolResults: [{}] },
    ],
    2,
  )
  expect(items.map(i => [i.label, i.detail])).toEqual([
    ['Read', 'big.ts'],
    ['You', ''],
  ])
})

test('도구마다 알아보기 쉬운 대상을 고른다', async () => {
  expect(target({ file_path: '/x/y/changes.tsx' })).toBe('changes.tsx')
  expect(target({ command: 'grep -n foo\nsecond line' })).toBe('grep -n foo')
  expect(target({ other: 1 })).toBe('')
  expect(bigItems([{ role: 'assistant', text: '', toolUses: [{ tool: 'mcp__srv__run', input: {} }] }])[0]?.label).toBe(
    'run',
  )
})

test('토큰 수를 짧게 쓴다', async () => {
  expect(k(999)).toBe('999')
  expect(k(1234)).toBe('1.2k')
  expect(k(84000)).toBe('84k')
  expect(k(1_000_000)).toBe('1M')
})

test('불러온 스킬을 짧은 이름으로, 같은 스킬은 한 번만, 불러온 순서대로', async () => {
  const skill = (name: string, chars: number) => ({ tool: 'Skill', input: { skill: name }, text: 'x'.repeat(chars) })
  const skills = usedSkills([
    {
      role: 'assistant',
      text: '',
      toolUses: [skill('plugin-authoring', 400), skill('mattpocock-skills:grilling', 40)],
    },
    { role: 'assistant', text: '', toolUses: [skill('plugin-authoring', 400), { tool: 'Read', input: {} }] },
  ])
  expect(skills).toEqual(['plugin-authoring', 'grilling'])
  expect(target({ skill: 'ponytail' })).toBe('ponytail')
})

test('모델 ID를 읽기 쉬운 이름으로', async () => {
  expect(modelName('claude-opus-5-5')).toBe('Opus 5.5')
  expect(modelName('custom-model')).toBe('custom-model')
})

test('숫자 색: 가장 큰 것 대비 절반 이상 빨강, 5분의 1 이상 노랑', async () => {
  expect(heat(1000, 1000)).toBe('error')
  expect(heat(300, 1000)).toBe('warning')
  expect(heat(100, 1000)).toBe(undefined)
  expect(heat(5, 0)).toBe(undefined)
})
