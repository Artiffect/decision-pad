# decision-pad

[English](README.md) · 한국어

Claude Code 옆에 띄워 두는 패널입니다. 탭은 세 개입니다.

- **Decide**: Claude가 답 끝에 질문을 남기면 선택지가 버튼으로 나옵니다. 하나를 고르고, 덧붙일 말을 적고, Send를 누르면 됩니다.
- **Changes**: 지금 브랜치에서 바뀐 파일을 트리로 보여 줍니다(`dev`, `main`, `master` 기준). 파일마다 더하고 뺀 줄 수가 나오고, 누르면 Zed, Antigravity, Cursor, IntelliJ 중 고른 편집기로 열립니다.
- **Context**: 컨텍스트 사용량, 무엇이 자리를 차지하는지, 불러온 스킬과 메모리 파일, 가장 큰 항목을 보여 줍니다. Compact와 Clear 버튼도 있습니다.

## 설치

```
claude plugin install decision-pad --marketplace Artiffect/decision-pad
```

대화를 시작하면 패널이 열립니다. 닫혔으면 `/decision-pad`로 다시 엽니다. `/decision-pad changes`, `/decision-pad context`처럼 탭을 골라 열 수도 있습니다.

## 질문 형식

Decide 탭은 Claude 답 끝에 있는 이 형식을 읽습니다.

```
❓ Q - 짧은 제목: 질문
a) 첫 번째 선택지 (추천)
b) 두 번째 선택지
```

질문이 여러 개면 `❓ Q1`, `❓ Q2`로 씁니다. 추천 선택지에는 `(추천)`이나 `(Recommended)`를 붙입니다. 질문 앞에 `➡️`로 시작하는 줄이 있으면 추천 이유로 보여 줍니다.

Claude가 이 형식으로 묻게 하려면 `CLAUDE.md`에 형식을 적어 두세요.

## 개발

```
claude plugin validate .
claude plugin test .
```

설계 메모는 `DESIGN.md`에 있습니다.
