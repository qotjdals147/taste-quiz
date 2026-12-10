# 내 취향 맞히기 (taste-quiz)

앱팩(AppPack) 스낵 시리즈 — 20문항 우정·커플 시험지. 출제자가 먼저 답해 링크를 만들면,
링크를 받은 사람이 같은 문항에 답하고 점수·순위가 나온다.

- 배포(웹): https://taste-quiz.pages.dev (Cloudflare Pages, 앱팩 공용 계정)
- API: https://taste-quiz-api.simhyeonu8.workers.dev (Cloudflare Worker + KV)
- 저장소: `qotjdals147/taste-quiz`
- 포탈: https://apppack.pages.dev

## 흐름
1. **출제자** `/create/` — 닉네임 → 20문항 선택 → 공유 링크 생성
2. **풀이자** `/play/?q=<payload>` — 닉네임 → 20문항 → 마지막 제출 직후
   **"💸 200원 결제하고 다시 풀기" 모달 + 10초 카운트다운**
   - 10초 경과 또는 [취소하고 결과 등록] → 즉시 결과 등록
   - [200원 결제하고 다시 풀기] → 나이스페이 실결제 심사 중 안내 → "결과 확인하기"로 흐름 계속
3. **결과** — 점수/등급/문항별 비교 + 순위표 상위 5명과 내 순위
4. **순위표** `/board/?q=<payload>` — 참가자 전체 순위

정답(출제자 답 20개)은 서버에 저장하지 않고 **링크(payload)에 인코딩**한다.
서버에는 풀이자의 닉네임·점수·푼 시각만 남는다.

## API (Cloudflare Worker, `api/worker.js`)
| 메서드 | 경로 | 내용 |
|---|---|---|
| POST | `/api/result` | `{quiz, nick, answers[]}` → 서버가 정답과 비교해 점수 계산 후 KV 저장 `{ok, s, t}` |
| GET | `/api/results?q=` | `{ok, items:[{n,s,t}], count}` (점수 desc, 시간 asc) |
| GET | `/api/health` | `{ok, kv}` |

- KV 네임스페이스 `taste-quiz-results` = `9b97c1eef73640dc985dbad36c5a6b68`, 바인딩 `QUIZ_KV`
- 시험지당 최대 300건, 저장 TTL 1년, 본문 4KB 제한, 닉네임 2~10자 정제
- 점수는 서버가 계산(클라이언트가 보낸 점수를 신뢰하지 않음)
- CORS 허용: `taste-quiz.pages.dev`(+하위 도메인), `localhost`

배포:
```bash
cd projects/apppack-snacks/taste-quiz
CLOUDFLARE_API_TOKEN=... npx wrangler deploy     # wrangler.toml 사용 (KV id 포함)
```

## 구조
```
index.html        랜딩 + SEO + JSON-LD + 애드센스 슬롯 2개
styles.css        스타일(라이트/다크 자동)
data.js           20문항 원본(질문·보기 4개·태그)
common.js         payload base64url 인코딩/디코딩, API 호출, 등급, localStorage
create/ create.js 출제자 흐름
play/   play.js   풀이 흐름 + 10초 모달 + 결과/순위
board/  board.js  순위표
api/worker.js     Worker API (KV)
privacy/ terms/   방침·약관
```

- localStorage 키 `ap_taste_quiz_v1` (출제자 답안 초안, 풀이자 닉네임)
- AdSense `ca-pub-1889583966867923` (성민 님 본인 계정)

## 수정 방법
문항은 `data.js`만 고치면 된다(페이지가 그대로 읽음). 링크 형식은 `common.js`의
`encode`/`decode`가 단일 기준이며, 서버(`api/worker.js`의 `readQuiz`)도 같은 형식을 검증한다.
문항 수를 바꾸면 `TASTE.total`과 서버 `TOTAL`을 함께 바꿔야 한다.
