import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

export type Lang = 'en' | 'ko';

const en = {
  common: {
    next: 'Next',
    back: 'Back',
    menu: 'Menu',
  },
  language: {
    title: 'Language',
    caption: 'Menus and the agent’s answers use this language.',
    names: { ko: 'Korean', en: 'English' },
  },
  plan: {
    title: 'Plan',
    names: { free: 'Free plan', plus: 'Plus plan', pro: 'Pro plan' },
    freeShort: 'Free',
    perDay: 'Per day',
    resets: (time: string) => `Resets daily at ${time}`,
    searches: 'Web searches today',
    searchesFull: 'Used up for today. Answers come without web search until the reset.',
    messages: 'Messages today',
    messagesFull: 'Used up for today. You can chat again after the reset.',
    browser: 'Website tasks today',
    browserFull: 'Used up for today. duroma can’t open websites until the reset.',
    unlimited: (used: number) => `${used} · Unlimited`,
    connections: 'Apps you can connect',
    connectionsLimit: (n: number | null) => (n === null ? 'No limit' : `${n}`),
    rows: [
      { name: 'Messages', free: '50', plus: '300', pro: '1,000' },
      { name: 'Web searches', free: '10', plus: '100', pro: '500' },
      { name: 'Website tasks', free: '3', plus: '20', pro: '100' },
      { name: 'Apps', free: '5', plus: '20', pro: '50' },
      { name: 'Reply drafts', free: '3 a day', plus: 'Every email', pro: 'Every email' },
      { name: 'Briefing now', free: 'Once a day', plus: 'Any time', pro: 'Any time' },
    ],
    paidSoon: 'Plus and Pro are coming soon. The morning briefing stays free.',
    paidActive: (name: string) => `You’re on ${name}. Thanks!`,
    more: 'See plans',
  },
  menu: {
    newChat: 'New chat',
    history: 'Chat history',
    usage: 'Plan and usage',
    connections: 'Connections',
    language: 'Language',
    close: 'Close menu',
  },
  recent: {
    open: 'Recent chats',
    close: 'Close recent chats',
    empty: 'No chats yet.',
    all: 'See all chats',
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
    working: 'One moment…',
    verifyTitle: 'Verify your email',
    verifySent: (email: string) => `We sent a code to ${email}.\nEnter it below to finish signing up.`,
    verifyCode: 'Verification code',
    verify: 'Verify',
    resend: 'Send a new code',
    resendIn: (s: number) => `Send a new code in ${s}s`,
    resent: 'A new code is on its way.',
    verifyLinkHint: 'Opened the link in the email instead? This screen moves on by itself.',
    notConfirmed: 'Your email isn’t verified yet. Enter the code we sent you.',
    resetSent: 'If an account exists for that email, a reset link is on its way.',
    enterEmailForReset: 'Enter your email above, then tap this again.',
    errors: {
      invalid_email: 'Enter a valid email address.',
      weak_password: 'Use at least 8 characters for your password.',
      password_mismatch: 'The passwords don’t match.',
      terms_required: 'Please agree to the Terms of Service and Privacy Policy.',
      wrong_credentials: 'The email or password is incorrect.',
      email_not_confirmed: 'Confirm your email first: open the link we sent you.',
      user_exists: 'An account with this email already exists. Sign in instead.',
      too_many: 'Too many attempts. Wait a minute and try again.',
      invalid_code: 'That code isn’t right. Check the email and try again.',
      // Supabase answers a wrong code and an expired one the same way.
      code_expired: 'That code is wrong or has expired. Check the email, or tap “Send a new code”.',
      network: 'Can’t reach the server. Check your connection.',
      failed: 'Something went wrong. Please try again.',
    },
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
    placeholder: 'Ask duroma anything',
    message: 'Message',
    attach: 'Attach photos',
    imageTitle: 'Photo',
    removeImage: 'Remove photo',
    openImage: 'Open photo',
    closeImage: 'Close',
    send: 'Send',
    working: 'Working on it…',
    workingLabel: 'Agent is working',
    // What the agent is doing while an answer is being made.
    tool: (tool: string, query?: string) =>
      tool === 'web_search'
        ? query
          ? `Searching “${query}”…`
          : 'Searching the web…'
        : tool === 'gmail_send' || tool === 'calendar_create' || tool === 'drive_create_doc'
          ? 'Preparing a card…'
          : tool.startsWith('gmail_')
            ? 'Checking Gmail…'
            : tool.startsWith('calendar_')
              ? 'Checking your calendar…'
              : tool.startsWith('drive_')
                ? 'Looking in Drive…'
                : tool.startsWith('contacts_')
                  ? 'Looking up contacts…'
                  : tool === 'apps_search'
                    ? 'Looking through your apps…'
                    : tool === 'apps_run'
                      ? 'Working in your app…'
                      : tool === 'vision_fallback'
                        ? 'Reading your photo…'
                        : tool === 'browser_open'
                          ? query
                            ? `Opening ${query}…`
                            : 'Opening the website…'
                          : tool === 'browser_click'
                            ? 'Clicking on the website…'
                            : tool === 'browser_type' || tool === 'browser_select'
                              ? 'Filling in on the website…'
                              : tool.startsWith('browser_')
                                ? 'Looking through the website…'
                                : 'Working on it…',
    sources: 'Sources',
    connectTitle: (service: string) => `Connect ${service}`,
    connectAction: 'Connect',
    connectDone: 'Connected',
    connectedNote: (service: string) => `${service} connected`,
    connectFailed: (service: string) => `Couldn’t open the ${service} connect page. Try again in a moment.`,
    secure: {
      loginTitle: (site: string) => `Sign in to ${site}`,
      cardTitle: (site: string) => `Payment details for ${site}`,
      codeTitle: (site: string) => `Verification code for ${site}`,
      note: (site: string) => `Goes straight into ${site}. The AI never sees it.`,
      fields: {
        username: 'ID or email',
        password: 'Password',
        code: 'Verification code',
        card_number: 'Card number',
        card_expiry: 'Expiry (MM/YY)',
        card_cvc: 'CVC',
        card_name: 'Name on card',
      },
      save: 'Save this login (encrypted)',
      fill: 'Fill in',
      handoffTitle: (site: string) => `Your turn on ${site}`,
      handoffNote: 'Opens the agent’s browser. Do this step there, then press Done and come back.',
      handoffSaved: 'You stay signed in to this site for next time (delete it in Connections).',
      open: 'Open browser',
      finished: 'I’m done',
      handedBack: 'Back to the agent',
      approveTitle: (site: string) => `Approve on ${site}`,
      approve: 'Approve',
      cancel: 'Cancel',
      sending: 'Sending…',
      sent: 'Sent securely',
      approved: 'Approved',
      cancelled: 'Cancelled',
      expired: 'This request expired. Ask again.',
      failed: 'Could not send. Try again.',
    },
    action: {
      emailTitle: 'Email ready to send',
      eventTitle: 'Event ready to add',
      docTitle: 'New Google Doc',
      save: 'Save to Drive',
      saved: 'Saved to your Drive',
      open: 'Open',
      to: 'To',
      cc: 'Cc',
      guests: 'Guests',
      noSubject: '(no subject)',
      send: 'Send',
      add: 'Add to calendar',
      cancel: 'Cancel',
      working: 'Wait…',
      sent: 'Sent',
      added: 'Added to your calendar',
      cancelled: 'Cancelled',
      failed: 'That didn’t work. Try again, or check that Google is still connected.',
      appTitle: (app: string) => `Ready to run in ${app}`,
      run: 'Run',
      ran: 'Done',
      appFailed: 'That didn’t work. Try again, or check the app is still connected in Connections.',
    },
    errors: {
      network: 'I can’t reach the agent server. Check your connection and try again.',
      timeout: 'The agent took too long to answer. Please try again.',
      rate_limited: 'Too many requests right now. Wait a moment and try again.',
      daily_limit: 'You’ve used today’s free messages. They reset at midnight UTC; see Profile for your usage.',
      blocked: 'I can’t help with that request.',
      unauthorized: 'Your session has ended. Sign in again to keep chatting.',
      images_unavailable: 'Photos can’t be read right now (the AI provider’s image check is down). Try the photo again in a little while; text messages still work.',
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
  automation: {
    title: 'Automation',
    briefing: 'Daily briefing',
    briefingNote: (time: string) => `Every day at ${time}: reads your mail, messages and calendar, sums up today and drafts replies.`,
    drafts: 'Drafts for new mail',
    draftsFree: (n: number) => `Checks new mail every hour and drafts replies for up to ${n} emails a day.`,
    draftsPaid: 'Checks new mail every 10 minutes and drafts replies.',
    freeNote: 'Free plan: briefing once a day, drafts hourly with a daily cap. “Get one now” works once a day each.',
    on: 'On',
    off: 'Off',
    runNow: 'Get one now',
    running: 'Writing… (up to a minute)',
    empty: 'No briefings yet.',
    nothing: 'Nothing new to report (or no mail or calendar connected).',
    limit: 'On the free plan you can get one now once a day.',
    busy: 'One is already being written.',
    failed: 'It couldn’t be made. Try again in a moment.',
    drafted: (n: number) => `${n} draft${n > 1 ? 's' : ''}`,
    remove: 'Delete',
    today: 'Briefing',
    every: (time: string) => `Daily at ${time}`,
    pickTime: 'Change the time',
    turnOff: 'Turn off',
    turnOn: 'Get it every morning',
    offNote: 'Each morning duroma reads your mail and calendar, sums up the day and drafts the replies.',
    firstAt: (time: string) => `Your first briefing comes at ${time}. Don’t want to wait? Get one now.`,
    needsConnect: 'Connect mail or a calendar and duroma can write you a briefing.',
    goConnect: 'Connect',
    open: 'Read',
    again: 'Get a new one',
    results: 'Automations',
    draftsShort: 'Draft replies to new mail',
    arrived: 'Your briefing is here',
    unread: (n: number) => `${n} new`,
  },
  dashboard: {
    title: 'Dashboard',
    greeting: (name: string) => `Good to see you, ${name}`,
    tasksDone: 'Tasks done',
    searches: 'Web searches',
    connectedApps: 'Connected',
    week: 'Last 7 days',
    tasks: (n: number) => (n === 1 ? '1 task' : `${n} tasks`),
    days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    can: 'Features',
    tryIt: 'Try',
    connect: 'Connect',
    caps: {
      research: { name: 'Search and sum up', prompt: 'Sum up today’s top news' },
      mail: { name: 'Mail', off: 'Connect Gmail or Naver Mail to read and answer mail', prompt: 'Sum up my unread mail' },
      schedule: { name: 'Calendar', off: 'Connect Google Calendar to plan your day', prompt: 'What is on my calendar today?' },
      browser: { name: 'Work on websites', note: 'Opens sites and clicks, types and deletes for you', prompt: 'Find the cheapest 2L bottled water online' },
      apps: { name: 'Other apps', off: 'Slack, Notion, GitHub and 1000+ more', prompt: (app: string) => `What is new in ${app}?` },
    },
    on: (names: string) => `${names} connected`,
    recent: 'Recent activity',
    noActivity: 'Nothing yet. Ask duroma something and it shows up here.',
    loading: 'Loading…',
    searched: (n: number) => (n === 1 ? 'Searched 1 page' : `Searched ${n} pages`),
    answered: 'Answered',
    searchesToday: (used: number, limit: number | null) =>
      limit === null ? `${used} web searches today · unlimited` : `${used} of ${limit} web searches used today`,
  },
  agents: {
    research: { name: 'Research Agent', task: 'Searches the web and sums it up' },
    mail: { name: 'Email Assistant', task: 'Drafts and sorts your email' },
    schedule: { name: 'Schedule Planner', task: 'Plans your day' },
    review: { name: 'Code Reviewer', task: 'Reviews pull requests' },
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
    caption: (on: number, total: number) => `${on} of ${total} connected`,
    connected: 'Connected',
    available: 'Available',
    connect: 'Connect',
    working: 'Wait…',
    googleNote: 'Google services connect and disconnect together.',
    plan: (used: number, limit: number) => `Free plan: ${Math.min(used, limit)} of ${limit} connections used. Your Google account counts as one.`,
    limitReached: (limit: number | null) =>
      `The free plan allows ${limit ?? 'a few'} connections. Disconnect one to add another.`,
    moreApps: 'More apps',
    naver: {
      title: 'Connect Naver Mail',
      steps: [
        'In Naver Mail, open Settings → POP3/IMAP and turn on IMAP/SMTP.',
        'If you use 2-step verification, create an app password in your Naver ID’s security settings and use it below.',
      ],
      user: 'Naver ID',
      password: 'Password or app password',
      note: 'Checked with Naver, then kept encrypted on the agent server. Read only: duroma can’t send or delete mail.',
      connect: 'Connect',
      cancel: 'Cancel',
      working: 'Checking with Naver…',
      login: 'Naver refused the login. Check the ID and password, and that IMAP is on.',
      failed: 'Naver couldn’t be reached. Try again.',
      done: (email: string) => `Naver Mail connected (${email}).`,
      choose: 'How do you want to connect?',
      byLogin: 'Sign in to Naver',
      byLoginNote: 'You sign in yourself on Naver’s own page. duroma keeps no password, and can read, delete and sort your mail.',
      recommended: 'Recommended',
      byImap: 'Connect with IMAP',
      byImapNote: 'Turn on IMAP in Naver Mail settings, then enter your ID and password. Faster to read, and included in your morning briefing.',
      other: 'Other way',
      loginPrompt: 'Connect my Naver Mail by signing in to Naver.',
      loginConnected: 'Connected by signing in to Naver',
    },
    logins: {
      title: 'Saved website logins',
      note: 'The agent uses these to sign in when it browses for you. Passwords are encrypted and never shown to the AI.',
      empty: 'None yet. When the agent asks you to sign in to a site, you can save the login.',
      remove: 'Delete',
      sessions: 'Signed-in sites',
      sessionsNote: 'The agent’s browser stays signed in to these sites. Delete one to sign it out.',
    },
    searchApps: 'Search apps',
    noApps: 'No apps found.',
    moreResults: 'Show more',
    appResult: {
      connected: (app: string) => `${app} is connected.`,
      cancelled: (app: string) => `Connecting ${app} was cancelled.`,
      error: (app: string) => `${app} couldn’t be connected. Please try again.`,
      unsupported: (app: string) => `${app} can’t be connected in duroma yet.`,
    },
    result: {
      connected: 'Google is connected. Your agents can now use the services you allowed.',
      cancelled: 'Google sign-in was cancelled.',
      scopes: 'No permission was allowed on Google’s screen. Tick the services you want and try again.',
      error: 'Google couldn’t be connected. Please try again.',
      failed: 'That didn’t work. Check your connection and try again.',
    },
    details: {
      gmail: 'Read and draft emails',
      calendar: 'See and plan events',
      drive: 'Search and read your files',
      contacts: 'Find people’s email addresses',
      naver: 'Read your Naver Mail',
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
  language: {
    title: '언어',
    caption: '메뉴와 에이전트 답변에 쓰는 언어예요.',
    names: { ko: '한국어', en: '영어' },
  },
  plan: {
    title: '요금제',
    names: { free: '무료 플랜', plus: 'Plus 플랜', pro: 'Pro 플랜' },
    freeShort: '무료',
    perDay: '하루 기준',
    resets: (time: string) => `매일 ${time}에 초기화`,
    searches: '오늘 웹 검색',
    searchesFull: '오늘 검색을 다 썼어요. 초기화 전까지는 검색 없이 답해요.',
    messages: '오늘 메시지',
    messagesFull: '오늘 메시지를 다 썼어요. 초기화 후에 다시 대화할 수 있어요.',
    browser: '오늘 웹사이트 작업',
    browserFull: '오늘 웹사이트 작업을 다 썼어요. 초기화 전까지는 사이트를 열 수 없어요.',
    unlimited: (used: number) => `${used}회 · 무제한`,
    connections: '연결할 수 있는 앱',
    connectionsLimit: (n: number | null) => (n === null ? '제한 없음' : `${n}개`),
    rows: [
      { name: '메시지', free: '50', plus: '300', pro: '1,000' },
      { name: '웹 검색', free: '10', plus: '100', pro: '500' },
      { name: '웹사이트 작업', free: '3', plus: '20', pro: '100' },
      { name: '연결 앱', free: '5개', plus: '20개', pro: '50개' },
      { name: '답장 초안', free: '하루 3통', plus: '새 메일마다', pro: '새 메일마다' },
      { name: '바로 브리핑', free: '하루 1번', plus: '언제든', pro: '언제든' },
    ],
    paidSoon: 'Plus와 Pro는 곧 나와요. 아침 브리핑은 계속 무료예요.',
    paidActive: (name: string) => `${name}을 쓰고 있어요. 고마워요!`,
    more: '요금제 자세히 보기',
  },
  menu: {
    newChat: '새 대화',
    history: '대화 기록',
    usage: '요금제와 사용량',
    connections: '연동',
    language: '언어',
    close: '메뉴 닫기',
  },
  recent: {
    open: '최근 대화',
    close: '최근 대화 닫기',
    empty: '아직 대화가 없어요.',
    all: '대화 기록 전체 보기',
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
    working: '잠시만요…',
    verifyTitle: '이메일 인증',
    verifySent: (email: string) => `${email}(으)로 인증 코드를 보냈어요.\n아래에 입력하면 가입이 끝나요.`,
    verifyCode: '인증 코드',
    verify: '인증하기',
    resend: '새 코드 받기',
    resendIn: (s: number) => `${s}초 후 새 코드 받기`,
    resent: '새 코드를 보냈어요.',
    verifyLinkHint: '메일의 링크를 눌러도 인증돼요. 이 화면은 자동으로 넘어가요.',
    notConfirmed: '아직 이메일 인증 전이에요. 받은 코드를 입력해 주세요.',
    resetSent: '가입된 이메일이라면 비밀번호 재설정 링크를 보냈어요.',
    enterEmailForReset: '위에 이메일을 입력한 뒤 다시 눌러 주세요.',
    errors: {
      invalid_email: '올바른 이메일 주소를 입력해 주세요.',
      weak_password: '비밀번호는 8자 이상으로 해 주세요.',
      password_mismatch: '비밀번호가 서로 달라요.',
      terms_required: '서비스 이용약관과 개인정보 처리방침에 동의해 주세요.',
      wrong_credentials: '이메일 또는 비밀번호가 맞지 않아요.',
      email_not_confirmed: '먼저 메일로 받은 링크를 눌러 이메일을 확인해 주세요.',
      user_exists: '이미 가입된 이메일이에요. 로그인해 주세요.',
      too_many: '시도가 너무 많아요. 1분 뒤에 다시 해 주세요.',
      invalid_code: '코드가 맞지 않아요. 메일을 다시 확인해 주세요.',
      code_expired: '코드가 맞지 않거나 만료됐어요. 메일을 확인하거나 ‘새 코드 받기’를 눌러 주세요.',
      network: '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.',
      failed: '문제가 생겼어요. 다시 시도해 주세요.',
    },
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
    placeholder: 'duroma에게 무엇이든 물어보세요',
    message: '메시지',
    attach: '사진 첨부',
    imageTitle: '사진',
    removeImage: '사진 빼기',
    openImage: '사진 크게 보기',
    closeImage: '닫기',
    send: '보내기',
    working: '작업 중…',
    workingLabel: '에이전트가 작업 중입니다',
    tool: (tool: string, query?: string) =>
      tool === 'web_search'
        ? query
          ? `“${query}” 검색 중…`
          : '웹 검색 중…'
        : tool === 'gmail_send' || tool === 'calendar_create' || tool === 'drive_create_doc'
          ? '확인 카드 만드는 중…'
          : tool.startsWith('gmail_')
            ? '메일 확인 중…'
            : tool.startsWith('calendar_')
              ? '캘린더 확인 중…'
              : tool.startsWith('drive_')
                ? '드라이브 찾는 중…'
                : tool.startsWith('contacts_')
                  ? '주소록 찾는 중…'
                  : tool === 'apps_search'
                    ? '앱에서 찾는 중…'
                    : tool === 'apps_run'
                      ? '앱에서 실행 중…'
                      : tool === 'vision_fallback'
                        ? '사진 읽는 중…'
                        : tool === 'browser_open'
                          ? query
                            ? `${query} 여는 중…`
                            : '웹사이트 여는 중…'
                          : tool === 'browser_click'
                            ? '웹사이트에서 누르는 중…'
                            : tool === 'browser_type' || tool === 'browser_select'
                              ? '웹사이트에 입력하는 중…'
                              : tool.startsWith('browser_')
                                ? '웹사이트 살펴보는 중…'
                                : '작업 중…',
    sources: '출처',
    connectTitle: (service: string) => `${service} 연결이 필요해요`,
    connectAction: '연결하기',
    connectDone: '연결됨',
    connectedNote: (service: string) => `${service} 연결됨`,
    connectFailed: (service: string) => `${service} 연결 페이지를 열지 못했어요. 잠시 후 다시 눌러 주세요.`,
    secure: {
      loginTitle: (site: string) => `${site} 로그인`,
      cardTitle: (site: string) => `${site} 결제 정보`,
      codeTitle: (site: string) => `${site} 인증 코드`,
      note: (site: string) => `${site}에 바로 입력돼요. AI는 이 값을 볼 수 없어요.`,
      fields: {
        username: '아이디 또는 이메일',
        password: '비밀번호',
        code: '인증 코드',
        card_number: '카드 번호',
        card_expiry: '유효기간 (MM/YY)',
        card_cvc: 'CVC',
        card_name: '카드 소유자 이름',
      },
      save: '이 로그인 저장 (암호화)',
      fill: '입력',
      handoffTitle: (site: string) => `${site}에서 직접 해 주세요`,
      handoffNote: '에이전트가 쓰는 브라우저가 열려요. 거기서 이 단계를 하고, 완료를 누른 뒤 돌아오세요.',
      handoffSaved: '다음에도 이 사이트에 로그인된 상태로 쓸 수 있게 저장돼요 (연동 탭에서 삭제).',
      open: '브라우저 열기',
      finished: '다 했어요',
      handedBack: '에이전트가 이어서 해요',
      approveTitle: (site: string) => `${site} 승인 요청`,
      approve: '승인',
      cancel: '취소',
      sending: '보내는 중…',
      sent: '안전하게 보냈어요',
      approved: '승인했어요',
      cancelled: '취소했어요',
      expired: '요청 시간이 지났어요. 다시 요청해 주세요.',
      failed: '보내지 못했어요. 다시 시도해 주세요.',
    },
    action: {
      emailTitle: '보낼 메일',
      eventTitle: '추가할 일정',
      docTitle: '새 Google 문서',
      save: '드라이브에 저장',
      saved: '드라이브에 저장했어요',
      open: '열기',
      to: '받는 사람',
      cc: '참조',
      guests: '참석자',
      noSubject: '(제목 없음)',
      send: '보내기',
      add: '캘린더에 추가',
      cancel: '취소',
      working: '잠시만요…',
      sent: '보냈어요',
      added: '캘린더에 추가했어요',
      cancelled: '취소했어요',
      failed: '실행하지 못했어요. 다시 시도하거나 Google 연결 상태를 확인해 주세요.',
      appTitle: (app: string) => `${app}에서 실행할 작업`,
      run: '실행',
      ran: '실행했어요',
      appFailed: '실행하지 못했어요. 다시 시도하거나 연동 탭에서 앱 연결 상태를 확인해 주세요.',
    },
    errors: {
      network: '에이전트 서버에 연결할 수 없어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      timeout: '응답이 너무 오래 걸려요. 다시 시도해 주세요.',
      rate_limited: '지금 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
      daily_limit: '오늘 무료 메시지를 다 썼어요. 프로필에서 사용량과 초기화 시간을 볼 수 있어요.',
      blocked: '그 요청은 도와드릴 수 없어요.',
      unauthorized: '로그인이 만료됐어요. 다시 로그인해 주세요.',
      images_unavailable: '지금은 사진을 읽을 수 없어요(AI 제공사의 이미지 검사 기능이 멈춰 있어요). 잠시 뒤 사진을 다시 보내 주세요. 글로 된 메시지는 그대로 쓸 수 있어요.',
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
  automation: {
    title: '자동화',
    briefing: '매일 브리핑',
    briefingNote: (time: string) => `매일 ${time}에 메일·메시지·일정을 보고 오늘 할 일을 요약하고 답장 초안을 써 둬요.`,
    drafts: '새 메일 답장 초안',
    draftsFree: (n: number) => `1시간마다 새 메일을 확인해서 하루 ${n}통까지 답장 초안을 써 둬요.`,
    draftsPaid: '10분마다 새 메일을 확인해서 답장 초안을 써 둬요.',
    freeNote: '무료 버전: 브리핑은 하루 한 번, 초안은 1시간마다(하루 한도 있음). ‘지금 받아보기’는 각각 하루 한 번.',
    on: '켜짐',
    off: '꺼짐',
    runNow: '지금 받아보기',
    running: '만드는 중… (1분 정도)',
    empty: '아직 받은 브리핑이 없어요.',
    nothing: '새로 알려 드릴 게 없어요 (또는 연결된 메일·캘린더가 없어요).',
    limit: '무료 버전은 하루에 한 번만 바로 받아볼 수 있어요.',
    busy: '이미 만드는 중이에요.',
    failed: '만들지 못했어요. 잠시 후 다시 해 주세요.',
    drafted: (n: number) => `초안 ${n}개`,
    remove: '삭제',
    today: '브리핑',
    every: (time: string) => `매일 ${time}`,
    pickTime: '시간 바꾸기',
    turnOff: '끄기',
    turnOn: '매일 아침 받기',
    offNote: '켜 두면 매일 아침 메일과 일정을 정리하고 답장 초안까지 써 둬요.',
    firstAt: (time: string) => `${time}에 첫 브리핑이 와요. 기다리기 싫으면 지금 받아보세요.`,
    needsConnect: '메일이나 캘린더를 연결하면 브리핑을 만들어 드려요.',
    goConnect: '연결하기',
    open: '읽기',
    again: '새로 받기',
    results: '자동 작업',
    draftsShort: '새 메일에 답장 초안 쓰기',
    arrived: '오늘의 브리핑이 왔어요',
    unread: (n: number) => `새 소식 ${n}개`,
  },
  dashboard: {
    title: '대시보드',
    greeting: (name: string) => `반가워요, ${name} 님`,
    tasksDone: '완료한 작업',
    searches: '웹 검색',
    connectedApps: '연결된 앱',
    week: '최근 7일',
    tasks: (n: number) => `작업 ${n}개`,
    days: ['월', '화', '수', '목', '금', '토', '일'],
    can: '기능',
    tryIt: '써보기',
    connect: '연결',
    caps: {
      research: { name: '검색하고 요약하기', prompt: '오늘 주요 뉴스 요약해줘' },
      mail: { name: '메일', off: 'Gmail이나 네이버 메일을 연결하면 읽고 답장해요', prompt: '안 읽은 메일 요약해줘' },
      schedule: { name: '일정', off: 'Google 캘린더를 연결하면 하루 일정을 짜요', prompt: '오늘 일정 알려줘' },
      browser: { name: '웹사이트에서 직접 하기', note: '사이트에 들어가 클릭·입력·삭제까지 대신해요', prompt: '생수 2L 최저가 찾아줘' },
      apps: { name: '다른 앱', off: 'Slack, Notion, GitHub 등 1000개 넘는 앱', prompt: (app: string) => `${app}에 새로 온 거 정리해줘` },
    },
    on: (names: string) => `${names} 연결됨`,
    recent: '최근 활동',
    noActivity: '아직 활동이 없어요. duroma에게 무엇이든 물어보면 여기에 쌓여요.',
    loading: '불러오는 중…',
    searched: (n: number) => `웹 페이지 ${n}개 검색`,
    answered: '답변 완료',
    searchesToday: (used: number, limit: number | null) =>
      limit === null ? `오늘 웹 검색 ${used}회 · 무제한` : `오늘 웹 검색 ${used}/${limit}회 사용`,
  },
  agents: {
    research: { name: '리서치 에이전트', task: '웹을 찾아보고 요약해요' },
    mail: { name: '이메일 비서', task: '메일을 정리하고 답장을 써요' },
    schedule: { name: '일정 플래너', task: '하루 일정을 짜요' },
    review: { name: '코드 리뷰어', task: 'PR을 리뷰해요' },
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
    caption: (on: number, total: number) => `${on}/${total}개 연결됨`,
    connected: '연결됨',
    available: '연결 가능',
    connect: '연결',
    working: '잠시만요…',
    googleNote: 'Google 서비스는 한 번에 연결되고, 해제도 같이 돼요.',
    plan: (used: number, limit: number) => `무료 플랜: 연결 ${Math.min(used, limit)}/${limit}개 사용 중 (Google 계정은 1개로 계산)`,
    limitReached: (limit: number | null) =>
      `무료 플랜은 연결을 ${limit ?? '정해진 수'}개까지 쓸 수 있어요. 하나를 해제한 뒤 다시 연결해 주세요.`,
    moreApps: '더 많은 앱',
    naver: {
      title: '네이버 메일 연결',
      steps: [
        '네이버 메일 → 환경설정 → POP3/IMAP 설정에서 IMAP/SMTP 사용을 켜 주세요.',
        '2단계 인증을 쓰면 네이버 내정보 → 보안설정에서 애플리케이션 비밀번호를 만들어 아래에 넣어 주세요.',
      ],
      user: '네이버 아이디',
      password: '비밀번호 또는 애플리케이션 비밀번호',
      note: '네이버에 확인한 뒤 에이전트 서버에 암호화해서 보관해요. 읽기만 해요: 메일을 보내거나 지우지 않아요.',
      connect: '연결',
      cancel: '취소',
      working: '네이버에 확인하는 중…',
      login: '네이버가 로그인을 거부했어요. 아이디·비밀번호와 IMAP 사용 설정을 확인해 주세요.',
      failed: '네이버에 연결하지 못했어요. 다시 시도해 주세요.',
      done: (email: string) => `네이버 메일을 연결했어요 (${email}).`,
      choose: '어떤 방식으로 연결할까요?',
      byLogin: '네이버 로그인으로 연결',
      byLoginNote: '네이버 로그인 화면에서 직접 로그인해요. 비밀번호는 duroma에 남지 않고, 메일 읽기·삭제·정리까지 할 수 있어요.',
      recommended: '추천',
      byImap: 'IMAP으로 연결',
      byImapNote: '네이버 메일 설정에서 IMAP을 켜고 아이디와 비밀번호를 넣어요. 메일을 더 빨리 읽고, 아침 브리핑에도 들어가요.',
      other: '다른 방식',
      loginPrompt: '네이버 로그인으로 메일 연결해줘',
      loginConnected: '네이버 로그인으로 연결됨',
    },
    logins: {
      title: '저장된 웹사이트 로그인',
      note: '에이전트가 대신 웹사이트를 쓸 때 이 정보로 로그인해요. 비밀번호는 암호화되어 있고 AI에게 보이지 않아요.',
      empty: '아직 없어요. 에이전트가 사이트 로그인을 요청할 때 저장할 수 있어요.',
      remove: '삭제',
      sessions: '로그인 유지 중인 사이트',
      sessionsNote: '에이전트 브라우저가 이 사이트들에 로그인된 상태로 있어요. 삭제하면 로그아웃돼요.',
    },
    searchApps: '앱 검색',
    noApps: '찾는 앱이 없어요.',
    moreResults: '더 보기',
    appResult: {
      connected: (app: string) => `${app}이(가) 연결됐어요.`,
      cancelled: (app: string) => `${app} 연결을 취소했어요.`,
      error: (app: string) => `${app}을(를) 연결하지 못했어요. 다시 시도해 주세요.`,
      unsupported: (app: string) => `${app}은(는) 아직 duroma에서 연결할 수 없어요.`,
    },
    result: {
      connected: 'Google이 연결됐어요. 허용한 서비스를 이제 에이전트가 쓸 수 있어요.',
      cancelled: 'Google 로그인을 취소했어요.',
      scopes: 'Google 화면에서 허용한 권한이 없어요. 쓸 서비스를 체크하고 다시 시도해 주세요.',
      error: 'Google을 연결하지 못했어요. 다시 시도해 주세요.',
      failed: '연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    },
    details: {
      gmail: '메일 읽기 및 초안 작성',
      calendar: '일정 확인 및 계획',
      drive: '파일 검색 및 읽기',
      contacts: '이메일 주소 찾기',
      naver: '네이버 메일 읽기',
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

const LANG_KEY = 'duroma.lang';

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang);
  // The chosen language is kept on the device; until one is chosen, the device's language is used.
  useEffect(() => {
    AsyncStorage.getItem(LANG_KEY)
      .then((v) => (v === 'en' || v === 'ko') && setLangState(v))
      .catch(() => {});
  }, []);
  const setLang = (next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(LANG_KEY, next).catch(() => {});
  };
  return <LocaleContext.Provider value={{ lang, t: strings[lang], setLang }}>{children}</LocaleContext.Provider>;
}

export function useT() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useT must be used inside LocaleProvider');
  return ctx;
}
