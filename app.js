// =========================================================================
// Firebase Config + Profile + Password Change + Safe Delete + Offline Sync
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyDZrg7S8BuUa37bz2m3EcBTmk9ENANoxhU",
  authDomain: "personal-website-4a503.firebaseapp.com",
  projectId: "personal-website-4a503",
  storageBucket: "personal-website-4a503.firebasestorage.app",
  messagingSenderId: "413011191197",
  appId: "1:413011191197:web:7905ce54e5b3a6e2803b74",
  measurementId: "G-66EK4KYNWS"
};

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredInstallPrompt = e;
  const mb = document.getElementById('installAppMobBtn'), dbBtn = document.getElementById('installAppDeskBtn');
  if (mb) mb.style.display = 'flex';
  if (dbBtn) dbBtn.style.display = 'block';
});

async function triggerInstallApp() {
  if (!deferredInstallPrompt) return showToast(t('installHint'));
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  if (outcome === 'accepted') showToast(t('installStarted'));
  deferredInstallPrompt = null;
  document.getElementById('installAppMobBtn').style.display = 'none';
  document.getElementById('installAppDeskBtn').style.display = 'none';
}

const isFirebaseConfigured = firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY";
let auth = null, db = null, currentUser = null, isOfflineMode = false, unsubscribeSnapshot = null, isSyncingPending = false;

if (isFirebaseConfigured && typeof firebase !== 'undefined') {
  firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  db = firebase.firestore();
} else if (!localStorage.getItem('hub_last_uid')) {
  const sb = document.getElementById('setupBanner');
  if (sb) sb.style.display = 'block';
}

const defaultLinks = [
  { name: "ChatGPT", cat: "AI Tools", url: "https://chatgpt.com" },
  { name: "Google Gemini", cat: "AI Tools", url: "https://gemini.google.com" },
  { name: "Claude AI", cat: "AI Tools", url: "https://claude.ai" },
  { name: "Perplexity AI", cat: "AI Tools", url: "https://www.perplexity.ai" },
  { name: "DeepSeek", cat: "AI Tools", url: "https://chat.deepseek.com" },
  { name: "Canva", cat: "Tools", url: "https://www.canva.com" },
  { name: "GitHub", cat: "Tools", url: "https://github.com" },
  { name: "National University", cat: "Study", url: "https://www.nu.ac.bd" }
];

const emptyProfile = { name: '', dept: '', college: '', phone: '', bio: '', photo: '' };

let appState = {
  profile: { ...emptyProfile },
  honors: [], completedHonors: [], courses: [], links: [...defaultLinks],
  diary: [], money: [], privateItems: [], pin: '',
  routines: [], goals: [], goalNote: '', calendar: {}, trash: []
};

// Default Language = English ('en')
let currentLang = localStorage.getItem('hub_lang') || 'en';
let noteSaveTimer = null;
let pendingDeleteAction = null, delTimer = null, delSecondsLeft = 30;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const tabIds = [
  { id: 'home', key: 'navHome' }, { id: 'honors', key: 'navHonors' }, { id: 'courses', key: 'navCourses' },
  { id: 'links', key: 'navLinks' }, { id: 'routine', key: 'navRoutine' }, { id: 'goals', key: 'navGoals' },
  { id: 'calendar', key: 'navCalendar' }, { id: 'private', key: 'navPrivate' },
  { id: 'profile', key: 'navProfile' }, { id: 'trash', key: 'navTrash' }
];
let activeTab = 'home';
const openHonorKeys = new Set();
let activeLinkFilter = 'all';
let privateUnlocked = false;
let calYear = new Date().getFullYear(), calMonth = new Date().getMonth(), selectedDate = '';
const goalFreeNoteEl = document.getElementById('goalFreeNote');

