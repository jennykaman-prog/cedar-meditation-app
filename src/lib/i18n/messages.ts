/**
 * UI strings. Add a language by adding a dictionary here and listing it in UI_LANGUAGES.
 * (Article text is NEVER translated automatically; see ARCHITECTURE.md.)
 */
export const UI_LANGUAGES = ['zh-Hant', 'en'] as const;
export type UiLang = (typeof UI_LANGUAGES)[number];
export const DEFAULT_UI_LANG: UiLang = 'zh-Hant';

const en = {
  'nav.home': 'Home', 'nav.explore': 'Explore', 'nav.forMe': 'For Me', 'nav.saved': 'Saved', 'nav.about': 'About CEDAR',
  'nav.account': 'Account', 'nav.signIn': 'Sign in', 'nav.skip': 'Skip to content', 'nav.admin': 'Admin',
  'home.greeting': 'A quiet moment for your day',
  'home.sub': 'Short devotional meditations from CEDAR Fund, to read or listen to.',
  'home.daily': "Today's meditation", 'home.browse': 'Browse by theme', 'home.feeling': 'How are you feeling today?',
  'home.feelingSub': 'Choose what fits. We suggest passages; nothing is stored unless you ask.',
  'home.recommended': 'Recommended for you', 'home.continue': 'Continue', 'home.recent': 'Recently added',
  'home.mission': 'About CEDAR', 'home.missionLink': 'Learn more about CEDAR',
  'common.min': 'min', 'common.read': 'Read', 'common.listen': 'Listen', 'common.audio': 'Audio',
  'common.save': 'Save', 'common.saved': 'Saved', 'common.share': 'Share', 'common.copy': 'Copy link', 'common.copied': 'Link copied',
  'common.close': 'Close', 'common.back': 'Back', 'common.seeAll': 'See all', 'common.loading': 'Loading…', 'common.search': 'Search',
  'common.cancel': 'Cancel', 'common.delete': 'Delete', 'common.update': 'Update', 'common.email': 'Email', 'common.password': 'Password',
  'common.noResults': 'No passages found.', 'common.by': 'by', 'common.original': 'Original text',
  'explore.title': 'Explore', 'explore.search': 'Search title, text or Scripture (e.g. 詩篇 85)',
  'explore.all': 'All themes', 'explore.anyTime': 'Any length', 'explore.under': 'Under {n} min', 'explore.anyLang': 'Any language',
  'explore.withAudio': 'With audio', 'explore.sort': 'Sort', 'explore.recent': 'Most recent', 'explore.popular': 'Most popular', 'explore.results': '{n} passages',
  'explore.clear': 'Clear filters',
  'forme.title': 'For Me', 'forme.question': 'How are you feeling today?', 'forme.hint': 'Pick one or more. Your choices are not saved or tracked.',
  'forme.show': 'Show passages', 'forme.none': 'We do not yet have a passage that fits this well. Rather than guess, we suggest browsing by theme.',
  'forme.browse': 'Browse all themes', 'forme.saveChoice': 'Remember my choice on this account', 'forme.rules': 'Suggestions use rules set by CEDAR editors.',
  'saved.title': 'Saved', 'saved.empty': 'Passages you save will appear here.', 'saved.guest': 'Saved on this device. Sign in to keep them across devices.',
  'saved.history': 'Recently read',
  'reader.fontSmaller': 'Smaller text', 'reader.fontLarger': 'Larger text', 'reader.theme': 'Appearance', 'reader.scripture': 'Scripture',
  'reader.passage': 'Passage', 'reader.questions': 'Reflection questions', 'reader.practice': "This week's practice", 'reader.related': 'You might also like',
  'reader.source': 'Original article on CEDAR website', 'reader.audioSoon': 'Audio coming soon', 'reader.audioSoonText': 'A narrated version has not been approved yet. The text below is complete.',
  'reader.resume': 'Resume from {t}', 'reader.finished': 'Finished', 'reader.closing': 'Take a quiet moment before you go.',
  'reader.translationNote': 'Shown in {lang}.', 'reader.attribution': 'Attribution', 'reader.withMusic': 'With soft background music',
  'player.play': 'Play', 'player.pause': 'Pause', 'player.back15': 'Back 15 seconds', 'player.fwd15': 'Forward 15 seconds', 'player.speed': 'Playback speed',
  'player.seek': 'Seek', 'player.open': 'Open passage', 'player.close': 'Close player',
  'about.title': 'About CEDAR', 'about.support': 'Support CEDAR', 'about.supportText': "If these meditations are meaningful to you, you can support CEDAR's work. Donations are made on CEDAR's own website.",
  'about.visit': 'Visit CEDAR website', 'about.impact': 'Your Support in Action', 'about.impactEmpty': 'Verified stories from CEDAR will appear here.',
  'about.attribution': 'Devotional articles are copyright CEDAR Fund (施達基金會). Original articles and authors are credited on every page.',
  'about.privacy': 'Privacy notice', 'about.install': 'Install this app',
  'donate.cta': 'Support CEDAR', 'donate.once': 'Give once', 'donate.monthly': 'Give monthly', 'donate.dismiss': 'Not now',
  'donate.promptTitle': 'Thank you for spending this time', 'donate.promptText': "CEDAR is a Christian relief and development organisation. If you would like, you can support its work. There is no obligation.",
  'donate.note': 'Opens CEDAR’s website in a new tab.',
  'auth.signIn': 'Sign in', 'auth.signUp': 'Create account', 'auth.signOut': 'Sign out', 'auth.forgot': 'Forgot password?', 'auth.reset': 'Send reset link',
  'auth.newPassword': 'New password', 'auth.haveAccount': 'Already have an account?', 'auth.noAccount': 'New here?', 'auth.checkEmail': 'Check your email to confirm your address, then sign in.',
  'auth.resetSent': 'If that email has an account, a reset link is on its way.', 'auth.unavailable': 'Accounts are not available in this environment yet. You can still read everything.',
  'account.title': 'Account', 'account.profile': 'Profile', 'account.displayName': 'Display name', 'account.language': 'Preferred language',
  'account.audio': 'Audio settings', 'account.speed': 'Default speed', 'account.privacy': 'Privacy', 'account.analytics': 'Share anonymous usage statistics',
  'account.analyticsHelp': 'Helps CEDAR understand which passages are helpful. Never includes your name, email or feelings.',
  'account.password': 'Change password', 'account.export': 'Download my data', 'account.deleteTitle': 'Delete account',
  'account.deleteText': 'This permanently deletes your account, favourites and reading history. This cannot be undone.', 'account.deleteConfirm': 'Type DELETE to confirm',
  'account.saved': 'Saved', 'account.deleted': 'Your account has been deleted.',
  'pwa.installTitle': 'Add to your home screen', 'pwa.ios': 'On iPhone: tap the Share button, then “Add to Home Screen”.', 'pwa.android': 'On Android: open the browser menu and choose “Install app”.',
  'pwa.install': 'Install', 'offline.title': 'You are offline', 'offline.text': 'This page is not available offline yet. Passages you opened before may still be readable.',
  'lang.zh-Hant': '繁體中文', 'lang.en': 'English', 'lang.zh-HK': '粵語', 'lang.original': 'Original',
  'error.generic': 'Something went wrong. Please try again.',
} as const;

