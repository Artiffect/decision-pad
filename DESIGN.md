# decision-pad

Claude Code 대화 옆에 항상 떠 있는 패널. 탭 세 개: Decide · Changes · Context.
개인용 Claude Code mod. 모델 호출 없음 (Compact 버튼만 `/compact` 자체 비용).

## 공통
- 대화 시작부터 항상 열림. fullscreen에서는 대화 옆에 붙음
- 처음 한 번은 `/decision-pad`로 직접 열어야 할 수 있음 (요청 없이 자동으로 열리려면 144열 이상)
- 패널 문구는 영어 (터미널에서 한글은 한 글자 2칸이라 칸 맞춤이 깨짐). 질문 내용은 답에 쓴 그대로
- 강조색은 탭과 같은 연보라 알약(`permission` 배경). 카드는 회색 둥근 테두리 (터미널은 테두리 색 지정을 무시)
- 질문이 오면 Decide 탭으로 전환, 보내면 보던 탭으로 복귀

## Decide
- 답이 끝날 때(`turn.complete`) 답 본문에서 두 형식만 인식 (추측 없음)
  - `❓ Q… - 제목: 질문` 블록 + `➡️ 추천` + `a) b)` 선택지
  - 한 줄씩 쓴 `a) …` 선택지
- 질문 카드: Q번호 알약, 진행 점(`●○`), 추천 줄
- 선택지 버튼(`a:` 키 표시): "이름: 설명"을 굵은 이름 / 흐린 설명 두 줄로 나눔, 추천은 초록 `*`
- 줄마다 왼쪽 막대: 평소 흐린 `▏`, 고르면 연보라 `▌` + 이름 연보라 배경 (패널 폭에 맞춰 줄을 직접 나눔, 한글 2칸)
- `✎ Write my own` 직접 입력
- 보내기 카드: `Note` 소제목 + 입력칸, 보낼 글 `→` 미리보기(고르거나 적었을 때만), ` ▶ Send ` 알약, 초록 `*` + `Use recommended`
- `Send`: 다 고르면 연보라 알약, 아니면 흐림. `* Use recommended`: 안 고른 질문을 추천으로 채워 전송
- 보내기: `$.prompt.submit` 바로 전송, 버튼 누름 근거(consent)로 사용자 턴으로 기록
- 질문 없을 때: `No pending decision`

## Changes
- 기준: 브랜치. `dev`, 없으면 `main`·`master`와의 merge-base 이후 바뀐 전부
  - dev·main 위에서 바로 작업 중이면 커밋 안 한 변경만
  - git이 아니면 이번 대화의 Edit·Write 기록으로 대신 (Bash로 바꾼 파일은 안 잡힘)
- 요약 카드: 브랜치 알약, `vs dev` 또는 `uncommitted`, 파일 수, `+줄 −줄`, `N uncommitted`
- 파일을 카드 두 장으로: `▍Uncommitted`(노랑 막대) / `▍Committed`(연보라 막대). 없는 카드는 안 그림. git이 아니면 `▍Edited this session` 한 장
- 폴더 트리 (폴더 하나뿐인 폴더는 한 줄로 합침, 폴더는 흐린 회색, `├ └ │` 선). 상태는 표시 글자 없이 파일 이름 색으로: 새 파일 초록 / 고친 파일 노랑 / 지운 파일 빨강(흐리게)
- 파일 줄은 버튼이라 왼쪽에 한 칸이 붙으므로 폴더 줄도 한 칸 띄워 선을 맞춤. 홈 폴더는 `~`, 긴 폴더·파일 이름은 가운데를 `…`로 줄임
- 폭 대응: 숫자 칸은 가장 긴 숫자에 맞춤. 카드 안 40칸 미만이면 막대, 26칸 미만이면 숫자를 뺌. 요약 줄은 글자를 쪼개지 않고 덩어리째 다음 줄로
- Context 탭도 카드 안 32칸 미만이면 분류 막대·`tokens` 단위·Largest 설명을 빼고, Memory 제목을 따로 한 줄로
- `/decision-pad changes`처럼 탭 이름을 주면 그 탭으로 열림
- 파일마다 오른쪽 정렬 `+줄 −줄`, 5칸 변경량 막대
- 이름 바꾸기는 삭제 + 추가로 보임. 새 파일 줄 수는 200개까지만 셈
- 갱신: 대화 시작, 답이 끝날 때, Edit·Write 직후, 탭을 누를 때
- 파일을 누르면 고른 편집기로 열기: `open -a "<앱>" <루트> <파일>`
- `Open in` 줄에서 Zed(기본) · Antigravity · Cursor · IntelliJ 중 고름. `$.store`에 저장돼 모든 대화에 유지