const L = {
  authSubLogin: ["আপনার পড়াশোনা ও ডায়েরি অ্যাক্সেস করতে লগইন করুন", "Sign in to access your study & personal hub"],
  emailLabel: ["ইমেইল", "Email"], passLabel: ["পাসওয়ার্ড", "Password"], passPh: ["আপনার পাসওয়ার্ড লিখুন", "Enter your password"],
  loginBtn: ["লগইন করুন", "Sign In"],
  forgotPass: ["পাসওয়ার্ড ভুলে গেছেন?", "Forgot password?"], orText: ["অথবা", "or"],
  offlineBtn: ["অফলাইন মোডে ব্যবহার করুন", "Use Offline Mode"],
  installApp: ["📲 অ্যাপ ইনস্টল করুন", "📲 Install App"], backupBtn: ["⬇️ ব্যাকআপ", "⬇️ Backup"], restoreBtn: ["⬆️ রিস্টোর", "⬆️ Restore"], logoutBtn: ["🚪 লগআউট", "🚪 Logout"],
  heroSub: ["আপনার আজকের পড়াশোনা ও কাজের সংক্ষিপ্ত চিত্র", "Quick overview of your studies & daily tasks"],
  quickRoutine: ["+ রুটিন", "+ Routine"], quickEvent: ["+ ইভেন্ট", "+ Event"],
  statHonors: ["অনার্স সাবজেক্ট", "Honours Subjects"], statCourses: ["অনলাইন কোর্স", "Online Courses"], statRoutine: ["আজকের রুটিন", "Today's Routine"], statGoals: ["পার্সোনাল গোলস", "Personal Goals"],
  upcomingEvents: ["📅 আসন্ন ক্যালেন্ডার ইভেন্ট", "📅 Upcoming Events"], viewAll: ["সব দেখুন →", "View All →"],
  todayRoutine: ["⏰ আজকের ডেইলি রুটিন", "⏰ Today's Routine"], manage: ["ম্যানেজ →", "Manage →"],
  honTitle: ["🎓 Honours Subject Tracker", "🎓 Honours Subject Tracker"], honSub: ["চলমান ও শেষ হওয়া অনার্স সাবজেক্ট এবং অধ্যায় ট্র্যাক করুন", "Track running & completed subjects and chapters"],
  runningTab: ["চলমান", "Running"], completedTab: ["শেষ হওয়া", "Completed"], addRunSubTitle: ["নতুন চলমান সাবজেক্ট", "Add Running Subject"],
  hideBtn: ["লুকান ▲", "Hide ▲"], showBtn: ["দেখুন ▼", "Show ▼"],
  honSubPh: ["সাবজেক্টের নাম", "Subject Name"], honCodePh: ["কোর্স কোড / বর্ষ", "Course Code / Year"], honTotalPh: ["মোট অধ্যায় (নাম না লিখলে)", "Total Chapters (if unnamed)"],
  honChapPh: ["অধ্যায়গুলোর নাম লিখুন (প্রতি লাইনে একটি করে):\nঅধ্যায় ১: ...", "Enter chapter names (one per line):\nChapter 1: ..."],
  saveSubBtn: ["সাবজেক্ট ও অধ্যায় সেভ করুন", "Save Subject & Chapters"],
  addCompTitle: ["✅ শেষ হওয়া সাবজেক্ট লিখে রাখুন", "✅ Add Completed Subject"], compSubPh: ["শেষ হওয়া সাবজেক্টের নাম", "Completed Subject Name"],
  compCodePh: ["কোর্স কোড (ঐচ্ছিক)", "Course Code (optional)"], compResPh: ["গ্রেড / পয়েন্ট (যেমন: A+)", "Grade / GPA (e.g. A+)"],
  saveBtn: ["সেভ করুন", "Save"], compListTitle: ["সম্পন্ন সাবজেক্টের তালিকা", "Completed Subjects List"],
  courseTitle: ["💻 Online Course Tracker", "💻 Online Course Tracker"], courseSub: ["অনলাইন কোর্সের ক্লাস কতদূর শেষ হলো দেখুন", "Track progress of your online courses"],
  newCourseBtn: ["+ নতুন কোর্স", "+ New Course"], newCourseTitle: ["নতুন অনলাইন কোর্স", "New Online Course"], closeBtn: ["বন্ধ ✕", "Close ✕"],
  courseNamePh: ["কোর্সের নাম", "Course Name"], coursePlatPh: ["প্ল্যাটফর্ম (YouTube)", "Platform (YouTube)"], courseTotalPh: ["মোট ক্লাস", "Total Lessons"],
  courseDonePh: ["দেখা হয়েছে", "Completed"], courseLinkPh: ["কোর্স লিংক (ঐচ্ছিক)", "Course URL (optional)"], saveCourseBtn: ["কোর্স সেভ করুন", "Save Course"],
  linksTitle: ["🤖 AI Tools ও ওয়েবসাইট", "🤖 AI Tools & Websites"], linksSub: ["এক ক্লিকেই আপনার প্রয়োজনীয় AI টুলস ও ওয়েবসাইটে যান", "Open your favorite AI tools & websites in one click"],
  newLinkBtn: ["+ নতুন লিংক", "+ Add Link"], addLinkTitle: ["নতুন টুল / ওয়েবসাইট যোগ করুন", "Add New Tool / Website"],
  linkNamePh: ["নাম (যেমন: ChatGPT)", "Name (e.g. ChatGPT)"], linkUrlPh: ["লিংক (https://chatgpt.com)", "URL (https://chatgpt.com)"], saveLinkBtn: ["লিংক সেভ করুন", "Save Link"],
  allFilter: ["সবগুলো", "All"],
  privTitle: ["🔒 Private Vault", "🔒 Private Vault"], privSub: ["আপনার পিন-সুরক্ষিত ডায়েরি, টাকার হিসাব ও গোপন তথ্য", "Your PIN-protected diary, money tracker & secrets"],
  chgPinBtn: ["PIN বদলান", "Change PIN"], lockBtn: ["🔒 লক করুন", "🔒 Lock"],
  tabDiary: ["📔 ডায়েরি", "📔 Diary"], tabMoney: ["💰 টাকার হিসাব", "💰 Money"], tabSecret: ["🔑 গোপন তথ্য", "🔑 Secrets"],
  writeDiaryTitle: ["📔 আজকের ডায়েরি লিখুন", "📔 Write Today's Diary"], diaryTitlePh: ["শিরোনাম (যেমন: আজকের দিনটি)", "Title (optional)"],
  diaryTextPh: ["আপনার মনের কথা বা সারাদিনের ঘটনা লিখুন...", "Write your thoughts or daily journal here..."], saveDiaryBtn: ["ডায়েরি সেভ করুন", "Save Diary"],
  totIncome: ["মোট আয়", "Total Income"], totExpense: ["মোট ব্যয়", "Total Expense"], curBalance: ["বর্তমান ব্যালেন্স", "Balance"],
  addMoneyTitle: ["নতুন হিসাব লিখুন", "Add Transaction"], expOpt: ["ব্যয় / খরচ (-)", "Expense (-)"], incOpt: ["আয় / জমা (+)", "Income (+)"],
  moneyAmtPh: ["টাকার পরিমাণ (৳)", "Amount (৳)"], moneyDescPh: ["বিবরণ (খাবার, বই, টিউশনি)", "Description (Food, Books)"], saveMoneyBtn: ["হিসাব সেভ করুন", "Save Entry"],
  txListTitle: ["লেনদেনের তালিকা", "Transactions"], filterAll: ["সব দেখুন", "All"], filterInc: ["শুধু আয়", "Income Only"], filterExp: ["শুধু ব্যয়", "Expense Only"],
  addSecTitle: ["নতুন গোপন তথ্য যোগ করুন", "Add Secret Info"], secTitlePh: ["শিরোনাম (যেমন: Reg No / bKash)", "Title (e.g. Reg No / bKash)"],
  secValPh: ["গোপন তথ্য / নম্বর / পাসওয়ার্ড", "Secret Value / Password"], secNotePh: ["অতিরিক্ত নোট (ঐচ্ছিক)", "Extra Note (optional)"], saveSecBtn: ["গোপন তথ্য সেভ করুন", "Save Secret"],
  routTitle: ["⏰ Daily Routine Tracker", "⏰ Daily Routine Tracker"], routSub: ["প্রতিদিনের পড়ার ও কাজের রুটিন চেকলিস্ট", "Daily study & task checklist"],
  resetRoutBtn: ["🔄 নতুন দিনের রিসেট", "🔄 Reset Today"], addRoutTitle: ["রুটিনে নতুন সময় যোগ করুন", "Add Routine Slot"],
  routTimePh: ["সময় (যেমন: সকাল ৬:৩০)", "Time (e.g. 6:30 AM)"], routTaskPh: ["কাজ বা বিষয়", "Task or Subject"], addRoutBtn: ["রুটিন যোগ করুন", "Add Routine"],
  goalsTitle: ["🎯 Personal Goals Note", "🎯 Personal Goals Note"], goalsSub: ["আপনার ছোট-বড় লক্ষ্য ও ভবিষ্যৎ পরিকল্পনা", "Track your goals & long-term vision"],
  addGoalTitle: ["নতুন লক্ষ্য (Goal) যোগ করুন", "Add New Goal"], goalPh: ["লক্ষ্য (যেমন: 3.50+ CGPA)", "Goal (e.g. 3.50+ CGPA)"],
  saveGoalBtn: ["গোল সেভ করুন", "Save Goal"], lifeNoteTitle: ["📝 পার্সোনাল গোলস ও লাইফ নোট", "📝 Personal Goals & Life Note"],
  savedBadge: ["সেভ হয়েছে ✓", "Saved ✓"], goalNotePh: ["আপনার জীবনের বড় লক্ষ্য বা পরিকল্পনা লিখুন... (অটো সেভ)", "Write your life goals and plans here... (auto-saved)"],
  calTitle: ["📅 Calendar Tracker", "📅 Calendar Tracker"], calSub: ["পরীক্ষার তারিখ, অ্যাসাইনমেন্ট ও রিমাইন্ডার", "Exam dates, assignments & reminders"],
  prevMonth: ["◀ আগের মাস", "◀ Prev"], nextMonth: ["পরের মাস ▶", "Next ▶"], calEvPh: ["ইভেন্ট / পরীক্ষার নাম", "Event / Exam Name"], saveEvBtn: ["এই তারিখে সেভ করুন", "Save on Date"],
  profTitle: ["👤 আমার প্রোফাইল ও নিরাপত্তা", "👤 Profile & Security"], profSub: ["আপনার ব্যক্তিগত তথ্য এবং লগইন পাসওয়ার্ড পরিবর্তন করুন", "Update your personal profile and login password"],
  changePhotoBtn: ["ছবি বদলান", "Change Photo"], removePhotoBtn: ["ছবি সরান", "Remove"],
  editProfTitle: ["📝 প্রোফাইল তথ্য", "📝 Profile Details"], profNamePh: ["আপনার পুরো নাম", "Full Name"],
  profDeptPh: ["বিভাগ ও বর্ষ (যেমন: Economics 2nd Year)", "Department & Year (e.g. Economics 2nd Year)"],
  profCollegePh: ["কলেজ / বিশ্ববিদ্যালয়ের নাম", "College / University"], profPhonePh: ["মোবাইল নম্বর (ঐচ্ছিক)", "Phone (optional)"],
  profBioPh: ["আপনার সম্পর্কে বা লক্ষ্য সম্পর্কে সংক্ষেপে লিখুন...", "Short bio or goal..."], saveProfBtn: ["প্রোফাইল সেভ করুন", "Save Profile"],
  chgPassTitle: ["🔐 লগইন পাসওয়ার্ড পরিবর্তন করুন", "🔐 Change Login Password"],
  curPassPh: ["বর্তমান পাসওয়ার্ড লিখুন", "Current Password"], newPassPh: ["নতুন পাসওয়ার্ড (৬+ অক্ষর)", "New Password (6+ chars)"],
  confPassPh: ["নতুন পাসওয়ার্ড আবার লিখুন", "Confirm New Password"], chgPassBtn: ["পাসওয়ার্ড পরিবর্তন করুন", "Update Password"],
  trashTitle: ["🗑️ রিসাইকেল বিন (৩০ দিন)", "🗑️ Cloud Trash (30 Days)"], trashSub: ["ডিলিট করা ডেটা ৩০ দিন পর্যন্ত ক্লাউডে সেভ থাকে — এখান থেকে রিস্টোর করতে পারবেন", "Deleted data stays saved in cloud for 30 days — restore anytime"],
  bnavHome: ["হোম", "Home"], bnavHonors: ["অনার্স", "Honours"], bnavLinks: ["AI / সাইট", "AI / Links"], bnavRoutine: ["রুটিন", "Routine"], bnavMore: ["আরও", "More"],
  drProfile: ["প্রোফাইল ও পাসওয়ার্ড", "Profile & Pass"], drPrivate: ["প্রাইভেট ভল্ট", "Private Vault"], drCourses: ["অনলাইন কোর্স", "Online Courses"],
  drGoals: ["পার্সোনাল গোলস", "Personal Goals"], drCalendar: ["ক্যালেন্ডার", "Calendar"], drTrash: ["Trash (৩০ দিন)", "Trash (30d)"],
  drBackup: ["ব্যাকআপ নিন", "Backup"], drRestore: ["রিস্টোর করুন", "Restore"],
  navHome: ["🏠 হোম ড্যাশবোর্ড", "🏠 Dashboard"], navHonors: ["🎓 অনার্স সাবজেক্ট", "🎓 Honours"], navCourses: ["💻 অনলাইন কোর্স", "💻 Courses"],
  navLinks: ["🤖 AI Tools ও সাইট", "🤖 AI Tools"], navRoutine: ["⏰ ডেইলি রুটিন", "⏰ Routine"],
  navGoals: ["🎯 পার্সোনাল গোলস", "🎯 Goals"], navCalendar: ["📅 ক্যালেন্ডার", "📅 Calendar"], navPrivate: ["🔒 প্রাইভেট ভল্ট", "🔒 Private Vault"],
  navProfile: ["👤 প্রোফাইল ও নিরাপত্তা", "👤 Profile"], navTrash: ["🗑️ Trash (৩০ দিন)", "🗑️ Trash (30d)"],
  delBtn: ["মুছুন", "Delete"], doneBtn: ["✓ শেষ", "✓ Done"], openBtn: ["ওপেন করুন ↗", "Open ↗"], viewBtn: ["👁️ দেখুন", "👁️ View"], hideEyeBtn: ["🙈 লুকান", "🙈 Hide"],
  installHint: ['ব্রাউজার মেনু (⋮) থেকে "Install App" দিন।', 'Tap browser menu (⋮) -> "Install App".'],
  installStarted: ["অ্যাপ ইনস্টল শুরু হয়েছে 📲", "Installing app 📲"],
  savedMsg: ["সেভ হয়েছে ✓", "Saved ✓"], deletedMsg: ["৩০ দিনের জন্য Trash-এ পাঠানো হয়েছে 🗑️", "Moved to 30-day Cloud Trash 🗑️"]
};

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
selectedDate = getTodayStr();

function t(k) { return L[k] ? L[k][currentLang === 'en' ? 1 : 0] : k; }
function toggleLang() { currentLang = currentLang === 'bn' ? 'en' : 'bn'; localStorage.setItem('hub_lang', currentLang); applyLanguage(); }

