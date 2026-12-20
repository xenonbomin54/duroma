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

## AI 에이전트 (NVIDIA NIM + Cloudflare Workers)

채팅은 `worker/`의 Cloudflare Worker를 거쳐 NVIDIA NIM API를 호출합니다. NVIDIA API 키(`nvapi-…`, build.nvidia.com에서 발급)는 Worker의 secret으로만 두고 앱에는 넣지 않습니다.

```
앱 ──POST /chat──▶ Worker (키 보관, 시스템 프롬프트, 사용량 제한) ──▶ NIM /v1/chat/completions
                         └─ 모델이 필요하다고 판단하면 ──▶ Tavily 웹 검색
```

모델에게는 도구 두 개가 주어지고, 쓸지 말지는 모델이 질문을 보고 정합니다.

- `web_search`: 최신 정보(뉴스, 날씨, 가격, 일정 등)가 필요할 때 Tavily로 검색합니다. 앱은 답변 아래에 출처 링크를 보여 줍니다. `TAVILY_API_KEY`가 없으면 이 도구는 빠집니다.
- `request_connection`: 연결되지 않은 서비스(예: Slack)가 필요하면 연결을 요청합니다. 앱은 답변 아래에 연결 카드를 띄우고, 버튼을 누르면 연동 탭의 상태가 바뀝니다. 실제 서비스 인증(OAuth)은 아직 없습니다.

한 번의 요청에서 도구는 최대 두 차례까지 쓰고, 그다음에는 반드시 답하게 합니다.

### 로컬에서 실행

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars   # NVIDIA_API_KEY, TAVILY_API_KEY 입력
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
npx wrangler secret put NVIDIA_API_KEY
npx wrangler secret put TAVILY_API_KEY   # 웹 검색용, 선택 (tavily.com, 무료 월 1,000회)
npm run deploy                   # https://duroma-agent.<계정>.workers.dev
```

배포한 주소를 앱의 `EXPO_PUBLIC_AGENT_URL`에 넣습니다. 웹 버전을 다른 주소에서 띄우면 `worker/wrangler.jsonc`의 `ALLOWED_ORIGINS`에 그 주소를 추가하세요.

### 설정 (`worker/wrangler.jsonc`)

| 항목 | 기본값 | 설명 |
| --- | --- | --- |
| `NIM_MODEL` | `qwen/qwen4-35b-a3b` | 사용할 모델. 목록(`https://integrate.api.nvidia.com/v1/models`)에 있어도 계정에 따라 404가 날 수 있으니 바꾼 뒤 꼭 시험해 보세요 |
| `ALLOWED_ORIGINS` | `http://localhost:8081` | 호출을 허용할 웹 주소 (앱은 항상 허용) |
| `CLIENT_LIMITER` | IP당 1분에 10회 | 한 사용자가 한도를 다 쓰지 못하게 |
| `GLOBAL_LIMITER` | 전체 1분에 120회 | 전체 사용량(비용) 상한 |

사용량 제한은 Cloudflare Rate Limiting으로, 데이터센터마다 따로 세는 근사치입니다. 한도를 넘으면 `429`와 `Retry-After: 60`을 돌려주고, 앱은 "요청이 너무 많아요" 안내를 띄웁니다. 정확한 상한이 필요하면 NVIDIA 계정 쪽 한도도 함께 설정하세요.

## 구조

```
src/
  app/          화면 (Expo Router)
  components/   공통 UI
  lib/          상태
  theme/        글꼴, 색
assets/         Figma에서 내보낸 아이콘과 이미지
worker/         에이전트 Cloudflare Worker (NVIDIA NIM 프록시)
```

화면은 Figma 프레임(402 × 874) 기준 좌표를 그대로 씁니다. 폭이 402보다 좁은 기기에서는 프레임 전체가 비율대로 줄어듭니다.
