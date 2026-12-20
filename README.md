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

## 구조

```
src/
  app/          화면 (Expo Router)
  components/   공통 UI
  lib/          상태
  theme/        글꼴, 색
assets/         Figma에서 내보낸 아이콘과 이미지
```

화면은 Figma 프레임(402 × 874) 기준 좌표를 그대로 씁니다. 폭이 402보다 좁은 기기에서는 프레임 전체가 비율대로 줄어듭니다.
