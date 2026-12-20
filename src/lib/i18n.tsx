import { createContext, ReactNode, useContext, useState } from 'react';

export type Lang = 'en' | 'ko';

const en = {
  common: {
    next: 'Next',
    back: 'Back',
    menu: 'Menu',
  },
  welcome: {
    title: 'Welcome',
    titleBack: 'Welcome back',
    continueEmail: 'Continue with email',
    haveAccount: 'I already have an account',
    noAccount: 'I don’t have an account',
    continueWith: (provider: string) => `Continue with ${provider}`,
  },
  auth: {
    signIn: 'Sign in',
    signUp: 'Sign up',
    email: 'Email',
    password: 'Password',
    confirm: 'Confirm Password',
    forgot: 'Forgot Password?',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    // "I agree to the {terms} and {privacy}"
    termsBefore: 'I agree to the ',
    terms: 'Terms of Service',
    termsMiddle: ' and ',
    privacy: 'Privacy Policy',
    termsAfter: '',
    marketing: 'I agree to receive marketing communications (optional)',
  },
  onboarding: {
    birthdayTitle: 'How old are you?',
    birthdayWhy: 'Why do I need to enter my birth date?',
    month: 'MM',
    day: 'DD',
    year: 'YYYY',
    nicknameTitle: 'What should we call you?',
    changeLater: 'You can change this anytime in settings',
    photoTitle: 'Add a profile photo',
    addPhoto: 'Add Photo',
    choosePhoto: 'Choose a profile photo',
    purposeTitle: 'What will you use for?',
    purposeCaption: 'We can customize your experience',
    purposes: {
      personal: 'for personal use',
      education: 'for education',
      work: 'for work',
      creative: 'for creative work',
    },
  },
  tabs: {
    home: 'Home',
    dashboard: 'Dashboard',
    history: 'History',
    connect: 'Connections',
    profile: 'Profile',
  },
  chat: {
    prompt: 'What can I do for you?',
    suggestions: ['Summarize my inbox', 'Plan my day', 'What is on my calendar?', 'Review my latest pull request'],
    placeholder: 'Ask duroma anything',
    message: 'Message',
    attach: 'Attach',
    send: 'Send',
    working: 'Working on it…',
    workingLabel: 'Agent is working',
    sources: 'Sources',
    connectTitle: (service: string) => `Connect ${service}`,
    connectAction: 'Connect',
    connectDone: 'Connected',
    errors: {
      network: 'I can’t reach the agent server. Check your connection and try again.',
      timeout: 'The agent took too long to answer. Please try again.',
      rate_limited: 'Too many requests right now. Wait a moment and try again.',
      blocked: 'I can’t help with that request.',
      failed: 'Something went wrong on the agent server. Please try again.',
    },
  },
  replies: {
    mail: 'I checked your inbox. 2 messages look urgent; want me to draft replies?',
    calendar: 'Your next meeting is at 2 PM. I can move it or add prep notes.',
    summary: 'Sure. Paste the text or a link and I will summarize it in a few lines.',
    fallback: 'Got it. I will work on that and let you know when it is done.',
  },
  seed: {
    inbox: {
      title: 'Summarize my inbox',
      me: 'Summarize my inbox from this morning',
      agent: 'You have 14 new emails. 3 need a reply today: the design review, the invoice from Studio K, and a meeting change from Mina.',
    },
    trip: {
      title: 'Plan a weekend in Busan',
      me: 'Plan a weekend in Busan for two',
      agent: 'Here is a 2-day plan: Saturday at Haeundae and Dongbaek Island, Sunday at Gamcheon Culture Village and Jagalchi Market.',
    },
    pr: {
      title: 'Review the onboarding PR',
      me: 'Review the onboarding pull request',
      agent: 'I left 4 comments. The main one: the birthday step accepts dates in the future.',
    },
    week: {
      title: 'What is on my calendar this week?',
      me: 'What is on my calendar this week?',
      agent: 'You have 6 events. Thursday is the busiest, with three meetings back to back from 1 PM.',
    },
  },
  dashboard: {
    title: 'Dashboard',
    greeting: (name: string) => `Good to see you, ${name}`,
    tasksDone: 'Tasks done',
    hoursSaved: 'Hours saved',
    activeAgents: 'Active agents',
    week: 'This week',
    tasks: (n: number) => `${n} tasks`,
    days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    agents: 'Agents',
    running: 'Running',
    paused: 'Paused',
    recent: 'Recent activity',
    activity: [
      'Email Assistant sent 2 replies',
      'Research Agent saved a summary',
      'Code Reviewer left 4 comments',
      'Schedule Planner updated your day',
    ],
  },
  agents: {
    research: { name: 'Research Agent', task: 'Summarizing 12 articles' },
    mail: { name: 'Email Assistant', task: 'Drafting 3 replies' },
    schedule: { name: 'Schedule Planner', task: 'Next run at 9:00' },
    review: { name: 'Code Reviewer', task: 'Reviewing pull request' },
  },
  history: {
    title: 'History',
    count: (n: number) => `${n} conversations`,
    newChat: 'New chat',
    search: 'Search conversations',
    today: 'Today',
    earlier: 'Earlier',
    none: 'No conversations found',
  },
  connections: {
    title: 'Connections',
    caption: (on: number, total: number) => `${on} of ${total} services connected to your agents`,
    connected: 'Connected',
    available: 'Available',
    connect: 'Connect',
    details: {
      gmail: 'Read and draft emails',
      calendar: 'See and plan events',
      drive: 'Search your files',
      slack: 'Read channels and send messages',
      notion: 'Read and write pages',
      github: 'Review pull requests',
    },
  },
  profile: {
    title: 'Profile',
    changePhoto: 'Change profile photo',
    defaultName: 'duroma user',
    noEmail: 'No email added',
    account: 'Account',
    nickname: 'Nickname',
    birthday: 'Birthday',
    notSet: 'Not set',
    useFor: 'Use for',
    nextOption: 'Switches to the next option',
    purposes: {
      personal: 'Personal',
      education: 'Education',
      work: 'Work',
      creative: 'Creative work',
    },
    preferences: 'Preferences',
    notifications: 'Notifications',
    memory: 'Agent memory',
    language: 'Language',
    on: 'On',
    off: 'Off',
    signOut: 'Sign out',
  },
  time: {
    now: 'now',
    minutes: (n: number) => `${n}m`,
    hours: (n: number) => `${n}h`,
    days: (n: number) => `${n}d`,
  },
};

