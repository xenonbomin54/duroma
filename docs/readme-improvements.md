# README 개선 제안

`main`의 `README.md`를 실제 저장소 내용과 대조한 결과, 아래 4가지를 수정할 것을 제안합니다.

## 1. 라우트 표에 누락된 화면 3개 추가

`src/app/`에 실제 존재하지만 라우트 표에 없는 화면입니다.

| 경로 | 파일 | 설명 |
| --- | --- | --- |
| `/language` | `src/app/language.tsx` | 언어 선택 |
| `/oauth-done` | `src/app/oauth-done.tsx` | OAuth 완료 후 복귀 화면 |
| `/verify-email` | `src/app/verify-email.tsx` | 이메일 인증 |

## 2. Worker 설정 파일 이름 수정

리드미에는 `worker/wrangler.json`으로 적혀 있으나, 저장소에 실존하는 파일은 **`worker/wrangler.jsonc`** 입니다. 2곳에서 수정이 필요합니다.

## 3. `npm run typecheck` 안내 추가

`package.json`에 `"typecheck": "tsc --noEmit"` 스크립트가 있습니다. 실행(Running) 섹션에 추가하면 좋습니다.

```bash
npm run typecheck
```

## 4. 프로젝트 구조 트리에 누락된 디렉터리 추가

루트에 실존하지만 구조 트리에 없는 항목입니다.

- `supabase/` — DB 마이그레이션
- `.claude/` — 에이전트 설정

## 참고: 라이선스

리드미에 라이선스 섹션을 넣기 전에, 루트에 `LICENSE` 파일이 아직 없습니다. 파일을 먼저 추가하는 것이 선행되어야 합니다.