export type MessageKey = keyof typeof en;

const zhHant: Record<MessageKey, string> = {
  'nav.home': '主頁', 'nav.explore': '探索', 'nav.forMe': '為我', 'nav.saved': '收藏', 'nav.about': '關於施達',
  'nav.account': '帳戶', 'nav.signIn': '登入', 'nav.skip': '跳到內容', 'nav.admin': '管理',
  'home.greeting': '為你的一天預留安靜片刻',
  'home.sub': '施達基金會的短篇靈修默想，可閱讀，亦可聆聽。',
  'home.daily': '今日默想', 'home.browse': '按主題瀏覽', 'home.feeling': '你今天感覺如何？',
  'home.feelingSub': '選擇最貼近的感受，我們會推薦合適的篇章；除非你要求，否則不會記錄任何內容。',
  'home.recommended': '為你推薦', 'home.continue': '繼續閱讀', 'home.recent': '最新加入',
  'home.mission': '關於施達', 'home.missionLink': '進一步認識施達',
  'common.min': '分鐘', 'common.read': '閱讀', 'common.listen': '聆聽', 'common.audio': '音頻',
  'common.save': '收藏', 'common.saved': '已收藏', 'common.share': '分享', 'common.copy': '複製連結', 'common.copied': '已複製連結',
  'common.close': '關閉', 'common.back': '返回', 'common.seeAll': '查看全部', 'common.loading': '載入中…', 'common.search': '搜尋',
  'common.cancel': '取消', 'common.delete': '刪除', 'common.update': '更新', 'common.email': '電郵', 'common.password': '密碼',
  'common.noResults': '找不到相關篇章。', 'common.by': '作者：', 'common.original': '原文',
  'explore.title': '探索', 'explore.search': '搜尋標題、內容或經文（例如：詩篇八十五）',
  'explore.all': '所有主題', 'explore.anyTime': '不限長度', 'explore.under': '{n} 分鐘內', 'explore.anyLang': '所有語言',
  'explore.withAudio': '設有音頻', 'explore.sort': '排序', 'explore.recent': '最新', 'explore.popular': '最多人閱讀', 'explore.results': '共 {n} 篇',
  'explore.clear': '清除篩選',
  'forme.title': '為我', 'forme.question': '你今天感覺如何？', 'forme.hint': '可選一項或多項。你的選擇不會被儲存或追蹤。',
  'forme.show': '顯示篇章', 'forme.none': '目前還沒有十分貼切的篇章。與其勉強推薦，不如按主題慢慢瀏覽。',
  'forme.browse': '瀏覽所有主題', 'forme.saveChoice': '在此帳戶記住我的選擇', 'forme.rules': '推薦依據施達編輯所設定的規則。',
  'saved.title': '收藏', 'saved.empty': '你收藏的篇章會顯示在這裏。', 'saved.guest': '收藏只儲存在此裝置。登入後可跨裝置保留。',
  'saved.history': '最近閱讀',
  'reader.fontSmaller': '縮小文字', 'reader.fontLarger': '放大文字', 'reader.theme': '外觀', 'reader.scripture': '經文',
  'reader.passage': '經文選讀', 'reader.questions': '思想問題', 'reader.practice': '本週實踐', 'reader.related': '你可能也喜歡',
  'reader.source': '施達網站原文', 'reader.audioSoon': '音頻即將推出', 'reader.audioSoonText': '朗讀版本尚未獲批准。以下文字內容完整可讀。',
  'reader.resume': '由 {t} 繼續', 'reader.finished': '已完成', 'reader.closing': '離開前，請留一刻安靜。',
  'reader.translationNote': '現以{lang}顯示。', 'reader.attribution': '版權與出處', 'reader.withMusic': '配輕柔背景音樂',
  'player.play': '播放', 'player.pause': '暫停', 'player.back15': '後退 15 秒', 'player.fwd15': '前進 15 秒', 'player.speed': '播放速度',
  'player.seek': '跳至', 'player.open': '開啟篇章', 'player.close': '關閉播放器',
  'about.title': '關於施達', 'about.support': '支持施達', 'about.supportText': '若這些默想對你有意義，歡迎支持施達的工作。捐款在施達基金會網站上進行。',
  'about.visit': '前往施達網站', 'about.impact': '你的支持如何帶來改變', 'about.impactEmpty': '經施達核實的故事將在此刊登。',
  'about.attribution': '靈修文章版權屬施達基金會。每篇文章均標明原文出處及作者。',
  'about.privacy': '私隱聲明', 'about.install': '安裝此應用程式',
  'donate.cta': '支持施達', 'donate.once': '單次捐款', 'donate.monthly': '每月捐款', 'donate.dismiss': '暫時不用',
  'donate.promptTitle': '多謝你花時間默想', 'donate.promptText': '施達基金會是一間基督教救援及發展機構。如你願意，可支持其事工，絕無任何壓力。',
  'donate.note': '會在新分頁開啟施達網站。',
  'auth.signIn': '登入', 'auth.signUp': '建立帳戶', 'auth.signOut': '登出', 'auth.forgot': '忘記密碼？', 'auth.reset': '發送重設連結',
  'auth.newPassword': '新密碼', 'auth.haveAccount': '已有帳戶？', 'auth.noAccount': '第一次使用？', 'auth.checkEmail': '請查看電郵確認地址，然後登入。',
  'auth.resetSent': '若該電郵已註冊，重設連結已在途中。', 'auth.unavailable': '此環境暫未提供帳戶功能，但你仍可閱讀所有內容。',
  'account.title': '帳戶', 'account.profile': '個人資料', 'account.displayName': '顯示名稱', 'account.language': '偏好語言',
  'account.audio': '音頻設定', 'account.speed': '預設速度', 'account.privacy': '私隱', 'account.analytics': '分享匿名使用統計',
  'account.analyticsHelp': '協助施達了解哪些篇章有幫助。絕不包含你的姓名、電郵或感受。',
  'account.password': '更改密碼', 'account.export': '下載我的資料', 'account.deleteTitle': '刪除帳戶',
  'account.deleteText': '這會永久刪除你的帳戶、收藏及閱讀紀錄，且無法還原。', 'account.deleteConfirm': '輸入 DELETE 以確認',
  'account.saved': '已儲存', 'account.deleted': '你的帳戶已刪除。',
  'pwa.installTitle': '加到主畫面', 'pwa.ios': 'iPhone：按「分享」按鈕，再選「加入主畫面」。', 'pwa.android': 'Android：開啟瀏覽器選單，選擇「安裝應用程式」。',
  'pwa.install': '安裝', 'offline.title': '你目前離線', 'offline.text': '此頁面暫時無法離線瀏覽。你之前開啟過的篇章或仍可閱讀。',
  'lang.zh-Hant': '繁體中文', 'lang.en': 'English', 'lang.zh-HK': '粵語', 'lang.original': '原文',
  'error.generic': '出現問題，請再試一次。',
};

export const MESSAGES: Record<UiLang, Record<MessageKey, string>> = { en, 'zh-Hant': zhHant };

export function translate(lang: UiLang, key: MessageKey, vars?: Record<string, string | number>): string {
  let s = MESSAGES[lang]?.[key] ?? MESSAGES.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

export function normalizeLang(v: string | undefined | null): UiLang {
  return (UI_LANGUAGES as readonly string[]).includes(v ?? '') ? (v as UiLang) : DEFAULT_UI_LANG;
}