function applyLanguage() {
  document.documentElement.lang = currentLang;
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.getAttribute('data-i18n')));
  document.querySelectorAll('[data-i18n-ph]').forEach(el => el.placeholder = t(el.getAttribute('data-i18n-ph')));
  document.getElementById('langToggleAuth').textContent = currentLang === 'bn' ? '🌐 EN' : '🌐 বাংলা';
  document.getElementById('mobileLangBtn').textContent = currentLang === 'bn' ? 'EN' : 'বাং';
  document.getElementById('langBtn').textContent = currentLang === 'bn' ? '🌐 English' : '🌐 বাংলা';
  initHeader(); applyThemeIcons(document.body.classList.contains('dark')); buildNav(); renderAll();
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toastBox'), el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : ''); el.textContent = msg; box.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

function setSyncStatus(text, color = '#4ade80') {
  const el = document.getElementById('syncStatus'), mob = document.getElementById('mobileSyncBadge');
  if (el) { el.textContent = text; el.style.color = color; }
  if (mob) { mob.textContent = text; mob.style.color = color; }
}

function toggleBox(id, btn) {
  const el = document.getElementById(id), hidden = el.style.display === 'none';
  el.style.display = hidden ? 'block' : 'none';
  if (btn) btn.textContent = hidden ? t('hideBtn') : t('showBtn');
}

function loadCachedState() {
  try {
    const cached = localStorage.getItem('hub_cloud_cache');
    if (cached) {
      const p = JSON.parse(cached);
      appState = {
        ...appState, ...p,
        profile: { ...emptyProfile, ...(p.profile || {}) },
        links: Array.isArray(p.links) ? p.links : [...defaultLinks],
        trash: Array.isArray(p.trash) ? p.trash : []
      };
    }
  } catch {}
}

function withTimeout(promise, ms = 5500) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

async function saveState(silent = false) {
  localStorage.setItem('hub_cloud_cache', JSON.stringify(appState));
  if (isOfflineMode) return setSyncStatus(currentLang === 'bn' ? '💾 অফলাইন' : '💾 Offline', '#fbbf24');
  if (!navigator.onLine || !currentUser || !db) {
    localStorage.setItem('hub_pending_sync', 'true');
    return setSyncStatus(currentLang === 'bn' ? '📴 অফলাইনে সেভ' : '📴 Saved Offline', '#fbbf24');
  }
  setSyncStatus(currentLang === 'bn' ? '🔄 সেভ হচ্ছে...' : '🔄 Saving...', '#38bdf8');
  try {
    await withTimeout(db.collection('users').doc(currentUser.uid).set({ ...appState, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }));
    localStorage.removeItem('hub_pending_sync');
    setSyncStatus(currentLang === 'bn' ? '☁️ অনলাইনে সেভ' : '☁️ Saved', '#4ade80');
  } catch {
    localStorage.setItem('hub_pending_sync', 'true');
    setSyncStatus(currentLang === 'bn' ? '⏳ নেট পেলে সিঙ্ক' : '⏳ Pending', '#fbbf24');
    if (!silent) showToast(currentLang === 'bn' ? 'ফোনে সেভ হয়েছে! নেট এলে আপলোড হবে।' : 'Saved locally! Will sync online.');
  }
}

async function syncPendingIfAny() {
  if (!currentUser || !db || !navigator.onLine) return;
  if (localStorage.getItem('hub_pending_sync') === 'true') {
    isSyncingPending = true; loadCachedState(); await saveState(true); isSyncingPending = false;
    if (localStorage.getItem('hub_pending_sync') !== 'true') showToast(currentLang === 'bn' ? '🌐 নেট চালু! অফলাইনের ডেটা সেভ হয়েছে ✓' : '🌐 Online! Offline data synced ✓');
  }
}

window.addEventListener('online', async () => {
  if (currentUser && !isOfflineMode) {
    await syncPendingIfAny();
    if (localStorage.getItem('hub_pending_sync') !== 'true') setSyncStatus(currentLang === 'bn' ? '☁️ অনলাইনে সেভ' : '☁️ Saved', '#4ade80');
  }
});

window.addEventListener('offline', () => {
  if (!isOfflineMode) {
    setSyncStatus(currentLang === 'bn' ? '📴 অফলাইন' : '📴 Offline', '#fbbf24');
    showToast(currentLang === 'bn' ? 'অফলাইন মোড: কাজ করতে থাকুন, নেট এলেই সিঙ্ক হবে' : 'Offline: changes saved locally');
  }
});

// --- SAFE DELETE ---
function cleanupExpiredTrash() {
  if (!Array.isArray(appState.trash)) appState.trash = [];
  const now = Date.now(), before = appState.trash.length;
  appState.trash = appState.trash.filter(item => item.expiresAt && item.expiresAt > now);
  if (appState.trash.length !== before) saveState(true);
}

function requestSafeDelete(source, payload, displayLabel) {
  pendingDeleteAction = { source, payload, displayLabel };
  delSecondsLeft = 30;
  const modal = document.getElementById('deleteModal'), titleEl = document.getElementById('delModalTitle');
  const targetEl = document.getElementById('delTargetLabel'), hintEl = document.getElementById('delModalHint');
  const passIn = document.getElementById('delPassInput'), numEl = document.getElementById('delCountdownNum');
  const barEl = document.getElementById('delCountdownBar'), confirmBtn = document.getElementById('delConfirmBtn');
  const isPerm = source === 'trash_permanent';

  titleEl.textContent = isPerm ? (currentLang === 'bn' ? '⚠️ স্থায়ী ডিলিট' : '⚠️ Permanent Delete') : (currentLang === 'bn' ? '🛡️ নিরাপদ ডিলিট' : '🛡️ Safe Delete');
  targetEl.textContent = displayLabel;

  if (!appState.pin) {
    hintEl.textContent = currentLang === 'bn' ? 'ডিলিট করতে ৪+ ডিজিটের নতুন PIN সেট করুন ও ৩০ সেকেন্ড অপেক্ষা করুন।' : 'Set a 4+ digit PIN & wait 30 seconds.';
    passIn.placeholder = currentLang === 'bn' ? 'নতুন PIN দিন (৪+ সংখ্যা)' : 'New PIN (4+ digits)';
  } else {
    hintEl.textContent = isPerm
      ? (currentLang === 'bn' ? 'চিরতরে মুছে যাবে! PIN দিন ও ৩০ সেকেন্ড অপেক্ষা করুন।' : 'Permanent! Enter PIN & wait 30s.')
      : (currentLang === 'bn' ? 'PIN দিন ও ৩০ সেকেন্ড অপেক্ষা করুন। ৩০ দিন Trash-এ সেভ থাকবে।' : 'Enter PIN & wait 30s. Saved in Cloud Trash for 30 days.');
    passIn.placeholder = currentLang === 'bn' ? 'পাসওয়ার্ড / PIN লিখুন' : 'Enter PIN / Password';
  }

  document.getElementById('delCancelBtn').textContent = currentLang === 'bn' ? 'বাতিল' : 'Cancel';
  passIn.value = ''; confirmBtn.disabled = true; numEl.textContent = '30s'; barEl.style.width = '100%';
  confirmBtn.textContent = currentLang === 'bn' ? 'অপেক্ষা (30s)' : 'Wait (30s)';
  modal.classList.add('open');

  clearInterval(delTimer);
  delTimer = setInterval(() => {
    delSecondsLeft--;
    if (delSecondsLeft > 0) {
      numEl.textContent = `${delSecondsLeft}s`;
      barEl.style.width = `${(delSecondsLeft / 30) * 100}%`;
      confirmBtn.textContent = currentLang === 'bn' ? `অপেক্ষা (${delSecondsLeft}s)` : `Wait (${delSecondsLeft}s)`;
    } else {
      clearInterval(delTimer); numEl.textContent = '0s ✓'; barEl.style.width = '0%';
      confirmBtn.disabled = false;
      confirmBtn.textContent = currentLang === 'bn' ? '🗑️ ডিলিট করুন' : '🗑️ Delete';
    }
  }, 1000);
}

function closeDeleteModal() {
  clearInterval(delTimer); delTimer = null; pendingDeleteAction = null;
  document.getElementById('deleteModal').classList.remove('open');
}

function confirmSafeDelete() {
  if (delSecondsLeft > 0 || !pendingDeleteAction) return;
  const enteredPin = document.getElementById('delPassInput').value.trim();
  if (!appState.pin) {
    if (enteredPin.length < 4) return showToast(currentLang === 'bn' ? '৪+ সংখ্যার PIN দিন!' : 'Enter 4+ digit PIN!', true);
    appState.pin = enteredPin;
  } else if (enteredPin !== appState.pin) {
    return showToast(currentLang === 'bn' ? 'ভুল পাসওয়ার্ড / PIN!' : 'Wrong PIN!', true);
  }

  const { source, payload, displayLabel } = pendingDeleteAction, now = Date.now();
  let deletedData = null;

  if (source === 'trash_permanent') {
    appState.trash.splice(payload, 1);
    closeDeleteModal(); saveState(); renderTrash();
    return showToast(currentLang === 'bn' ? 'স্থায়ীভাবে মুছে ফেলা হয়েছে' : 'Permanently deleted');
  }

  if (source === 'chapter') {
    const h = appState.honors[payload.honorIdx], ch = h.chapters.splice(payload.chIdx, 1)[0];
    normalizeHonor(h); deletedData = { subject: h.subject, code: h.code || '', chapter: ch };
  } else if (source === 'calendar') {
    const ev = appState.calendar[payload.dateStr].splice(payload.evIdx, 1)[0];
    if (!appState.calendar[payload.dateStr].length) delete appState.calendar[payload.dateStr];
    deletedData = { dateStr: payload.dateStr, event: ev };
  } else {
    deletedData = appState[source].splice(payload, 1)[0];
  }

  if (deletedData) {
    appState.trash.unshift({
      id: `${now}_${Math.random().toString(36).slice(2, 6)}`,
      source, label: displayLabel, data: deletedData, deletedAt: now, expiresAt: now + THIRTY_DAYS_MS
    });
  }

  closeDeleteModal(); saveState(); renderAll(); showToast(t('deletedMsg'));
}