## Context
- 사용량 카드: 모델 알약, `N% used`(80% 노랑, 90% 빨강), 분류 색 막대, `48k / 400k tokens · 352k left`
- 기준 창은 상태 줄과 같은 자동 압축 창(`breakdown.rawMaxTokens`). 모델 전체 창(`context.window`)으로 나누면 상태 줄과 숫자가 달라짐
- 숫자는 차례가 끝날 때와 도구 실행이 끝날 때(5초에 한 번까지) 새로 받음
- 배경 초록은 쓰지 않음. 스킬 이름은 파랑 글씨
- `What's using it`: /context 분류 상위 4개 + `Other (N)`, 분류 색 막대 (`$.session.usage({ breakdown: 'summary' })`, 로컬 추정, 무료)
- `Loaded`: 이번 대화에서 불러온 스킬(이름만, 본문 크기는 알 수 없음), 지침 파일(CLAUDE.md 등)과 크기
- `Largest items (est.)`: 도구 호출(입력 + 결과)·내 메시지 크기 상위 5개, 글자 수 ÷ 4로 어림, 도구 종류별 색
- `Compact`: 바로 실행 (`$.session.compact()`, 답하는 중이면 거절 알림)
- `Clear`: 한 번 누르면 `Press again to clear`, 5초 안에 다시 누르면 `/clear`
- 갱신: 대화 시작, 답이 끝날 때, 탭을 누를 때

## 하지 않는 것
요약·로그·작업 그림, 승인 카드, 권한 `ask` 설정, 결정 기록 탭, diff 보기,
요금 한도·명령 버튼·PR 상태·테스트 결과 (필요해지면 추가)

## 파일 구조
```
.claude-plugin/plugin.json   이름·버전
hooks/hooks.json             { "modules": ["./register.tsx"] }
hooks/register.tsx           이벤트 연결, 탭 틀, 탭 전환
hooks/parse.ts               답에서 질문 읽기
hooks/choice.tsx             Decide 탭
hooks/git.ts                 바뀐 파일 모으기
hooks/changes.tsx            Changes 탭, Edit·Write 기록
hooks/context.tsx            Context 탭, Compact·Clear
types/index.d.ts             타입, PluginState 선언
tests/*.test.ts              파서·git 해석·트리·막대·컨텍스트 계산
```

## 개발
- 실행: `claude --plugin-dir ~/claude-mods/decision-pad` (저장하면 다시 불러옴)
- 검사: `claude plugin validate .`, `claude plugin test .`
- 저장 모양(`$.state`)을 바꾸면 atom의 `shape` 이름을 올린다 (안 올리면 예전 값을 읽다 화면이 깨짐)
- `$`를 넘기는 함수는 파일 맨 위에 선언한다 (validate 규칙)
- 설치 시 `~/.claude/CLAUDE.md` 질문 형식을 텍스트 방식(`❓ Q` + 비교표 + `a)`)으로 되돌림

## 색 규칙

- 카드 대제목: 흰색 굵게. 앞 막대(`▍`)는 카드마다 다른 색이고 제목과 같은 색을 쓰지 않음 (Using 파랑, Loaded 보라, Largest 분홍, Uncommitted 노랑, Committed 초록, Edited this session 분홍)
- 소제목(`Skills`, `Memory`, `Open in`, `Note`): 분홍(`bashBorder`) 굵게, 한 줄 따로, 내용은 3칸 들여쓰기
- 읽어야 할 이름(파일, 스킬, 분류, 선택지): 흰색 굵게. 보조 글(폴더, 설명, 명령): 흐린 회색
- 색은 의미 있는 곳에만: 파일 이름의 상태 색, `+`/`−`, 추천 `*`, 고른 선택지, 경고. 내용 글에 색을 칠하지 않음 (비슷한 푸른색이 겹쳐 뭉개짐)
- Decide 선택지 막대: 흐린 연보라 `▏`, 고르면 진한 연보라 `▌`. Send: 연보라 글씨, 다 고르면 연보라 배경 알약
- 배경 초록은 쓰지 않음. 초록은 추천 `*`, 더한 줄 `+`에만
- 탭 내용 상자는 패널 폭(`width`)을 꽉 채운다 (안 그러면 Decide 카드가 내용 폭만큼 줄어듦)
