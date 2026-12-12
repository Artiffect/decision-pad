export type Tab = 'choice' | 'changes' | 'context'

export type EditorId = 'zed' | 'antigravity' | 'cursor' | 'intellij'

export type Option = { key: string; label: string; isRecommended: boolean }

export type Question = {
  id: string // 'Q1', 'Q', 블록 밖 선택지는 ''
  title: string // ':' 앞 짧은 제목
  text: string // ':' 뒤 질문
  recommend: string // 추천 줄
  options: Option[]
}

// 질문 하나의 답: 선택지 글자 또는 직접 적은 글
export type Answer = { key?: string; typed?: string }

// 바뀐 파일 하나
export type Change = {
  path: string // 저장소 루트 기준
  status: 'added' | 'modified' | 'deleted'
  add: number // 더한 줄
  del: number // 뺀 줄
  committed: boolean // false면 커밋 안 한 변경이 있음
}

// 변경 탭이 보여 줄 것
export type Snapshot = {
  root: string // git 루트, git이 아니면 대화 폴더
  isGit: boolean
  branch: string
  base: string // 비교 기준 브랜치. ''이면 커밋 안 한 것만 봄
  files: Change[]
}

// 컨텍스트 탭이 보여 줄 것
export type ContextSnap = {
  model: string
  tokens: number // 지금 쓴 양
  window: number // 전체 창 크기, 0이면 아직 못 읽음
  percent: number
  categories: { name: string; tokens: number; color: string }[] // 큰 순서
  items: { label: string; detail: string; tokens: number }[] // 큰 항목 상위 5개 (추정)
  skills: string[] // 이번 대화에서 불러온 스킬, 불러온 순서 (본문 크기는 알 수 없어 이름만)
  memory: { name: string; type: string; tokens: number }[] // 매번 읽히는 지침 파일
}

declare module 'claude-code' {
  interface PluginState {
    'decision-pad': {
      tab: Tab
      questions: Shaped<Question[]> // 마지막 답에서 찾은 질문
      answers: Shaped<Record<string, Answer>> // 질문 순번 → 답
      step: number // 지금 보는 질문 순번
      extra: string // 덧붙일 말
      typing: number // ✎ 입력칸이 열린 질문 순번, 없으면 -1
      returnTab: Tab | '' // 질문 때문에 선택 탭으로 바꾸기 전에 보던 탭
      changes: Shaped<Snapshot> // 마지막으로 모은 변경
      context: Shaped<ContextSnap> // 마지막으로 읽은 사용량
      editor: EditorId // 파일을 열 편집기 (모든 대화에 유지하려고 $.store에도 저장)
      clearArmed: boolean // Clear를 한 번 눌러 확인을 기다리는 중
      touched: Shaped<Change[]> // git이 아닐 때: 이번 대화에서 Edit/Write로 고친 파일 (절대 경로)
    }
  }
}