function restoreTrashItem(idx) {
  const item = appState.trash[idx]; if (!item) return;
  if (item.source === 'chapter') {
    let target = appState.honors.find(h => h.subject === item.data.subject && (h.code || '') === (item.data.code || ''));
    if (!target) { target = { subject: item.data.subject, code: item.data.code, total: 1, done: 0, chapters: [] }; appState.honors.push(target); }
    if (!Array.isArray(target.chapters)) normalizeHonor(target);
    target.chapters.push(item.data.chapter); normalizeHonor(target);
  } else if (item.source === 'calendar') {
    const ds = item.data.dateStr; if (!appState.calendar[ds]) appState.calendar[ds] = [];
    appState.calendar[ds].push(item.data.event);
  } else if (Array.isArray(appState[item.source])) {
    appState[item.source].push(item.data);
  }
  appState.trash.splice(idx, 1); saveState(); renderAll(); renderTrash();
  showToast(currentLang === 'bn' ? 'সফলভাবে রিস্টোর হয়েছে ♻️' : 'Restored ♻️');
}

function renderTrash() {
  cleanupExpiredTrash();
  const list = document.getElementById('trashList'); list.innerHTML = '';
  if (!appState.trash.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'Trash খালি আছে।' : 'Trash is empty.'}</p>`;
  const now = Date.now(), privSources = ['diary', 'money', 'privateItems'];

  appState.trash.forEach((item, idx) => {
    const daysLeft = Math.max(1, Math.ceil((item.expiresAt - now) / (24 * 60 * 60 * 1000)));
    const hideLabel = privSources.includes(item.source) && !privateUnlocked;
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const badges = document.createElement('div'); badges.style.cssText = 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;';
    const sb = document.createElement('span'); sb.className = 'badge'; sb.textContent = item.source;
    const db = document.createElement('span'); db.className = 'badge badge-success'; db.textContent = currentLang === 'bn' ? `${daysLeft} দিন বাকি` : `${daysLeft}d left`;
    badges.append(sb, db);
    const h4 = document.createElement('h4'); h4.textContent = hideLabel ? (currentLang === 'bn' ? '🔒 প্রাইভেট আইটেম (ভল্ট আনলক করুন)' : '🔒 Private Item (Unlock Vault)') : item.label;
    const p = document.createElement('p'); p.textContent = new Date(item.deletedAt).toLocaleDateString(currentLang === 'bn' ? 'bn-BD' : 'en-US');
    info.append(badges, h4, p);
    const acts = document.createElement('div'); acts.className = 'item-actions';
    const resBtn = document.createElement('button'); resBtn.className = 'btn btn-success btn-sm'; resBtn.textContent = currentLang === 'bn' ? '♻️ রিস্টোর' : '♻️ Restore';
    resBtn.onclick = () => restoreTrashItem(idx);
    const permBtn = document.createElement('button'); permBtn.className = 'btn btn-danger btn-sm'; permBtn.textContent = currentLang === 'bn' ? 'স্থায়ী মুছুন' : 'Erase';
    permBtn.onclick = () => requestSafeDelete('trash_permanent', idx, hideLabel ? 'Private Item' : item.label);
    acts.append(resBtn, permBtn); box.append(info, acts); list.appendChild(box);
  });
}

// --- AUTH (LOGIN ONLY) ---
async function handleAuth() {
  const errEl = document.getElementById('authError'); errEl.textContent = '';
  if (!auth) return errEl.textContent = 'Check internet or Firebase Config.';
  const email = document.getElementById('authEmail').value.trim(), pass = document.getElementById('authPass').value;
  if (!email || pass.length < 6) return errEl.textContent = currentLang === 'bn' ? 'সঠিক ইমেইল ও ৬+ অক্ষরের পাসওয়ার্ড দিন।' : 'Enter valid email & 6+ char password.';
  try {
    await auth.signInWithEmailAndPassword(email, pass);
    showToast(currentLang === 'bn' ? 'লগইন সফল!' : 'Signed in!');
  } catch (e) {
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(e.code)) errEl.textContent = currentLang === 'bn' ? 'ইমেইল বা পাসওয়ার্ড ভুল।' : 'Invalid email or password.';
    else errEl.textContent = e.message;
  }
}

async function resetPassword() {
  if (!auth) return;
  const email = document.getElementById('authEmail').value.trim();
  if (!email) return document.getElementById('authError').textContent = currentLang === 'bn' ? 'ইমেইল লিখুন।' : 'Enter email above.';
  try { await auth.sendPasswordResetEmail(email); showToast(currentLang === 'bn' ? 'রিসেট লিংক পাঠানো হয়েছে!' : 'Reset email sent!'); }
  catch (e) { document.getElementById('authError').textContent = e.message; }
}

function showAppUI(emailText) {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('appWrapper').style.display = 'flex';
  document.getElementById('appWrapper').classList.add('logged-in');
  document.getElementById('mobileHeader').classList.add('logged-in');
  document.getElementById('bottomNav').classList.add('logged-in');
  document.getElementById('userEmailLabel').textContent = emailText;
  document.getElementById('drawerEmail').textContent = emailText;
  buildNav(); renderAll();
}

function showAuthUI() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('appWrapper').style.display = 'none';
  document.getElementById('appWrapper').classList.remove('logged-in');
  document.getElementById('mobileHeader').classList.remove('logged-in');
  document.getElementById('bottomNav').classList.remove('logged-in');
}

function startOfflineMode() {
  isOfflineMode = true; currentUser = null; loadCachedState();
  setSyncStatus(currentLang === 'bn' ? '💾 অফলাইন' : '💾 Offline', '#fbbf24');
  showAppUI('Offline Mode');
}

function logoutUser() {
  if (localStorage.getItem('hub_pending_sync') === 'true' && navigator.onLine && currentUser) saveState(true);
  if (unsubscribeSnapshot) { unsubscribeSnapshot(); unsubscribeSnapshot = null; }
  privateUnlocked = false;
  localStorage.removeItem('hub_last_uid'); localStorage.removeItem('hub_last_email'); localStorage.removeItem('hub_pending_sync');
  if (isOfflineMode) { isOfflineMode = false; showAuthUI(); }
  else if (auth) auth.signOut();
}

// --- PROFILE & PASSWORD CHANGE ---
function renderProfile() {
  const p = appState.profile || emptyProfile;
  const emailText = (currentUser && currentUser.email) || localStorage.getItem('hub_last_email') || 'Offline Mode';
  document.getElementById('profEmailText').textContent = emailText;
  document.getElementById('profDisplayName').textContent = p.name || (currentLang === 'bn' ? 'আপনার নাম সেট করুন' : 'Set Your Name');
  document.getElementById('profDisplayDept').textContent = [p.dept, p.college].filter(Boolean).join(' • ');

  const av = document.getElementById('profAvatarPreview');
  const remBtn = document.getElementById('profRemovePhotoBtn');
  if (p.photo) {
    av.innerHTML = `<img src="${p.photo}" alt="Profile" />`;
    remBtn.style.display = 'inline-block';
  } else {
    av.textContent = p.name ? p.name.trim()[0].toUpperCase() : '👤';
    remBtn.style.display = 'none';
  }

  if (document.activeElement.id !== 'profName') document.getElementById('profName').value = p.name || '';
  if (document.activeElement.id !== 'profDept') document.getElementById('profDept').value = p.dept || '';
  if (document.activeElement.id !== 'profCollege') document.getElementById('profCollege').value = p.college || '';
  if (document.activeElement.id !== 'profPhone') document.getElementById('profPhone').value = p.phone || '';
  if (document.activeElement.id !== 'profBio') document.getElementById('profBio').value = p.bio || '';
}

function saveProfile() {
  appState.profile = {
    ...(appState.profile || emptyProfile),
    name: document.getElementById('profName').value.trim(),
    dept: document.getElementById('profDept').value.trim(),
    college: document.getElementById('profCollege').value.trim(),
    phone: document.getElementById('profPhone').value.trim(),
    bio: document.getElementById('profBio').value.trim()
  };
  saveState();
  initHeader();
  renderProfile();
  showToast(t('savedMsg'));
}

function handleProfilePhoto(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const max = 180;
      let w = img.width, h = img.height;
      if (w > h) { if (w > max) { h = Math.round(h * max / w); w = max; } }
      else { if (h > max) { w = Math.round(w * max / h); h = max; } }
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      appState.profile = { ...(appState.profile || emptyProfile), photo: canvas.toDataURL('image/jpeg', 0.72) };
      saveState(); renderProfile(); showToast(t('savedMsg'));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function removeProfilePhoto() {
  appState.profile = { ...(appState.profile || emptyProfile), photo: '' };
  saveState(); renderProfile(); showToast(t('savedMsg'));
}

async function changeAccountPassword() {
  if (isOfflineMode || !currentUser || !navigator.onLine) {
    return showToast(currentLang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করতে ইন্টারনেট চালু ও লগইন থাকা লাগবে।' : 'Internet connection & sign-in required.', true);
  }
  const curPass = document.getElementById('curAccPass').value;
  const newPass = document.getElementById('newAccPass').value;
  const confPass = document.getElementById('confAccPass').value;
  if (!curPass || newPass.length < 6) return showToast(currentLang === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।' : 'New password must be 6+ chars.', true);
  if (newPass !== confPass) return showToast(currentLang === 'bn' ? 'নতুন পাসওয়ার্ড দুটি মিলছে না!' : 'New passwords do not match!', true);

  try {
    const cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, curPass);
    await currentUser.reauthenticateWithCredential(cred);
    await currentUser.updatePassword(newPass);
    ['curAccPass', 'newAccPass', 'confAccPass'].forEach(id => document.getElementById(id).value = '');
    showToast(currentLang === 'bn' ? 'লগইন পাসওয়ার্ড পরিবর্তন হয়েছে ✓' : 'Password updated ✓');
  } catch (e) {
    if (['auth/wrong-password', 'auth/invalid-credential'].includes(e.code)) {
      showToast(currentLang === 'bn' ? 'বর্তমান পাসওয়ার্ড ভুল হয়েছে!' : 'Current password is wrong!', true);
    } else {
      showToast(e.message, true);
    }
  }
}

// --- NAV & THEME ---
function buildNav() {
  const desktop = document.getElementById('desktopNav'); desktop.innerHTML = '';
  tabIds.forEach(item => {
    const btn = document.createElement('button');
    btn.className = 'nav-btn' + (item.id === activeTab ? ' active' : '');
    btn.textContent = t(item.key);
    btn.onclick = () => switchTab(item.id);
    desktop.appendChild(btn);
  });
  document.querySelectorAll('.bnav-btn[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === activeTab));
}

function switchTab(id) {
  activeTab = id;
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
  buildNav(); window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'home') renderDashboard();
  if (id === 'private') renderPrivateLockState();
  if (id === 'profile') renderProfile();
  if (id === 'trash') renderTrash();
}

function toggleMoreDrawer() { document.getElementById('moreDrawer').classList.toggle('open'); document.getElementById('moreBackdrop').classList.toggle('open'); }
function closeMoreDrawer() { document.getElementById('moreDrawer').classList.remove('open'); document.getElementById('moreBackdrop').classList.remove('open'); }

function initHeader() {
  const h = new Date().getHours();
  let bn = 'শুভ রাত্রি', en = 'Good Night';
  if (h >= 5 && h < 12) { bn = 'শুভ সকাল'; en = 'Good Morning'; }
  else if (h >= 12 && h < 17) { bn = 'শুভ দুপুর'; en = 'Good Afternoon'; }
  else if (h >= 17 && h < 21) { bn = 'শুভ সন্ধ্যা'; en = 'Good Evening'; }
  const firstName = (appState.profile && appState.profile.name) ? `, ${appState.profile.name.split(' ')[0]}` : '';
  document.getElementById('greetingText').textContent = `${currentLang === 'bn' ? bn : en}${firstName}! 👋`;
  document.getElementById('todayText').textContent = new Date().toLocaleDateString(currentLang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
document.getElementById('moneyDate').value = getTodayStr();
document.getElementById('diaryDate').value = getTodayStr();

function applyThemeIcons(isDark) {
  document.getElementById('themeBtn').textContent = isDark ? (currentLang === 'bn' ? '☀️ লাইট' : '☀️ Light') : (currentLang === 'bn' ? '🌙 ডার্ক' : '🌙 Dark');
  document.getElementById('mobileThemeBtn').textContent = isDark ? '☀️' : '🌙';
}
if (localStorage.getItem('hub_theme') === 'dark') document.body.classList.add('dark');
function toggleTheme() {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  localStorage.setItem('hub_theme', isDark ? 'dark' : 'light');
  applyThemeIcons(isDark);
}

// --- 1. HONOURS ---
function normalizeHonor(h) {
  if (!Array.isArray(h.chapters)) {
    const tot = Math.max(1, parseInt(h.total || 1, 10)), dc = Math.min(tot, Math.max(0, parseInt(h.done || 0, 10)));
    h.chapters = Array.from({ length: tot }, (_, k) => ({ name: `Chapter ${k + 1}`, done: k < dc }));
  }
  h.total = h.chapters.length; h.done = h.chapters.filter(c => c.done).length;
}

function switchHonSubTab(mode) {
  const r = mode === 'running';
  document.getElementById('honRunningSection').style.display = r ? 'block' : 'none';
  document.getElementById('honCompletedSection').style.display = r ? 'none' : 'block';
  document.getElementById('honTabRunningBtn').classList.toggle('active', r);
  document.getElementById('honTabCompletedBtn').classList.toggle('active', !r);
}

function renderHonors() {
  document.getElementById('honRunCount').textContent = appState.honors.length;
  const list = document.getElementById('honorsList'); list.innerHTML = '';
  if (!appState.honors.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো চলমান সাবজেক্ট নেই।' : 'No running subjects yet.'}</p>`;

  appState.honors.forEach((h, i) => {
    normalizeHonor(h);
    const key = `${i}_${h.subject}`, isOpen = openHonorKeys.has(key), pct = h.total ? Math.round((h.done / h.total) * 100) : 0;
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const tit = document.createElement('h4'); tit.textContent = h.subject + (h.code ? ` (${h.code})` : '');
    const p = document.createElement('p'); p.textContent = `${currentLang === 'bn' ? 'অধ্যায় সম্পন্ন' : 'Chapters'}: ${h.done} / ${h.total} (${pct}%)`;
    const prog = document.createElement('div'); prog.className = 'progress-wrap'; prog.innerHTML = `<div class="progress-fill" style="width:${pct}%"></div>`;
    info.append(tit, p, prog);

    const acts = document.createElement('div'); acts.className = 'item-actions';
    const tBtn = document.createElement('button'); tBtn.className = 'btn btn-outline btn-sm';
    tBtn.textContent = isOpen ? (currentLang === 'bn' ? '▲ লুকান' : '▲ Hide') : (currentLang === 'bn' ? `▼ অধ্যায় (${h.total})` : `▼ Chapters (${h.total})`);
    tBtn.onclick = () => { if (openHonorKeys.has(key)) openHonorKeys.delete(key); else openHonorKeys.add(key); renderHonors(); };

    const fin = document.createElement('button'); fin.className = 'btn btn-success btn-sm'; fin.textContent = t('doneBtn');
    fin.onclick = () => markHonorCompleted(i);

    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('honors', i, `🎓 ${h.subject}`);
    acts.append(tBtn, fin, del); box.append(info, acts);

    if (isOpen) {
      const panel = document.createElement('div'); panel.className = 'chapter-panel';
      const chList = document.createElement('div'); chList.className = 'chapter-list';
      h.chapters.forEach((ch, chIdx) => {
        const row = document.createElement('div'); row.className = 'chapter-row';
        const left = document.createElement('label'); left.className = 'chapter-left';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!ch.done;
        cb.onchange = () => { ch.done = cb.checked; normalizeHonor(h); saveState(); renderHonors(); };
        const sp = document.createElement('span'); sp.textContent = ch.name; if (ch.done) sp.className = 'done-text';
        left.append(cb, sp);
        const cd = document.createElement('button'); cd.className = 'chapter-del-btn'; cd.textContent = '✕';
        cd.onclick = () => requestSafeDelete('chapter', { honorIdx: i, chIdx }, `📖 ${h.subject} — ${ch.name}`);
        row.append(left, cd); chList.appendChild(row);
      });
      const addRow = document.createElement('div'); addRow.className = 'chapter-add-row';
      const chIn = document.createElement('input'); chIn.type = 'text'; chIn.placeholder = currentLang === 'bn' ? 'নতুন অধ্যায়ের নাম...' : 'New chapter...';
      const chBtn = document.createElement('button'); chBtn.className = 'btn btn-sm'; chBtn.textContent = currentLang === 'bn' ? '+ যোগ' : '+ Add';
      chBtn.onclick = () => {
        if (!chIn.value.trim()) return;
        h.chapters.push({ name: chIn.value.trim(), done: false }); normalizeHonor(h); saveState(); renderHonors(); showToast(t('savedMsg'));
      };
      addRow.append(chIn, chBtn); panel.append(chList, addRow); box.appendChild(panel);
    }
    list.appendChild(box);
  });
}

