import { expect, test } from 'claude-code/testing'

import { splitLabel, textWidth, wrapLines } from '../hooks/choice'
import { parse } from '../hooks/parse'

test('❓ 블록에서 제목·질문·추천·선택지를 읽는다', async () => {
  const [q] = parse(
    [
      '앞 설명',
      '❓ Q1 - 탭 모양: 어떤 모양으로 바꿀까요?',
      '➡️ 추천: 알약형',
      'a) 알약형 (추천)',
      'b) 밑줄형',
    ].join('\n'),
  )
  expect(q?.id).toBe('Q1')
  expect(q?.title).toBe('탭 모양')
  expect(q?.text).toBe('어떤 모양으로 바꿀까요?')
  expect(q?.recommend).toBe('알약형')
  expect(q?.options).toEqual([
    { key: 'a', label: '알약형', isRecommended: true },
    { key: 'b', label: '밑줄형', isRecommended: false },
  ])
})

test('블록 밖 a) b)는 바로 앞 문장을 제목으로 삼는다', async () => {
  const [q] = parse('어느 쪽으로 할까요?\na) 하나\nb) 둘')
  expect(q?.title).toBe('어느 쪽으로 할까요?')
  expect(q?.options.length).toBe(2)
})

test('코드 블록 안의 a) b)는 무시한다', async () => {
  expect(parse('```\na) 하나\nb) 둘\n```')).toEqual([])
})

test('선택지 "이름: 설명"을 둘로 나눈다', async () => {
  expect(splitLabel('패널에서 고르기: 바로 바뀜')).toEqual(['패널에서 고르기', '바로 바뀜'])
  expect(splitLabel('Zed로만 열기')).toEqual(['Zed로만 열기', ''])
})

test('한글은 2칸으로 세고 칸 수에 맞춰 줄을 나눈다', async () => {
  expect(textWidth('ab한글')).toBe(6)
  expect(wrapLines('요약 카드 안에 버튼', 10)).toEqual(['요약 카드', '안에 버튼'])
  expect(wrapLines('abcdefgh', 3)).toEqual(['abc', 'def', 'gh'])
  expect(wrapLines('', 5)).toEqual([])
})
