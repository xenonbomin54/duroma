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

## 로그인 (Supabase)

이메일과 비밀번호로 가입하고 로그인합니다. 세션은 기기에 저장되어 앱을 다시 열어도 유지되고, 닉네임·생년월일·사용 목적은 계정(`user_metadata`)에 저장됩니다. 프로필 사진은 아직 기기에만 남습니다.

1. [supabase.com](https://supabase.com)에서 프로젝트를 만들고, Project Settings → API에서 Project URL과 publishable(anon) 키를 복사합니다. 둘 다 공개해도 되는 값입니다. **service_role / secret 키는 앱이나 Worker 설정에 넣지 마세요.**
2. 앱의 `.env`에 넣습니다.
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<프로젝트>.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=<publishable 키>
   ```
3. 같은 두 값을 `worker/wrangler.jsonc`의 `SUPABASE_URL`, `SUPABASE_KEY`에 넣고 다시 배포합니다. 그러면 Worker는 로그인한 사용자만 받고, 사용량 제한과 하루 검색 횟수를 IP 대신 계정별로 셉니다.

4. Supabase 대시보드 → SQL Editor에서 [`supabase/migrations/20261220000000_conversations.sql`](supabase/migrations/20261220000000_conversations.sql)을 한 번 실행합니다. 대화와 메시지가 계정별로 저장되고, 각 사용자는 자기 기록만 읽고 쓸 수 있습니다(Row Level Security). 대시보드의 완료한 작업, 웹 검색, 최근 7일 그래프, 최근 활동은 이 기록에서 계산합니다.
5. 인증 메일: Authentication → Emails에서 SMTP를 연결한 뒤(기본 메일 서버는 템플릿을 바꿀 수 없음), "Confirm sign up" 템플릿에 [`supabase/templates/confirm-signup.html`](supabase/templates/confirm-signup.html)을 넣습니다. 메일의 코드를 앱의 이메일 인증 화면에 입력하면 가입이 끝납니다.

에이전트 실행 여부와 연동 선택은 계정의 `user_metadata.workspace`에 저장됩니다. 연동은 아직 실제 서비스 로그인(OAuth) 없이 선택만 저장합니다.

Authentication → Sign In / Providers에서 "Confirm email"이 켜져 있으면 가입 후 이메일 인증 화면으로 가고, 코드(또는 메일의 링크)로 인증해야 로그인할 수 있습니다. 둘 다 비워 두면 데모 모드로, 계정 없이 예시 대화와 함께 동작합니다(`.claude/launch.json`의 `web-demo`). 소셜 로그인 버튼은 아직 연결되지 않았습니다.

## Google 연동 (Gmail · 캘린더 · 드라이브 · 주소록)

이메일 비서와 일정 플래너, 드라이브 검색, 주소록 검색은 사용자의 Google 계정에 연결해 동작합니다. Google 로그인 한 번으로 네 서비스를 함께 요청하고, 사용자가 허용한 권한만큼만 연결됩니다. Google 로그인(OAuth)은 Worker가 처리하고, 받은 토큰은 `TOKEN_KEY`로 암호화해 KV `GOOGLE_TOKENS`에 계정별로 저장합니다. 앱에는 토큰이 오지 않습니다.

- 에이전트 도구: `gmail_search`, `gmail_read`, `calendar_list`, `drive_search`, `drive_read`, `contacts_search`(바로 실행), `gmail_send`, `calendar_create`(채팅에 확인 카드만 띄움).
- 메일 받는 사람은 `contacts_search`로 찾게 하고, 주소를 지어내지 않도록 시스템 프롬프트에 적어 두었습니다.
- Google 포토는 2025년 3월부터 외부 앱이 사진첩 전체를 읽을 수 없어서 연결하지 않습니다.
- 메일 보내기와 일정 만들기는 사용자가 카드의 버튼을 눌러야 `POST /actions/run`으로 실행됩니다. Worker가 카드 내용을 다시 검사합니다.
- 메일 본문은 다른 사람이 쓴 데이터라서, 그 안의 지시는 따르지 않도록 시스템 프롬프트에 적어 두었습니다.
- 대시보드에서 에이전트를 끄면 해당 도구가 빠집니다.
- 로그인한 계정에서만 동작합니다(데모 모드 제외).

설정 순서:

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만들고 **Gmail API**, **Google Calendar API**, **Google Drive API**, **People API**를 사용 설정합니다.
2. **OAuth 동의 화면**: User type은 External, 게시 상태는 **테스트**로 둡니다. 범위에 `gmail.readonly`, `gmail.send`, `calendar.events`, `drive.readonly`, `contacts.readonly`, `contacts.other.readonly`를 추가하고, **테스트 사용자**에 쓸 Google 계정을 넣습니다(최대 100명, 심사 불필요). 일반 공개에는 Google 보안 심사가 필요합니다.
3. **사용자 인증 정보 → OAuth 클라이언트 ID**: 유형은 **웹 애플리케이션**입니다. 승인된 리디렉션 URI에 `https://duroma-agent.duroma.workers.dev/oauth/google/callback`을 넣습니다(로컬 Worker로 시험하려면 `http://localhost:8787/oauth/google/callback`도 추가).
4. 비밀값 세 개를 Worker에 넣습니다(`worker/` 폴더에서):
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   openssl rand -base64 32 | npx wrangler secret put TOKEN_KEY
   ```
   `TOKEN_KEY`를 바꾸면 저장된 연결을 읽을 수 없게 되어 모두 다시 연결해야 합니다.
5. Supabase SQL Editor에서 `supabase/migrations/20261221000000_message_actions.sql`을 실행합니다(확인 카드 저장용 `actions` 열).

웹에서는 페이지가 Google로 이동했다가 `/oauth-done`으로 돌아옵니다. 그래서 앱 주소가 `ALLOWED_ORIGINS`에 있어야 합니다. 폰 앱은 `duroma://` 스킴으로 돌아오므로 개발 빌드가 필요하고, Expo Go의 `exp://` 주소는 받지 않습니다.

## AI 에이전트 (NVIDIA NIM + Cloudflare Workers)

채팅은 `worker/`의 Cloudflare Worker를 거쳐 NVIDIA NIM API를 호출합니다. NVIDIA API 키(`nvapi-…`, build.nvidia.com에서 발급)는 Worker의 secret으로만 두고 앱에는 넣지 않습니다.

```
앱 ──POST /chat──▶ Worker (키 보관, 시스템 프롬프트, 사용량 제한) ──▶ NIM /v1/chat/completions
                         └─ 모델이 필요하다고 판단하면 ──▶ Tavily 웹 검색
```

모델에게는 도구 두 개가 주어지고, 쓸지 말지는 모델이 질문을 보고 정합니다.

- `web_search`: 최신 정보(뉴스, 날씨, 가격, 일정 등)가 필요할 때 Tavily로 검색합니다. 앱은 답변 아래에 출처 링크를 보여 줍니다. `TAVILY_API_KEY`가 없으면 이 도구는 빠집니다.
- `request_connection`: 연결되지 않은 서비스(예: Slack)가 필요하면 연결을 요청합니다. 앱은 답변 아래에 연결 카드를 띄우고, 버튼을 누르면 연동 탭의 상태가 바뀝니다. 실제 서비스 인증(OAuth)은 아직 없습니다.

검색 횟수는 두 단계로 제한합니다.

- 질문당: 모델이 첫 검색 때 질문을 `quick`(간단, 검색 1회) 또는 `deep`(비교·여러 갈래 조사, 최대 3회)으로 표시하고, Worker가 그 한도를 넘는 검색을 막습니다. 도구를 쓴 뒤에는 반드시 답하게 합니다.
- 하루: 계정(데모 모드에서는 IP)마다 하루(UTC) 10회. 횟수는 KV `SEARCH_USAGE`에 저장하고, 한도를 넘으면 검색 없이 답합니다. KV는 즉시 일관되지 않아 동시에 보낸 요청은 한도를 조금 넘을 수 있습니다.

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
| `DAILY_SEARCH_LIMIT` | `10` | 계정(데모 모드에서는 IP)별 하루 웹 검색 횟수 (무료 플랜) |
| `SUPABASE_URL`, `SUPABASE_KEY` | 비어 있음 | 설정하면 로그인한 사용자만 호출 가능, 한도는 계정별 |
| `SEARCH_USAGE` | KV 네임스페이스 | 하루 검색 횟수 저장. 새 계정에 배포할 때는 `npx wrangler kv namespace create SEARCH_USAGE`로 만들고 id를 `wrangler.jsonc`에 넣습니다 |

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