function addHonor() {
  const subject = document.getElementById('honSubject').value.trim(), code = document.getElementById('honCode').value.trim();
  const raw = document.getElementById('honChapters').value, tot = parseInt(document.getElementById('honTotal').value || '0', 10);
  if (!subject) return showToast(currentLang === 'bn' ? 'সাবজেক্টের নাম লিখুন।' : 'Enter subject name.', true);
  let chapters = raw.split('\n').map(l => l.trim()).filter(Boolean).map(name => ({ name, done: false }));
  if (!chapters.length) {
    if (!tot || tot < 1) return showToast(currentLang === 'bn' ? 'অধ্যায়ের নাম বা সংখ্যা দিন।' : 'Enter chapters or count.', true);
    chapters = Array.from({ length: tot }, (_, k) => ({ name: `Chapter ${k + 1}`, done: false }));
  }
  openHonorKeys.add(`${appState.honors.length}_${subject}`);
  appState.honors.push({ subject, code, total: chapters.length, done: 0, chapters });
  ['honSubject', 'honCode', 'honTotal', 'honChapters'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderHonors(); renderDashboard(); showToast(t('savedMsg'));
}

function markHonorCompleted(i) {
  const h = appState.honors[i];
  const res = prompt(currentLang === 'bn' ? `"${h.subject}" শেষ! গ্রেড/রেজাল্ট লিখুন (ঐচ্ছিক):` : `"${h.subject}" done! Grade/GPA (optional):`) || '';
  appState.completedHonors.push({ year: 'Other', subject: h.subject, code: h.code || '', result: res.trim() });
  appState.honors.splice(i, 1); saveState(); renderHonors(); renderCompletedHonors(); renderDashboard(); showToast(t('savedMsg'));
}

function renderCompletedHonors() {
  document.getElementById('honCompCount').textContent = appState.completedHonors.length;
  const f = document.getElementById('compYearFilter').value, list = document.getElementById('completedHonorsList'); list.innerHTML = '';
  const items = appState.completedHonors.map((c, idx) => ({ ...c, idx })).filter(c => f === 'all' || c.year === f);
  if (!items.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো শেষ হওয়া সাবজেক্ট নেই।' : 'No completed subjects yet.'}</p>`;
  items.slice().reverse().forEach(c => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const top = document.createElement('div'); top.style.cssText = 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;';
    const yb = document.createElement('span'); yb.className = 'badge'; yb.textContent = c.year;
    const db = document.createElement('span'); db.className = 'badge badge-success'; db.textContent = currentLang === 'bn' ? '✓ সম্পন্ন' : '✓ Done';
    top.append(yb, db);
    const h4 = document.createElement('h4'); h4.textContent = c.subject + (c.code ? ` (${c.code})` : '');
    const p = document.createElement('p'); p.textContent = c.result ? `${currentLang === 'bn' ? 'রেজাল্ট' : 'Result'}: ${c.result}` : 'Completed';
    info.append(top, h4, p);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('completedHonors', c.idx, `✅ ${c.subject}`);
    box.append(info, del); list.appendChild(box);
  });
}

function addCompletedHonor() {
  const year = document.getElementById('compYear').value, subject = document.getElementById('compSubject').value.trim();
  const code = document.getElementById('compCode').value.trim(), result = document.getElementById('compResult').value.trim();
  if (!subject) return showToast(currentLang === 'bn' ? 'সাবজেক্টের নাম লিখুন।' : 'Enter subject name.', true);
  appState.completedHonors.push({ year, subject, code, result });
  ['compSubject', 'compCode', 'compResult'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderCompletedHonors(); renderDashboard(); showToast(t('savedMsg'));
}

// --- 2. COURSES ---
function renderCourses() {
  const list = document.getElementById('coursesList'); list.innerHTML = '';
  if (!appState.courses.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'উপরে "+ নতুন কোর্স" বাটনে ক্লিক করুন।' : 'Tap "+ New Course" above.'}</p>`;
  appState.courses.forEach((c, i) => {
    const pct = Math.min(100, Math.round((c.done / c.total) * 100));
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = c.name + (c.platform ? ` — ${c.platform}` : '');
    const p = document.createElement('p'); p.textContent = `${currentLang === 'bn' ? 'ক্লাস' : 'Lessons'}: ${c.done} / ${c.total} (${pct}%)`;
    const prog = document.createElement('div'); prog.className = 'progress-wrap'; prog.innerHTML = `<div class="progress-fill" style="width:${pct}%"></div>`;
    info.append(h4, p, prog);
    const acts = document.createElement('div'); acts.className = 'item-actions';
    if (c.link) { const a = document.createElement('a'); a.href = c.link; a.target = '_blank'; a.className = 'btn btn-outline btn-sm'; a.style.textDecoration = 'none'; a.textContent = '↗'; acts.appendChild(a); }
    const pl = document.createElement('button'); pl.className = 'btn btn-success btn-sm'; pl.textContent = '+1';
    pl.onclick = () => { if (c.done < c.total) { c.done++; saveState(); renderCourses(); } };
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('courses', i, `💻 ${c.name}`);
    acts.append(pl, del); box.append(info, acts); list.appendChild(box);
  });
}

function addCourse() {
  const name = document.getElementById('courseName').value.trim(), platform = document.getElementById('coursePlatform').value.trim();
  const total = parseInt(document.getElementById('courseTotal').value, 10), done = Math.min(total || 0, Math.max(0, parseInt(document.getElementById('courseDone').value || '0', 10)));
  const link = document.getElementById('courseLink').value.trim();
  if (!name || !total || total < 1) return showToast(currentLang === 'bn' ? 'নাম ও ক্লাস সংখ্যা দিন।' : 'Enter course & lessons.', true);
  appState.courses.push({ name, platform, total, done, link });
  ['courseName', 'coursePlatform', 'courseTotal', 'courseDone', 'courseLink'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('courseFormCard').style.display = 'none';
  saveState(); renderCourses(); renderDashboard(); showToast(t('savedMsg'));
}

// --- 3. AI TOOLS ---
function setLinkFilter(cat, btn) {
  activeLinkFilter = cat;
  document.querySelectorAll('#linkFilterPills .pill-filter').forEach(b => b.classList.remove('active'));
  btn.classList.add('active'); renderLinks();
}

function renderLinks() {
  const grid = document.getElementById('linksGrid'); grid.innerHTML = '';
  const items = appState.links.map((l, idx) => ({ ...l, idx })).filter(l => activeLinkFilter === 'all' || l.cat === activeLinkFilter);
  if (!items.length) return grid.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো লিংক নেই।' : 'No links found.'}</p>`;
  items.forEach(l => {
    const card = document.createElement('div'); card.className = 'link-card';
    const top = document.createElement('div'); top.className = 'link-card-top';
    const left = document.createElement('div');
    const b = document.createElement('span'); b.className = 'badge'; b.textContent = l.cat;
    const tit = document.createElement('div'); tit.className = 'link-card-title'; tit.style.marginTop = '5px'; tit.textContent = l.name;
    const url = document.createElement('div'); url.className = 'link-card-url'; url.textContent = l.url.replace(/^https?:\/\//, '');
    left.append(b, tit, url);
    const del = document.createElement('button'); del.className = 'chapter-del-btn'; del.textContent = '✕';
    del.onclick = () => requestSafeDelete('links', l.idx, `🤖 ${l.name}`);
    top.append(left, del);
    const acts = document.createElement('div'); acts.className = 'link-card-actions';
    const open = document.createElement('a'); open.href = l.url; open.target = '_blank'; open.rel = 'noopener noreferrer';
    open.className = 'btn btn-primary-grad btn-sm'; open.style.cssText = 'text-decoration:none;width:100%;text-align:center;'; open.textContent = t('openBtn');
    acts.appendChild(open); card.append(top, acts); grid.appendChild(card);
  });
}

function addCustomLink() {
  const name = document.getElementById('linkName').value.trim(), cat = document.getElementById('linkCat').value;
  let url = document.getElementById('linkUrl').value.trim();
  if (!name || !url) return showToast(currentLang === 'bn' ? 'নাম ও লিংক দিন।' : 'Enter name & URL.', true);
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  appState.links.unshift({ name, cat, url });
  document.getElementById('linkName').value = ''; document.getElementById('linkUrl').value = '';
  document.getElementById('linkFormCard').style.display = 'none';
  saveState(); renderLinks(); showToast(t('savedMsg'));
}

// --- 4. PRIVATE VAULT ---
function switchPrivSubTab(mode) {
  document.getElementById('privSubDiary').style.display = mode === 'diary' ? 'block' : 'none';
  document.getElementById('privSubMoney').style.display = mode === 'money' ? 'block' : 'none';
  document.getElementById('privSubNotes').style.display = mode === 'notes' ? 'block' : 'none';
  document.getElementById('privTabDiary').classList.toggle('active', mode === 'diary');
  document.getElementById('privTabMoney').classList.toggle('active', mode === 'money');
  document.getElementById('privTabNotes').classList.toggle('active', mode === 'notes');
}

function renderPrivateLockState() {
  const lv = document.getElementById('privateLockedView'), uv = document.getElementById('privateUnlockedView');
  const lb = document.getElementById('lockNowBtn'), cb = document.getElementById('changePinBtn');
  const pt = document.getElementById('pinTitle'), ps = document.getElementById('pinSubtitle'), pb = document.getElementById('pinSubmitBtn');
  if (!appState.pin) {
    privateUnlocked = false; lv.style.display = 'block'; uv.style.display = 'none'; lb.style.display = 'none'; cb.style.display = 'none';
    pt.textContent = currentLang === 'bn' ? 'নতুন গোপন PIN সেট করুন' : 'Set a New Secret PIN';
    ps.textContent = currentLang === 'bn' ? 'ডায়েরি, টাকা ও ডিলিট সুরক্ষায় ৪-৮ ডিজিটের PIN দিন।' : 'Set a 4-8 digit PIN for vault & safe delete.';
    pb.textContent = currentLang === 'bn' ? 'PIN সেট ও আনলক করুন' : 'Set PIN & Unlock';
  } else if (!privateUnlocked) {
    lv.style.display = 'block'; uv.style.display = 'none'; lb.style.display = 'none'; cb.style.display = 'none';
    pt.textContent = currentLang === 'bn' ? 'প্রাইভেট ভল্ট লক করা আছে' : 'Private Vault Locked';
    ps.textContent = currentLang === 'bn' ? 'ভিতরে যেতে আপনার গোপন PIN দিন।' : 'Enter your PIN to unlock.';
    pb.textContent = currentLang === 'bn' ? 'আনলক করুন' : 'Unlock';
  } else {
    lv.style.display = 'none'; uv.style.display = 'block'; lb.style.display = 'inline-block'; cb.style.display = 'inline-block';
    renderDiary(); renderMoney(); renderPrivateItems();
  }
}

function handlePinSubmit() {
  const val = document.getElementById('pinInput').value.trim();
  if (val.length < 4) return showToast(currentLang === 'bn' ? '৪+ সংখ্যার PIN দিন।' : 'Enter 4+ digit PIN.', true);
  if (!appState.pin) { appState.pin = val; privateUnlocked = true; saveState(); showToast(t('savedMsg')); }
  else if (val === appState.pin) { privateUnlocked = true; showToast('Unlocked 🔓'); }
  else return showToast(currentLang === 'bn' ? 'ভুল PIN!' : 'Wrong PIN!', true);
  document.getElementById('pinInput').value = ''; renderPrivateLockState();
}

function lockPrivate() { privateUnlocked = false; renderPrivateLockState(); showToast('Locked 🔒'); }
function changePin() {
  const np = prompt(currentLang === 'bn' ? 'নতুন PIN লিখুন (৪+ সংখ্যা):' : 'New PIN (4+ digits):');
  if (np && np.trim().length >= 4) { appState.pin = np.trim(); saveState(); showToast(t('savedMsg')); }
}

function renderDiary() {
  const list = document.getElementById('diaryList'); list.innerHTML = '';
  if (!appState.diary.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো ডায়েরি লেখা হয়নি।' : 'No diary entries yet.'}</p>`;
  appState.diary.slice().reverse().forEach((d, revIdx) => {
    const idx = appState.diary.length - 1 - revIdx;
    const card = document.createElement('div'); card.className = 'diary-card';
    const top = document.createElement('div'); top.className = 'diary-top';
    const badges = document.createElement('div'); badges.style.cssText = 'display:flex;gap:0.4rem;flex-wrap:wrap;';
    const db = document.createElement('span'); db.className = 'badge'; db.textContent = `📅 ${d.date}`;
    const mb = document.createElement('span'); mb.className = 'badge badge-success'; mb.textContent = d.mood;
    badges.append(db, mb);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('diary', idx, `📔 ${d.title || d.date}`);
    top.append(badges, del); card.appendChild(top);
    if (d.title) { const h4 = document.createElement('h4'); h4.textContent = d.title; card.appendChild(h4); }
    const body = document.createElement('div'); body.className = 'diary-body'; body.textContent = d.text;
    card.appendChild(body); list.appendChild(card);
  });
}

function addDiaryEntry() {
  const date = document.getElementById('diaryDate').value || getTodayStr(), mood = document.getElementById('diaryMood').value;
  const title = document.getElementById('diaryTitle').value.trim(), text = document.getElementById('diaryText').value.trim();
  if (!text) return showToast(currentLang === 'bn' ? 'ডায়েরিতে কিছু লিখুন।' : 'Write something first.', true);
  appState.diary.push({ date, mood, title, text });
  document.getElementById('diaryTitle').value = ''; document.getElementById('diaryText').value = '';
  saveState(); renderDiary(); showToast(t('savedMsg'));
}

function renderMoney() {
  let inc = 0, exp = 0;
  appState.money.forEach(x => { if (x.type === 'income') inc += x.amount; else exp += x.amount; });
  document.getElementById('moneyIncome').textContent = `৳ ${inc.toLocaleString()}`;
  document.getElementById('moneyExpense').textContent = `৳ ${exp.toLocaleString()}`;
  document.getElementById('moneyBalance').textContent = `৳ ${(inc - exp).toLocaleString()}`;
  const f = document.getElementById('moneyFilter').value, list = document.getElementById('moneyList'); list.innerHTML = '';
  const items = appState.money.map((x, idx) => ({ ...x, idx })).filter(x => f === 'all' || x.type === f);
  if (!items.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো হিসাব নেই।' : 'No transactions.'}</p>`;
  items.slice().reverse().forEach(x => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = x.desc;
    const p = document.createElement('p'); p.textContent = `${x.date} • ${x.type === 'income' ? (currentLang === 'bn' ? 'আয়' : 'Income') : (currentLang === 'bn' ? 'ব্যয়' : 'Expense')}`;
    info.append(h4, p);
    const acts = document.createElement('div'); acts.className = 'item-actions';
    const amt = document.createElement('span'); amt.className = x.type === 'income' ? 'income-text' : 'expense-text';
    amt.textContent = `${x.type === 'income' ? '+' : '-'} ৳${x.amount.toLocaleString()}`;
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = '✕';
    del.onclick = () => requestSafeDelete('money', x.idx, `💰 ${x.desc} (৳${x.amount})`);
    acts.append(amt, del); box.append(info, acts); list.appendChild(box);
  });
}

function addMoney() {
  const type = document.getElementById('moneyType').value, amount = parseFloat(document.getElementById('moneyAmount').value);
  const desc = document.getElementById('moneyDesc').value.trim(), date = document.getElementById('moneyDate').value || getTodayStr();
  if (!amount || amount <= 0 || !desc) return showToast(currentLang === 'bn' ? 'টাকা ও বিবরণ দিন।' : 'Enter amount & description.', true);
  appState.money.push({ type, amount, desc, date });
  document.getElementById('moneyAmount').value = ''; document.getElementById('moneyDesc').value = '';
  saveState(); renderMoney(); showToast(t('savedMsg'));
}

function renderPrivateItems() {
  const list = document.getElementById('privateList'); list.innerHTML = '';
  if (!appState.privateItems.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো গোপন তথ্য নেই।' : 'No secret notes.'}</p>`;
  appState.privateItems.forEach((p, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = p.title;
    const sec = document.createElement('p'); sec.textContent = '••••••••••••'; let vis = false;
    info.append(h4, sec);
    if (p.note) { const ex = document.createElement('p'); ex.textContent = p.note; info.appendChild(ex); }
    const acts = document.createElement('div'); acts.className = 'item-actions';
    const eye = document.createElement('button'); eye.className = 'btn btn-outline btn-sm'; eye.textContent = t('viewBtn');
    eye.onclick = () => { vis = !vis; sec.textContent = vis ? p.secret : '••••••••••••'; eye.textContent = vis ? t('hideEyeBtn') : t('viewBtn'); };
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('privateItems', i, `🔑 ${p.title}`);
    acts.append(eye, del); box.append(info, acts); list.appendChild(box);
  });
}

function addPrivateItem() {
  const title = document.getElementById('privTitle').value.trim(), secret = document.getElementById('privSecret').value.trim(), note = document.getElementById('privNote').value.trim();
  if (!title || !secret) return showToast(currentLang === 'bn' ? 'শিরোনাম ও তথ্য দিন।' : 'Enter title & secret.', true);
  appState.privateItems.push({ title, secret, note });
  ['privTitle', 'privSecret', 'privNote'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderPrivateItems(); showToast(t('savedMsg'));
}

// --- 5. ROUTINE ---
function renderRoutine() {
  const list = document.getElementById('routineList'); list.innerHTML = '';
  if (!appState.routines.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'ডেইলি রুটিন যোগ করুন।' : 'Add your daily routine.'}</p>`;
  appState.routines.forEach((r, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.7rem;flex:1;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:20px;height:20px;cursor:pointer;'; cb.checked = !!r.done;
    cb.onchange = () => { r.done = cb.checked; saveState(); renderRoutine(); renderDashboard(); };
    const info = document.createElement('div');
    const h4 = document.createElement('h4'); h4.textContent = r.task; if (r.done) h4.className = 'done-text';
    const p = document.createElement('p'); p.style.cssText = 'font-size:0.82rem;color:var(--muted);'; p.textContent = `🕒 ${r.time}`;
    info.append(h4, p); left.append(cb, info);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('routines', i, `⏰ ${r.task}`);
    box.append(left, del); list.appendChild(box);
  });
}

function addRoutine() {
  const time = document.getElementById('routTime').value.trim(), task = document.getElementById('routTask').value.trim();
  if (!time || !task) return showToast(currentLang === 'bn' ? 'সময় ও কাজ লিখুন।' : 'Enter time & task.', true);
  appState.routines.push({ time, task, done: false });
  document.getElementById('routTime').value = ''; document.getElementById('routTask').value = '';
  saveState(); renderRoutine(); renderDashboard(); showToast(t('savedMsg'));
}
function resetRoutineChecks() { appState.routines.forEach(r => r.done = false); saveState(); renderRoutine(); renderDashboard(); showToast(t('savedMsg')); }

// --- 6. GOALS ---
goalFreeNoteEl.addEventListener('input', () => {
  appState.goalNote = goalFreeNoteEl.value;
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => {
    saveState();
    const b = document.getElementById('goalSaveBadge'); b.style.display = 'inline-block';
    setTimeout(() => b.style.display = 'none', 1200);
  }, 600);
});

function renderGoals() {
  if (document.activeElement !== goalFreeNoteEl) goalFreeNoteEl.value = appState.goalNote || '';
  const list = document.getElementById('goalsList'); list.innerHTML = '';
  if (!appState.goals.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো গোল সেট করা হয়নি।' : 'No goals set yet.'}</p>`;
  appState.goals.forEach((g, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.7rem;flex:1;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:20px;height:20px;cursor:pointer;'; cb.checked = !!g.done;
    cb.onchange = () => { g.done = cb.checked; saveState(); renderGoals(); renderDashboard(); };
    const info = document.createElement('div');
    const h4 = document.createElement('h4'); h4.textContent = g.title; if (g.done) h4.className = 'done-text';
    const p = document.createElement('p'); p.style.cssText = 'font-size:0.82rem;color:var(--muted);'; p.textContent = `${g.cat}${g.date ? ' • ' + g.date : ''}`;
    info.append(h4, p); left.append(cb, info);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('goals', i, `🎯 ${g.title}`);
    box.append(left, del); list.appendChild(box);
  });
}

function addGoal() {
  const title = document.getElementById('goalTitle').value.trim(), cat = document.getElementById('goalCat').value, date = document.getElementById('goalDate').value;
  if (!title) return showToast(currentLang === 'bn' ? 'লক্ষ্য লিখুন।' : 'Enter goal.', true);
  appState.goals.push({ title, cat, date, done: false });
  document.getElementById('goalTitle').value = ''; document.getElementById('goalDate').value = '';
  saveState(); renderGoals(); renderDashboard(); showToast(t('savedMsg'));
}

// --- 7. CALENDAR ---
function renderCalendar() {
  const mBn = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  const mEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dBn = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'], dEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  document.getElementById('calMonthYear').textContent = `${(currentLang === 'bn' ? mBn : mEn)[calMonth]} ${calYear}`;
  const grid = document.getElementById('calGrid'); grid.innerHTML = '';
  (currentLang === 'bn' ? dBn : dEn).forEach(d => { const el = document.createElement('div'); el.className = 'cal-day-name'; el.textContent = d; grid.appendChild(el); });
  const firstDay = new Date(calYear, calMonth, 1).getDay(), daysInMonth = new Date(calYear, calMonth + 1, 0).getDate(), todayStr = getTodayStr();
  for (let i = 0; i < firstDay; i++) { const e = document.createElement('div'); e.className = 'cal-cell empty'; grid.appendChild(e); }
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cell = document.createElement('div'); cell.className = 'cal-cell';
    if (ds === todayStr) cell.classList.add('today'); if (ds === selectedDate) cell.classList.add('selected');
    cell.textContent = d;
    if (appState.calendar[ds] && appState.calendar[ds].length) { const dot = document.createElement('div'); dot.className = 'cal-dot'; cell.appendChild(dot); }
    cell.onclick = () => { selectedDate = ds; renderCalendar(); };
    grid.appendChild(cell);
  }
  renderDayEvents();
}

function changeMonth(delta) {
  calMonth += delta;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
}

function renderDayEvents() {
  document.getElementById('selectedDateHeading').textContent = `📅 ${selectedDate} — ${currentLang === 'bn' ? 'ইভেন্টসমূহ' : 'Events'}`;
  const list = document.getElementById('calEventsList'); list.innerHTML = '';
  const evs = appState.calendar[selectedDate] || [];
  if (!evs.length) return list.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'কোনো ইভেন্ট নেই।' : 'No events on this date.'}</p>`;
  evs.forEach((ev, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = ev.title;
    const p = document.createElement('p'); p.textContent = ev.type; info.append(h4, p);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = t('delBtn');
    del.onclick = () => requestSafeDelete('calendar', { dateStr: selectedDate, evIdx: i }, `📅 ${selectedDate} — ${ev.title}`);
    box.append(info, del); list.appendChild(box);
  });
}

function addCalEvent() {
  const title = document.getElementById('calEventTitle').value.trim(), type = document.getElementById('calEventType').value;
  if (!title) return showToast(currentLang === 'bn' ? 'ইভেন্টের নাম লিখুন।' : 'Enter event name.', true);
  if (!appState.calendar[selectedDate]) appState.calendar[selectedDate] = [];
  appState.calendar[selectedDate].push({ title, type });
  document.getElementById('calEventTitle').value = ''; saveState(); renderCalendar(); renderDashboard(); showToast(t('savedMsg'));
}

// --- DASHBOARD ---
function renderDashboard() {
  document.getElementById('dashHonors').textContent = currentLang === 'bn' ? `${appState.honors.length} টি (${appState.completedHonors.length} শেষ)` : `${appState.honors.length} (${appState.completedHonors.length} Done)`;
  document.getElementById('dashCourses').textContent = currentLang === 'bn' ? `${appState.courses.length} টি` : `${appState.courses.length}`;
  const doneR = appState.routines.filter(r => r.done).length;
  document.getElementById('dashRoutine').textContent = `${appState.routines.length ? Math.round((doneR / appState.routines.length) * 100) : 0}%`;
  const doneG = appState.goals.filter(g => g.done).length;
  document.getElementById('dashGoals').textContent = `${doneG}/${appState.goals.length}`;

  const evC = document.getElementById('dashEvents'); evC.innerHTML = '';
  const todayStr = getTodayStr();
  const upcoming = Object.keys(appState.calendar).filter(d => d >= todayStr).sort().slice(0, 4);
  if (!upcoming.length) evC.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'সামনে কোনো ইভেন্ট নেই।' : 'No upcoming events.'}</p>`;
  else upcoming.forEach(d => appState.calendar[d].forEach(ev => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = ev.title;
    const p = document.createElement('p'); p.textContent = `${d} • ${ev.type}`; info.append(h4, p);
    box.appendChild(info); evC.appendChild(box);
  }));

  const rC = document.getElementById('dashRoutineList'); rC.innerHTML = '';
  if (!appState.routines.length) rC.innerHTML = `<p style="color:var(--muted);">${currentLang === 'bn' ? 'ডেইলি রুটিন যোগ করুন।' : 'Add daily routine tasks.'}</p>`;
  else appState.routines.forEach(r => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.65rem;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:19px;height:19px;cursor:pointer;'; cb.checked = !!r.done;
    cb.onchange = () => { r.done = cb.checked; saveState(); renderDashboard(); renderRoutine(); };
    const sp = document.createElement('span'); sp.textContent = `${r.time} — ${r.task}`; if (r.done) sp.className = 'done-text';
    left.append(cb, sp); box.appendChild(left); rC.appendChild(box);
  });
}

function renderAll() {
  cleanupExpiredTrash();
  initHeader();
  renderHonors(); renderCompletedHonors(); renderCourses(); renderLinks();
  renderRoutine(); renderGoals(); renderCalendar(); renderDashboard(); renderProfile();
  if (activeTab === 'private') renderPrivateLockState();
  if (activeTab === 'trash') renderTrash();
}

// --- BACKUP & RESTORE ---
function exportBackup() {
  const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `my-hub-backup-${getTodayStr()}.json`; a.click();
  showToast(currentLang === 'bn' ? 'ব্যাকআপ ডাউনলোড হয়েছে!' : 'Backup downloaded!');
}

function importBackup(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      appState = { ...appState, ...JSON.parse(e.target.result) };
      saveState(); renderAll(); showToast(currentLang === 'bn' ? 'ব্যাকআপ রিস্টোর হয়েছে!' : 'Backup restored!');
    } catch { showToast(currentLang === 'bn' ? 'সঠিক ব্যাকআপ ফাইল দিন।' : 'Invalid backup file.', true); }
  };
  reader.readAsText(file);
}

