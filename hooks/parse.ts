// 답 본문에서 질문과 선택지를 찾는다. 두 형식만 읽고 추측하지 않는다.
//  1) "❓ Q1 - 제목: 질문" 블록 + "➡️ 추천" 줄 + "a) b)" 선택지
//  2) 블록 밖에 한 줄씩 쓴 "a) b)" 선택지 (바로 앞 문장이 제목)
// 코드 블록(``` ~~~) 안은 건너뛴다. 마크다운 굵게(**)는 지우고 읽는다.

import type { Option, Question } from '../types'

const QUESTION = /^\u2753\uFE0F?\s*(Q\d*)\s*[-–—:]?\s*(.*)$/
const OPTION = /^([a-z])\)\s+(.+)$/
const RECOMMEND = /^\u27A1\uFE0F?\s*(.*)$/
const FENCE = /^(```|~~~)/
const MARK = /\s*\((?:추천|Recommended)[^)]*\)\s*$/

export function parse(answer: string): Question[] {
  const found: Question[] = []
  let block: Question | null = null
  let loose: Option[] = []
  let looseTitle = ''
  let lastText = ''
  let inFence = false

  const endLoose = () => {
    if (isRun(loose)) {
      found.push({ id: '', title: looseTitle, text: looseTitle, recommend: '', options: loose })
    }
    loose = []
  }

  for (const raw of answer.split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim()
    if (FENCE.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue

    const q = QUESTION.exec(line)
    if (q) {
      endLoose()
      block = toQuestion(q[1] ?? '', q[2] ?? '')
      found.push(block)
      continue
    }

    const o = OPTION.exec(line)
    if (o) {
      const option = toOption(o[1] ?? '', o[2] ?? '')
      if (block) block.options.push(option)
      else {
        if (loose.length === 0) looseTitle = lastText
        loose.push(option)
      }
      continue
    }

    endLoose()
    const r = RECOMMEND.exec(line)
    if (r && block) {
      block.recommend = (r[1] ?? '').replace(/^추천\s*[:：]?\s*/, '')
      continue
    }
    if (line === '---' || line.startsWith('#')) {
      block = null
      continue
    }
    if (line === '') continue
    // 선택지가 나온 뒤에 일반 글이 오면 그 블록은 끝
    if (block && block.options.length > 0) block = null
    else if (block) block.text += (block.text ? ' ' : '') + line
    lastText = line
  }
  endLoose()

  return found.filter(q => q.options.length === 0 || isRun(q.options))
}

function toQuestion(id: string, rest: string): Question {
  const cut = rest.indexOf(':')
  const title = cut < 0 ? rest : rest.slice(0, cut)
  const text = cut < 0 ? '' : rest.slice(cut + 1)

  return { id, title: title.trim(), text: text.trim(), recommend: '', options: [] }
}

function toOption(key: string, text: string): Option {
  return { key, label: text.replace(MARK, '').trim(), isRecommended: MARK.test(text) }
}

// a, b, c … 순서대로 2개 이상이어야 선택지로 본다
function isRun(options: Option[]): boolean {
  return options.length >= 2 && options.every((o, i) => o.key === String.fromCharCode(97 + i))
}
