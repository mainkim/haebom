# 해봄 (Haebom)

**가설에서 데이터까지, 코딩 없이.**

사회과학 연구자의 가설을 AI로 실제 온라인 실험으로 만들고, 설문과 행동 데이터를 하나의 Participant ID로 연결하는 노코드 연구 플랫폼입니다.

Founder: **김해인**

> DEMO / MOCK DATA — AI는 연구 타당성·IRB·논문 통과를 보장하지 않습니다.

---

## 60초 데모 플로우

1. `/studies/new` — 한국어로 연구 아이디어 입력
2. AI가 2×2 between-subject 초안 생성
3. 4조건 비교 + Measurement Map QA (누락 행동 측정 warning)
4. 수정 → Review → Approve → Publish
5. `/p/{joinCode}` 참가: 자극 · 버튼 클릭 · 설문
6. `/studies/{id}/data` — 동일 Participant ID에 click + survey 연결 확인
7. `participant_wide.csv` / `event_long.csv` / `codebook.csv` export

```bash
npm install
npm run demo:reset
npm run dev
```

Open `http://localhost:3000`

연구자 화면은 이메일 일회용 코드로 열립니다. `POST /api/haebom/auth/request-code`가 코드를 만들고, 프로덕션에서는 Resend(`RESEND_API_KEY`, `HAEBOM_AUTH_EMAIL_FROM`)로만 보냅니다. 코드 원문은 저장하지 않고, 프로덕션 JSON에도 넣지 않습니다. 검증에 성공하면 연구자 계정이 생기고 `haebom_researcher` httpOnly 쿠키와 bearer 토큰이 발급됩니다. 연구 조회·수정은 그 세션의 `ownerResearcherId`와 맞는 연구만 됩니다. 공유 `HAEBOM_ADMIN_KEY`는 연구 본문을 열지 않습니다. 로컬 `NODE_ENV=development`에서는 화면 확인용으로 `devCode`가 응답에 포함될 수 있습니다. `HAEBOM_AUTH_DEV_ECHO`는 프로덕션에 넣지 않습니다.

참가자 미니앱은 `GET /api/haebom/open`으로 공개된 연구의 제목·짧은 설명·예상 시간·참여 코드만 읽고, 참여는 `POST /api/participant`로 합니다. 두 경로 모두 키 없이 동작하고, 조건 배정·다른 참가자의 응답·연구자용 목록·토스 사용자 식별자는 내려주지 않습니다. `listing: "private"`인 연구는 목록에서 빠지고 참여 코드로만 들어옵니다.

---

## 핵심 원칙

- Qualtrics/Typeform 대체 폼 빌더가 **아님**
- 서버 사이드 equal randomization (client `Math.random`만으로 끝내지 않음)
- Published study version 직접 수정 금지 → 새 draft version
- Participant에게 condition/treatment/randomization 용어 비노출
- 배정된 condition의 stimulus만 서버에서 전달
- PII와 research data 분리 (email/name으로 join 금지)
- Raw data 삭제 금지 → Quality Flag → Review → Inclusion

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm test` | Unit tests |
| `npm run e2e:smoke` | Headless create→publish→join→export |
| `npm run seed:demo` | Seed published demo study |
| `npm run demo:reset` | Wipe DB + reseed demo |

---

## Stack

- Next.js App Router + TypeScript (연구자용 웹)
- 저장: `DATABASE_URL`이 있으면 Neon Postgres 문서 한 행, 없으면 `data/haebom.json` (로컬·테스트·e2e)
- 참가자 미니앱: `apps/haebom-participant` (Vite 정적 번들, `POST /api/participant`)
- Deterministic AI study generator (structured JSON; optional `OPENAI_API_KEY` noted but not required)

---

## Design source

클릭 프로토타입과 화면설계를 반영했습니다.

- `docs/haebom-web-screen-design.md` — 주요 화면 정의
- `reference/click-prototype/` — 원본 클릭 프로토타입
- `public/haebom-logo.png`, `public/haebom-symbol.png` — 원페이저 로고 원본 직접 사용

디자인 원칙: 흰 바탕 · 해봄 블루 · 민트(연구 안전) · 한 화면 한 과업 · AI 초안과 연구자 승인 상태 구분

---

## Legacy

이전 PlotLock CDR 데모는 `legacy/plotlock/`에 보존되어 있습니다.

---

## 수익모델

유료 구독 (개인 구독 / 연구실 구독). 14일 체험은 구독 전환용입니다. 참가자 보상비는 구독 요금과 별도. 현재 매출을 주장하지 않습니다.