// --- BOOT ---
applyLanguage();

if (auth) {
  auth.onAuthStateChanged(async user => {
    if (user) {
      isOfflineMode = false; currentUser = user;
      localStorage.setItem('hub_last_uid', user.uid);
      localStorage.setItem('hub_last_email', user.email || '');
      loadCachedState(); showAppUI(user.email);

      if (navigator.onLine) await syncPendingIfAny();
      else setSyncStatus(currentLang === 'bn' ? '📴 অফলাইন' : '📴 Offline', '#fbbf24');

      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeSnapshot = db.collection('users').doc(user.uid).onSnapshot(doc => {
        if (isSyncingPending || localStorage.getItem('hub_pending_sync') === 'true' || !navigator.onLine) return;
        if (doc.exists && !doc.metadata.fromCache) {
          const d = doc.data();
          appState = {
            profile: { ...emptyProfile, ...(d.profile || {}) },
            honors: d.honors || [], completedHonors: d.completedHonors || [], courses: d.courses || [],
            links: Array.isArray(d.links) ? d.links : [...defaultLinks], diary: d.diary || [],
            money: d.money || [], privateItems: d.privateItems || [], pin: d.pin || '',
            routines: d.routines || [], goals: d.goals || [], goalNote: d.goalNote || '',
            calendar: d.calendar || {}, trash: Array.isArray(d.trash) ? d.trash : []
          };
          cleanupExpiredTrash();
          localStorage.setItem('hub_cloud_cache', JSON.stringify(appState));
          renderAll();
          setSyncStatus(currentLang === 'bn' ? '☁️ অনলাইনে সেভ' : '☁️ Saved', '#4ade80');
        } else if (!doc.metadata.fromCache) {
          setSyncStatus(currentLang === 'bn' ? '☁️ প্রস্তুত' : '☁️ Ready', '#4ade80');
        }
      }, () => setSyncStatus(currentLang === 'bn' ? '📴 অফলাইন ক্যাশ' : '📴 Cached', '#fbbf24'));
    } else if (!isOfflineMode) {
      if (!navigator.onLine && localStorage.getItem('hub_last_uid')) {
        loadCachedState(); showAppUI(localStorage.getItem('hub_last_email') || 'Offline');
        setSyncStatus(currentLang === 'bn' ? '📴 অফলাইন' : '📴 Offline', '#fbbf24');
        return;
      }
      currentUser = null; localStorage.removeItem('hub_last_uid'); localStorage.removeItem('hub_last_email'); showAuthUI();
    }
  });
}

(function bootCachedSession() {
  const lastUid = localStorage.getItem('hub_last_uid'), lastEmail = localStorage.getItem('hub_last_email');
  if (lastUid) {
    loadCachedState(); showAppUI(lastEmail || 'My Account');
    setSyncStatus(navigator.onLine ? '🔄 Syncing...' : '📴 Offline', navigator.onLine ? '#38bdf8' : '#fbbf24');
    setTimeout(() => {
      const sb = document.getElementById('mobileSyncBadge');
      if (sb && sb.textContent.includes('🔄')) setSyncStatus(navigator.onLine ? '☁️ Connected' : '📴 Offline', navigator.onLine ? '#4ade80' : '#fbbf24');
    }, 4500);
  }
})();