export type Strings = typeof en;

const ko: Strings = {
  common: {
    next: '다음',
    back: '뒤로',
    menu: '메뉴',
  },
  welcome: {
    title: '환영합니다',
    titleBack: '다시 만나서 반가워요',
    continueEmail: '이메일로 계속하기',
    haveAccount: '이미 계정이 있어요',
    noAccount: '계정이 없어요',
    continueWith: (provider: string) => `${provider}로 계속하기`,
  },
  auth: {
    signIn: '로그인',
    signUp: '회원가입',
    email: '이메일',
    password: '비밀번호',
    confirm: '비밀번호 확인',
    forgot: '비밀번호를 잊으셨나요?',
    showPassword: '비밀번호 보기',
    hidePassword: '비밀번호 숨기기',
    termsBefore: '',
    terms: '서비스 이용약관',
    termsMiddle: ' 및 ',
    privacy: '개인정보 처리방침',
    termsAfter: '에 동의합니다',
    marketing: '마케팅 정보 수신에 동의합니다 (선택)',
  },
  onboarding: {
    birthdayTitle: '생년월일을 알려주세요',
    birthdayWhy: '생년월일은 왜 필요한가요?',
    month: '월',
    day: '일',
    year: '년도',
    nicknameTitle: '어떻게 불러드릴까요?',
    changeLater: '설정에서 언제든 바꿀 수 있어요',
    photoTitle: '프로필 사진을 추가하세요',
    addPhoto: '사진 추가',
    choosePhoto: '프로필 사진 선택',
    purposeTitle: '어디에 사용하실 건가요?',
    purposeCaption: '사용 목적에 맞게 맞춰드릴게요',
    purposes: {
      personal: '개인 용도',
      education: '학습 용도',
      work: '업무 용도',
      creative: '창작 용도',
    },
  },
  tabs: {
    home: '홈',
    dashboard: '대시보드',
    history: '기록',
    connect: '연동',
    profile: '프로필',
  },
  chat: {
    prompt: '무엇을 도와드릴까요?',
    suggestions: ['받은 메일 요약해줘', '오늘 일정 짜줘', '이번 주 일정 알려줘', '최근 PR 리뷰해줘'],
    placeholder: 'duroma에게 무엇이든 물어보세요',
    message: '메시지',
    attach: '첨부',
    send: '보내기',
    working: '작업 중…',
    workingLabel: '에이전트가 작업 중입니다',
    sources: '출처',
    connectTitle: (service: string) => `${service} 연결이 필요해요`,
    connectAction: '연결하기',
    connectDone: '연결됨',
    errors: {
      network: '에이전트 서버에 연결할 수 없어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      timeout: '응답이 너무 오래 걸려요. 다시 시도해 주세요.',
      rate_limited: '지금 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
      blocked: '그 요청은 도와드릴 수 없어요.',
      failed: '에이전트 서버에 문제가 생겼어요. 다시 시도해 주세요.',
    },
  },
  replies: {
    mail: '받은 메일함을 확인했어요. 급해 보이는 메일이 2개 있는데, 답장 초안을 써드릴까요?',
    calendar: '다음 회의는 오후 2시예요. 시간을 옮기거나 준비 메모를 추가할 수 있어요.',
    summary: '좋아요. 글이나 링크를 붙여 주시면 몇 줄로 요약해 드릴게요.',
    fallback: '알겠어요. 작업을 시작하고 끝나면 알려드릴게요.',
  },
  seed: {
    inbox: {
      title: '받은 메일 요약',
      me: '오늘 아침에 온 메일 요약해줘',
      agent: '새 메일이 14개 있어요. 오늘 답장이 필요한 건 3개예요: 디자인 리뷰, 스튜디오 K의 청구서, 그리고 미나 님의 회의 시간 변경.',
    },
    trip: {
      title: '부산 주말 여행 계획',
      me: '두 명이서 갈 부산 주말 여행 계획 짜줘',
      agent: '1박 2일 일정이에요: 토요일은 해운대와 동백섬, 일요일은 감천문화마을과 자갈치시장.',
    },
    pr: {
      title: '온보딩 PR 리뷰',
      me: '온보딩 PR 리뷰해줘',
      agent: '코멘트 4개를 남겼어요. 가장 중요한 건 생년월일 단계에서 미래 날짜도 입력된다는 점이에요.',
    },
    week: {
      title: '이번 주 일정',
      me: '이번 주 일정 알려줘',
      agent: '일정이 6개 있어요. 목요일이 가장 바쁜데, 오후 1시부터 회의가 세 개 연달아 있어요.',
    },
  },
  dashboard: {
    title: '대시보드',
    greeting: (name: string) => `반가워요, ${name} 님`,
    tasksDone: '완료한 작업',
    hoursSaved: '아낀 시간',
    activeAgents: '실행 중',
    week: '이번 주',
    tasks: (n: number) => `작업 ${n}개`,
    days: ['월', '화', '수', '목', '금', '토', '일'],
    agents: '에이전트',
    running: '실행 중',
    paused: '일시정지',
    recent: '최근 활동',
    activity: [
      '이메일 비서가 답장 2개를 보냈어요',
      '리서치 에이전트가 요약을 저장했어요',
      '코드 리뷰어가 코멘트 4개를 남겼어요',
      '일정 플래너가 오늘 일정을 업데이트했어요',
    ],
  },
  agents: {
    research: { name: '리서치 에이전트', task: '기사 12개 요약 중' },
    mail: { name: '이메일 비서', task: '답장 3개 작성 중' },
    schedule: { name: '일정 플래너', task: '다음 실행 9:00' },
    review: { name: '코드 리뷰어', task: 'PR 리뷰 중' },
  },
  history: {
    title: '기록',
    count: (n: number) => `대화 ${n}개`,
    newChat: '새 대화',
    search: '대화 검색',
    today: '오늘',
    earlier: '이전',
    none: '검색 결과가 없어요',
  },
  connections: {
    title: '연동',
    caption: (on: number, total: number) => `서비스 ${total}개 중 ${on}개가 에이전트와 연결됨`,
    connected: '연결됨',
    available: '연결 가능',
    connect: '연결',
    details: {
      gmail: '메일 읽기 및 초안 작성',
      calendar: '일정 확인 및 계획',
      drive: '파일 검색',
      slack: '채널 읽기 및 메시지 보내기',
      notion: '페이지 읽기 및 쓰기',
      github: 'PR 리뷰',
    },
  },
  profile: {
    title: '프로필',
    changePhoto: '프로필 사진 변경',
    defaultName: 'duroma 사용자',
    noEmail: '등록된 이메일 없음',
    account: '계정',
    nickname: '닉네임',
    birthday: '생년월일',
    notSet: '미설정',
    useFor: '사용 목적',
    nextOption: '다음 항목으로 바꿉니다',
    purposes: {
      personal: '개인',
      education: '학습',
      work: '업무',
      creative: '창작',
    },
    preferences: '설정',
    notifications: '알림',
    memory: '에이전트 기억',
    language: '언어',
    on: '켜짐',
    off: '꺼짐',
    signOut: '로그아웃',
  },
  time: {
    now: '방금',
    minutes: (n: number) => `${n}분`,
    hours: (n: number) => `${n}시간`,
    days: (n: number) => `${n}일`,
  },
};

export const strings: Record<Lang, Strings> = { en, ko };
export const languageNames: Record<Lang, string> = { en: 'English', ko: '한국어' };

function deviceLang(): Lang {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('ko') ? 'ko' : 'en';
  } catch {
    return 'en';
  }
}

const LocaleContext = createContext<{ lang: Lang; t: Strings; setLang: (lang: Lang) => void } | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(deviceLang);
  return <LocaleContext.Provider value={{ lang, t: strings[lang], setLang }}>{children}</LocaleContext.Provider>;
}

export function useT() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useT must be used inside LocaleProvider');
  return ctx;
}
