# Duroma

Duroma AI 앱. Expo(React Native)로 만들어서 iOS, Android, 웹에서 같이 돌아갑니다.

## 실행

```bash
npm install
npm run web      # 브라우저
npm run ios      # iOS 시뮬레이터
npm run android  # Android 에뮬레이터
```

## 화면

| 경로 | 화면 |
| --- | --- |
| `/` | 스플래시 |
| `/welcome` | Welcome |
| `/welcome-back` | Welcome back |
| `/sign-in` | 로그인 |
| `/sign-up` | 회원가입 |
| `/onboarding/birthday` | 생년월일 |
| `/onboarding/nickname` | 닉네임 |
| `/onboarding/photo` | 프로필 사진 |
| `/onboarding/purpose` | 사용 목적 |
| `/home` | 홈 (하단 탭: 채팅, Dashboard, History, Connections, Profile) |

## AI 에이전트 (Gemini + Cloudflare Workers)

채팅은 `worker/`의 Cloudflare Worker를 거쳐 Gemini API를 호출합니다. Gemini API 키는 Worker의 secret으로만 두고 앱에는 넣지 않습니다.

```
앱 ──POST /chat──▶ Worker (키 보관, 시스템 프롬프트) ──▶ Gemini generateContent
```

### 로컬에서 실행

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars   # GEMINI_API_KEY 입력
npm run dev                      # http://localhost:8787
```

앱 루트에 `.env`를 만들고 Worker 주소를 넣은 뒤 앱을 다시 시작합니다.

```bash
cp .env.example .env             # EXPO_PUBLIC_AGENT_URL=http://127.0.0.1:8787
```

`EXPO_PUBLIC_AGENT_URL`이 비어 있으면 앱은 미리 정해진 예시 답변을 씁니다.

### 배포

```bash
cd worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npm run deploy                   # https://duroma-agent.<계정>.workers.dev
```

배포한 주소를 앱의 `EXPO_PUBLIC_AGENT_URL`에 넣습니다. 웹 버전을 다른 주소에서 띄우면 `worker/wrangler.jsonc`의 `ALLOWED_ORIGINS`에 그 주소를 추가하세요. 모델은 같은 파일의 `GEMINI_MODEL`에서 바꿉니다.

## 구조

```
src/
  app/          화면 (Expo Router)
  components/   공통 UI
  lib/          상태
  theme/        글꼴, 색
assets/         Figma에서 내보낸 아이콘과 이미지
worker/         에이전트 Cloudflare Worker (Gemini 프록시)
```

화면은 Figma 프레임(402 × 874) 기준 좌표를 그대로 씁니다. 폭이 402보다 좁은 기기에서는 프레임 전체가 비율대로 줄어듭니다.
