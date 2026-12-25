// =========================================================================
// Firebase Config (personal-website-4a503)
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

const isFirebaseConfigured = firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY";
let auth = null, db = null, currentUser = null, isOfflineMode = false, unsubscribeSnapshot = null, isSignupMode = false;

if (isFirebaseConfigured) {
  firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  db = firebase.firestore();
} else {
  document.getElementById('setupBanner').style.display = 'block';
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

let appState = {
  honors: [],
  completedHonors: [],
  courses: [],
  links: [...defaultLinks],
  diary: [],
  money: [],
  privateItems: [],
  pin: '',
  routines: [],
  goals: [],
  goalNote: '',
  calendar: {}
};

function showToast(msg, isError = false) {
  const box = document.getElementById('toastBox');
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function setSyncStatus(text, color = '#4ade80') {
  const el = document.getElementById('syncStatus');
  const mob = document.getElementById('mobileSyncBadge');
  if (el) { el.textContent = text; el.style.color = color; }
  if (mob) { mob.textContent = text; mob.style.color = color; }
}

function toggleBox(id, btn) {
  const el = document.getElementById(id);
  const hidden = el.style.display === 'none';
  el.style.display = hidden ? 'block' : 'none';
  if (btn) btn.textContent = hidden ? 'লুকান ▲' : 'দেখুন ▼';
}

let noteSaveTimer = null;
async function saveState() {
  localStorage.setItem('hub_cloud_cache', JSON.stringify(appState));
  if (isOfflineMode || !currentUser || !db) {
    setSyncStatus('💾 অফলাইন সেভ', '#fbbf24');
    return;
  }
  setSyncStatus('🔄 সেভ হচ্ছে...', '#38bdf8');
  try {
    await db.collection('users').doc(currentUser.uid).set({
      ...appState,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    setSyncStatus('☁️ অনলাইনে সেভ', '#4ade80');
  } catch (err) {
    console.error(err);
    setSyncStatus('❌ সেভ এরর', '#f87171');
    showToast('অনলাইনে সেভ করতে সমস্যা হয়েছে!', true);
  }
}

// --- AUTH ---
function toggleAuthMode() {
  isSignupMode = !isSignupMode;
  document.getElementById('authError').textContent = '';
  document.getElementById('authSubmitBtn').textContent = isSignupMode ? 'নতুন অ্যাকাউন্ট খুলুন' : 'লগইন করুন';
  document.getElementById('authSwitchText').textContent = isSignupMode ? 'আগেই অ্যাকাউন্ট আছে?' : 'নতুন অ্যাকাউন্ট খুলতে চান?';
  document.getElementById('authSwitchLink').textContent = isSignupMode ? 'লগইন করুন' : 'সাইন আপ করুন';
  document.getElementById('authSubtitle').textContent = isSignupMode ? 'একটি নতুন অ্যাকাউন্ট তৈরি করুন' : 'আপনার পড়াশোনা ও জীবনের সব হিসাব ক্লাউডে সেভ রাখুন';
}

async function handleAuth() {
  const errEl = document.getElementById('authError');
  errEl.textContent = '';
  if (!isFirebaseConfigured) return errEl.textContent = 'Firebase Config সেট করুন।';
  const email = document.getElementById('authEmail').value.trim();
  const pass = document.getElementById('authPass').value;
  if (!email || pass.length < 6) return errEl.textContent = 'সঠিক ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
  try {
    if (isSignupMode) {
      await auth.createUserWithEmailAndPassword(email, pass);
      showToast('অ্যাকাউন্ট তৈরি সফল হয়েছে!');
    } else {
      await auth.signInWithEmailAndPassword(email, pass);
      showToast('সফলভাবে লগইন হয়েছে!');
    }
  } catch (e) {
    if (e.code === 'auth/email-already-in-use') errEl.textContent = 'এই ইমেইলে আগেই অ্যাকাউন্ট খোলা আছে।';
    else if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(e.code)) errEl.textContent = 'ইমেইল বা পাসওয়ার্ড ভুল হয়েছে।';
    else errEl.textContent = e.message;
  }
}

async function resetPassword() {
  if (!isFirebaseConfigured) return;
  const email = document.getElementById('authEmail').value.trim();
  if (!email) return document.getElementById('authError').textContent = 'উপরে আপনার ইমেইল লিখুন।';
  try {
    await auth.sendPasswordResetEmail(email);
    showToast('ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে!');
  } catch (e) { document.getElementById('authError').textContent = e.message; }
}

function showAppUI(emailText) {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('appWrapper').style.display = 'flex';
  document.getElementById('appWrapper').classList.add('logged-in');
  document.getElementById('mobileHeader').classList.add('logged-in');
  document.getElementById('bottomNav').classList.add('logged-in');
  document.getElementById('userEmailLabel').textContent = emailText;
  document.getElementById('drawerEmail').textContent = emailText;
  buildNav();
  renderAll();
}

function showAuthUI() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('appWrapper').style.display = 'none';
  document.getElementById('appWrapper').classList.remove('logged-in');
  document.getElementById('mobileHeader').classList.remove('logged-in');
  document.getElementById('bottomNav').classList.remove('logged-in');
}

function startOfflineMode() {
  isOfflineMode = true;
  currentUser = null;
  try {
    const cached = localStorage.getItem('hub_cloud_cache');
    if (cached) appState = { ...appState, ...JSON.parse(cached) };
  } catch {}
  setSyncStatus('💾 অফলাইন মোড', '#fbbf24');
  showAppUI('Offline Mode');
}

function logoutUser() {
  if (unsubscribeSnapshot) { unsubscribeSnapshot(); unsubscribeSnapshot = null; }
  privateUnlocked = false;
  if (isOfflineMode) { isOfflineMode = false; showAuthUI(); }
  else if (auth) auth.signOut();
}

if (auth) {
  auth.onAuthStateChanged(user => {
    if (user) {
      isOfflineMode = false;
      currentUser = user;
      setSyncStatus('🔄 লোড হচ্ছে...', '#38bdf8');
      showAppUI(user.email);

      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeSnapshot = db.collection('users').doc(user.uid).onSnapshot(doc => {
        if (doc.exists) {
          const data = doc.data();
          appState = {
            honors: data.honors || [],
            completedHonors: data.completedHonors || [],
            courses: data.courses || [],
            links: Array.isArray(data.links) ? data.links : [...defaultLinks],
            diary: data.diary || [],
            money: data.money || [],
            privateItems: data.privateItems || [],
            pin: data.pin || '',
            routines: data.routines || [],
            goals: data.goals || [],
            goalNote: data.goalNote || '',
            calendar: data.calendar || {}
          };
          renderAll();
        } else {
          saveState();
        }
        setSyncStatus('☁️ অনলাইনে সেভ', '#4ade80');
      }, err => {
        console.error(err);
        setSyncStatus('❌ কানেকশন এরর', '#f87171');
      });
    } else if (!isOfflineMode) {
      currentUser = null;
      showAuthUI();
    }
  });
}

// --- NAV & THEME ---
const tabs = [
  { id: 'home', label: '🏠 হোম ড্যাশবোর্ড' },
  { id: 'honors', label: '🎓 অনার্স সাবজেক্ট' },
  { id: 'courses', label: '💻 অনলাইন কোর্স' },
  { id: 'links', label: '🤖 AI Tools ও সাইট' },
  { id: 'private', label: '🔒 প্রাইভেট (ডায়েরি ও টাকা)' },
  { id: 'routine', label: '⏰ ডেইলি রুটিন' },
  { id: 'goals', label: '🎯 পার্সোনাল গোলস' },
  { id: 'calendar', label: '📅 ক্যালেন্ডার' }
];
let activeTab = 'home';

function buildNav() {
  const desktop = document.getElementById('desktopNav');
  desktop.innerHTML = '';
  tabs.forEach(t => {
    const btn = document.createElement('button');
    btn.className = 'nav-btn' + (t.id === activeTab ? ' active' : '');
    btn.textContent = t.label;
    btn.onclick = () => switchTab(t.id);
    desktop.appendChild(btn);
  });
  document.querySelectorAll('.bnav-btn[data-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  });
}

function switchTab(id) {
  activeTab = id;
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
  buildNav();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'home') renderDashboard();
  if (id === 'private') renderPrivateLockState();
}

function toggleMoreDrawer() {
  document.getElementById('moreDrawer').classList.toggle('open');
  document.getElementById('moreBackdrop').classList.toggle('open');
}
function closeMoreDrawer() {
  document.getElementById('moreDrawer').classList.remove('open');
  document.getElementById('moreBackdrop').classList.remove('open');
}

(function initHeader() {
  const h = new Date().getHours();
  let greet = 'শুভ রাত্রি! 🌙';
  if (h >= 5 && h < 12) greet = 'শুভ সকাল! ☀️';
  else if (h >= 12 && h < 17) greet = 'শুভ দুপুর! 🌤️';
  else if (h >= 17 && h < 21) greet = 'শুভ সন্ধ্যা! 🌆';
  document.getElementById('greetingText').textContent = greet;
  document.getElementById('todayText').textContent = new Date().toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById('moneyDate').value = getTodayStr();
  document.getElementById('diaryDate').value = getTodayStr();
})();

function applyThemeIcons(isDark) {
  document.getElementById('themeBtn').textContent = isDark ? '☀️ লাইট মোড' : '🌙 ডার্ক মোড';
  document.getElementById('mobileThemeBtn').textContent = isDark ? '☀️' : '🌙';
}
if (localStorage.getItem('hub_theme') === 'dark') { document.body.classList.add('dark'); applyThemeIcons(true); }
function toggleTheme() {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  localStorage.setItem('hub_theme', isDark ? 'dark' : 'light');
  applyThemeIcons(isDark);
}

// --- 1. HONOURS ---
const openHonorKeys = new Set();
function getHonorKey(h, i) { return `${i}_${h.subject}`; }
function normalizeHonor(h) {
  if (!Array.isArray(h.chapters)) {
    const total = Math.max(1, parseInt(h.total || 1, 10));
    const doneCount = Math.min(total, Math.max(0, parseInt(h.done || 0, 10)));
    h.chapters = [];
    for (let k = 1; k <= total; k++) h.chapters.push({ name: `অধ্যায় ${k}`, done: k <= doneCount });
  }
  h.total = h.chapters.length;
  h.done = h.chapters.filter(c => c.done).length;
}

function switchHonSubTab(mode) {
  const isRun = mode === 'running';
  document.getElementById('honRunningSection').style.display = isRun ? 'block' : 'none';
  document.getElementById('honCompletedSection').style.display = isRun ? 'none' : 'block';
  document.getElementById('honTabRunningBtn').classList.toggle('active', isRun);
  document.getElementById('honTabCompletedBtn').classList.toggle('active', !isRun);
}

function renderHonors() {
  document.getElementById('honRunCount').textContent = appState.honors.length;
  const list = document.getElementById('honorsList');
  list.innerHTML = '';
  if (!appState.honors.length) return list.innerHTML = '<p style="color:var(--muted);">কোনো চলমান সাবজেক্ট নেই।</p>';

  appState.honors.forEach((h, i) => {
    normalizeHonor(h);
    const key = getHonorKey(h, i);
    const isOpen = openHonorKeys.has(key);
    const pct = h.total ? Math.round((h.done / h.total) * 100) : 0;

    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const t = document.createElement('h4'); t.textContent = h.subject + (h.code ? ` (${h.code})` : '');
    const p = document.createElement('p'); p.textContent = `অধ্যায় সম্পন্ন: ${h.done} / ${h.total} (${pct}%)`;
    const prog = document.createElement('div'); prog.className = 'progress-wrap';
    prog.innerHTML = `<div class="progress-fill" style="width:${pct}%"></div>`;
    info.append(t, p, prog);

    const acts = document.createElement('div'); acts.className = 'item-actions';
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'btn btn-outline btn-sm';
    toggleBtn.textContent = isOpen ? '▲ লুকান' : `▼ অধ্যায় (${h.total})`;
    toggleBtn.onclick = () => { if (openHonorKeys.has(key)) openHonorKeys.delete(key); else openHonorKeys.add(key); renderHonors(); };

    const fin = document.createElement('button');
    fin.className = 'btn btn-success btn-sm'; fin.textContent = '✓ শেষ';
    fin.onclick = () => markHonorCompleted(i);

    const del = document.createElement('button');
    del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.honors.splice(i, 1); openHonorKeys.delete(key); saveState(); renderHonors(); renderDashboard(); showToast('মুছে ফেলা হয়েছে'); };

    acts.append(toggleBtn, fin, del);
    box.append(info, acts);

    if (isOpen) {
      const panel = document.createElement('div'); panel.className = 'chapter-panel';
      const chList = document.createElement('div'); chList.className = 'chapter-list';
      h.chapters.forEach((ch, chIdx) => {
        const row = document.createElement('div'); row.className = 'chapter-row';
        const left = document.createElement('label'); left.className = 'chapter-left';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!ch.done;
        cb.onchange = () => { ch.done = cb.checked; normalizeHonor(h); saveState(); renderHonors(); };
        const span = document.createElement('span'); span.textContent = ch.name;
        if (ch.done) span.className = 'done-text';
        left.append(cb, span);
        const chDel = document.createElement('button'); chDel.className = 'chapter-del-btn'; chDel.textContent = '✕';
        chDel.onclick = () => { h.chapters.splice(chIdx, 1); normalizeHonor(h); saveState(); renderHonors(); };
        row.append(left, chDel);
        chList.appendChild(row);
      });

      const addRow = document.createElement('div'); addRow.className = 'chapter-add-row';
      const chInput = document.createElement('input'); chInput.type = 'text'; chInput.placeholder = 'নতুন অধ্যায়ের নাম...';
      const chAddBtn = document.createElement('button'); chAddBtn.className = 'btn btn-sm'; chAddBtn.textContent = '+ যোগ';
      chAddBtn.onclick = () => {
        const name = chInput.value.trim();
        if (!name) return showToast('অধ্যায়ের নাম লিখুন।', true);
        h.chapters.push({ name, done: false }); normalizeHonor(h); saveState(); renderHonors(); showToast('অধ্যায় যোগ হয়েছে ✓');
      };
      addRow.append(chInput, chAddBtn);
      panel.append(chList, addRow);
      box.appendChild(panel);
    }
    list.appendChild(box);
  });
}

function addHonor() {
  const subject = document.getElementById('honSubject').value.trim();
  const code = document.getElementById('honCode').value.trim();
  const rawChapters = document.getElementById('honChapters').value;
  const totalInput = parseInt(document.getElementById('honTotal').value || '0', 10);
  if (!subject) return showToast('সাবজেক্টের নাম লিখুন।', true);

  let chapters = rawChapters.split('\n').map(l => l.trim()).filter(Boolean).map(name => ({ name, done: false }));
  if (!chapters.length) {
    if (!totalInput || totalInput < 1) return showToast('অধ্যায়ের নাম বা সংখ্যা দিন।', true);
    for (let k = 1; k <= totalInput; k++) chapters.push({ name: `অধ্যায় ${k}`, done: false });
  }
  openHonorKeys.add(`${appState.honors.length}_${subject}`);
  appState.honors.push({ subject, code, total: chapters.length, done: 0, chapters });
  ['honSubject', 'honCode', 'honTotal', 'honChapters'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderHonors(); renderDashboard(); showToast('সাবজেক্ট সেভ হয়েছে ✓');
}

function markHonorCompleted(index) {
  const h = appState.honors[index];
  const result = prompt(`"${h.subject}" শেষ! রেজাল্ট / গ্রেড লিখুন (ঐচ্ছিক):`) || '';
  appState.completedHonors.push({ year: 'Other', subject: h.subject, code: h.code || '', result: result.trim() });
  appState.honors.splice(index, 1);
  saveState(); renderHonors(); renderCompletedHonors(); renderDashboard(); showToast('শেষ হওয়া সাবজেক্টে যুক্ত হয়েছে ✅');
}

function renderCompletedHonors() {
  document.getElementById('honCompCount').textContent = appState.completedHonors.length;
  const filter = document.getElementById('compYearFilter').value;
  const list = document.getElementById('completedHonorsList');
  list.innerHTML = '';
  const filtered = appState.completedHonors.map((c, idx) => ({ ...c, idx })).filter(c => filter === 'all' || c.year === filter);
  if (!filtered.length) return list.innerHTML = '<p style="color:var(--muted);">কোনো শেষ হওয়া সাবজেক্ট নেই।</p>';

  filtered.slice().reverse().forEach(c => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const top = document.createElement('div'); top.style.cssText = 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;';
    const yb = document.createElement('span'); yb.className = 'badge'; yb.textContent = c.year;
    const db = document.createElement('span'); db.className = 'badge badge-success'; db.textContent = '✓ সম্পন্ন';
    top.append(yb, db);
    const h4 = document.createElement('h4'); h4.textContent = c.subject + (c.code ? ` (${c.code})` : '');
    const p = document.createElement('p'); p.textContent = c.result ? `রেজাল্ট: ${c.result}` : 'সাবজেক্ট সম্পন্ন হয়েছে';
    info.append(top, h4, p);

    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.completedHonors.splice(c.idx, 1); saveState(); renderCompletedHonors(); renderDashboard(); showToast('মুছে ফেলা হয়েছে'); };
    box.append(info, del);
    list.appendChild(box);
  });
}

function addCompletedHonor() {
  const year = document.getElementById('compYear').value;
  const subject = document.getElementById('compSubject').value.trim();
  const code = document.getElementById('compCode').value.trim();
  const result = document.getElementById('compResult').value.trim();
  if (!subject) return showToast('সাবজেক্টের নাম লিখুন।', true);
  appState.completedHonors.push({ year, subject, code, result });
  ['compSubject', 'compCode', 'compResult'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderCompletedHonors(); renderDashboard(); showToast('সেভ হয়েছে ✅');
}

// --- 2. ONLINE COURSES ---
function renderCourses() {
  const list = document.getElementById('coursesList');
  list.innerHTML = '';
  if (!appState.courses.length) return list.innerHTML = '<p style="color:var(--muted);">উপরে "+ নতুন কোর্স" বাটনে ক্লিক করে কোর্স যোগ করুন।</p>';
  appState.courses.forEach((c, i) => {
    const pct = Math.min(100, Math.round((c.done / c.total) * 100));
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const t = document.createElement('h4'); t.textContent = c.name + (c.platform ? ` — ${c.platform}` : '');
    const p = document.createElement('p'); p.textContent = `ক্লাস সম্পন্ন: ${c.done} / ${c.total} (${pct}%)`;
    const prog = document.createElement('div'); prog.className = 'progress-wrap';
    prog.innerHTML = `<div class="progress-fill" style="width:${pct}%"></div>`;
    info.append(t, p, prog);

    const acts = document.createElement('div'); acts.className = 'item-actions';
    if (c.link) {
      const a = document.createElement('a'); a.href = c.link; a.target = '_blank'; a.className = 'btn btn-outline btn-sm';
      a.style.textDecoration = 'none'; a.textContent = 'লিংক ↗'; acts.appendChild(a);
    }
    const pl = document.createElement('button'); pl.className = 'btn btn-success btn-sm'; pl.textContent = '+১';
    pl.onclick = () => { if (c.done < c.total) { c.done++; saveState(); renderCourses(); } };
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.courses.splice(i, 1); saveState(); renderCourses(); renderDashboard(); showToast('মুছে ফেলা হয়েছে'); };
    acts.append(pl, del);
    box.append(info, acts);
    list.appendChild(box);
  });
}

function addCourse() {
  const name = document.getElementById('courseName').value.trim();
  const platform = document.getElementById('coursePlatform').value.trim();
  const total = parseInt(document.getElementById('courseTotal').value, 10);
  const done = Math.min(total || 0, Math.max(0, parseInt(document.getElementById('courseDone').value || '0', 10)));
  const link = document.getElementById('courseLink').value.trim();
  if (!name || !total || total < 1) return showToast('কোর্সের নাম ও মোট ক্লাস লিখুন।', true);
  appState.courses.push({ name, platform, total, done, link });
  ['courseName', 'coursePlatform', 'courseTotal', 'courseDone', 'courseLink'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('courseFormCard').style.display = 'none';
  saveState(); renderCourses(); renderDashboard(); showToast('কোর্স সেভ হয়েছে ✓');
}

// --- 3. AI TOOLS & WEBSITES ---
let activeLinkFilter = 'all';
function setLinkFilter(cat, btn) {
  activeLinkFilter = cat;
  document.querySelectorAll('#linkFilterPills .pill-filter').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderLinks();
}

function renderLinks() {
  const grid = document.getElementById('linksGrid');
  grid.innerHTML = '';
  const items = appState.links.map((l, idx) => ({ ...l, idx })).filter(l => activeLinkFilter === 'all' || l.cat === activeLinkFilter);
  if (!items.length) return grid.innerHTML = '<p style="color:var(--muted);">এই ক্যাটাগরিতে কোনো লিংক নেই।</p>';

  items.forEach(l => {
    const card = document.createElement('div'); card.className = 'link-card';
    const top = document.createElement('div'); top.className = 'link-card-top';
    const left = document.createElement('div');
    const b = document.createElement('span'); b.className = 'badge'; b.textContent = l.cat;
    const title = document.createElement('div'); title.className = 'link-card-title'; title.style.marginTop = '5px'; title.textContent = l.name;
    const url = document.createElement('div'); url.className = 'link-card-url'; url.textContent = l.url.replace(/^https?:\/\//, '');
    left.append(b, title, url);

    const del = document.createElement('button'); del.className = 'chapter-del-btn'; del.textContent = '✕';
    del.onclick = () => { appState.links.splice(l.idx, 1); saveState(); renderLinks(); showToast('লিংক মুছে ফেলা হয়েছে'); };
    top.append(left, del);

    const acts = document.createElement('div'); acts.className = 'link-card-actions';
    const open = document.createElement('a');
    open.href = l.url; open.target = '_blank'; open.rel = 'noopener noreferrer';
    open.className = 'btn btn-primary-grad btn-sm';
    open.style.cssText = 'text-decoration:none;width:100%;text-align:center;';
    open.textContent = 'ওপেন করুন ↗';
    acts.appendChild(open);

    card.append(top, acts);
    grid.appendChild(card);
  });
}

function addCustomLink() {
  const name = document.getElementById('linkName').value.trim();
  const cat = document.getElementById('linkCat').value;
  let url = document.getElementById('linkUrl').value.trim();
  if (!name || !url) return showToast('নাম এবং লিংক লিখুন।', true);
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  appState.links.unshift({ name, cat, url });
  document.getElementById('linkName').value = '';
  document.getElementById('linkUrl').value = '';
  document.getElementById('linkFormCard').style.display = 'none';
  saveState(); renderLinks(); showToast('লিংক সেভ হয়েছে ✓');
}

// --- 4. PRIVATE VAULT (DIARY + MONEY + SECRET NOTES) ---
let privateUnlocked = false;
let activePrivTab = 'diary';

function switchPrivSubTab(mode) {
  activePrivTab = mode;
  document.getElementById('privSubDiary').style.display = mode === 'diary' ? 'block' : 'none';
  document.getElementById('privSubMoney').style.display = mode === 'money' ? 'block' : 'none';
  document.getElementById('privSubNotes').style.display = mode === 'notes' ? 'block' : 'none';
  document.getElementById('privTabDiary').classList.toggle('active', mode === 'diary');
  document.getElementById('privTabMoney').classList.toggle('active', mode === 'money');
  document.getElementById('privTabNotes').classList.toggle('active', mode === 'notes');
}

function renderPrivateLockState() {
  const lockView = document.getElementById('privateLockedView');
  const unlockView = document.getElementById('privateUnlockedView');
  const lockBtn = document.getElementById('lockNowBtn');
  const chgBtn = document.getElementById('changePinBtn');
  const pinTitle = document.getElementById('pinTitle');
  const pinSub = document.getElementById('pinSubtitle');
  const pinBtn = document.getElementById('pinSubmitBtn');

  if (!appState.pin) {
    privateUnlocked = false;
    lockView.style.display = 'block'; unlockView.style.display = 'none';
    lockBtn.style.display = 'none'; chgBtn.style.display = 'none';
    pinTitle.textContent = 'নতুন গোপন PIN সেট করুন';
    pinSub.textContent = 'ডায়েরি, টাকার হিসাব ও গোপন তথ্য সুরক্ষিত রাখতে ৪-৮ ডিজিটের PIN দিন।';
    pinBtn.textContent = 'PIN সেট ও আনলক করুন';
  } else if (!privateUnlocked) {
    lockView.style.display = 'block'; unlockView.style.display = 'none';
    lockBtn.style.display = 'none'; chgBtn.style.display = 'none';
    pinTitle.textContent = 'প্রাইভেট ভল্ট লক করা আছে';
    pinSub.textContent = 'ডায়েরি, টাকার হিসাব ও তথ্য দেখতে PIN দিন।';
    pinBtn.textContent = 'আনলক করুন';
  } else {
    lockView.style.display = 'none'; unlockView.style.display = 'block';
    lockBtn.style.display = 'inline-block'; chgBtn.style.display = 'inline-block';
    renderDiary();
    renderMoney();
    renderPrivateItems();
  }
}

function handlePinSubmit() {
  const val = document.getElementById('pinInput').value.trim();
  if (val.length < 4) return showToast('কমপক্ষে ৪ সংখ্যার PIN দিন।', true);
  if (!appState.pin) {
    appState.pin = val; privateUnlocked = true; saveState(); showToast('PIN সেট হয়েছে ✓');
  } else if (val === appState.pin) {
    privateUnlocked = true; showToast('আনলক হয়েছে 🔓');
  } else {
    return showToast('ভুল PIN দিয়েছেন!', true);
  }
  document.getElementById('pinInput').value = '';
  renderPrivateLockState();
}

function lockPrivate() { privateUnlocked = false; renderPrivateLockState(); showToast('ভল্ট লক করা হয়েছে 🔒'); }

function changePin() {
  const np = prompt('নতুন PIN লিখুন (কমপক্ষে ৪ সংখ্যা):');
  if (np && np.trim().length >= 4) { appState.pin = np.trim(); saveState(); showToast('PIN পরিবর্তন হয়েছে ✓'); }
}

// Diary
function renderDiary() {
  const list = document.getElementById('diaryList');
  list.innerHTML = '';
  if (!appState.diary.length) return list.innerHTML = '<p style="color:var(--muted);">এখনো কোনো ডায়েরি লেখা হয়নি।</p>';
  appState.diary.slice().reverse().forEach((d, revIdx) => {
    const idx = appState.diary.length - 1 - revIdx;
    const card = document.createElement('div'); card.className = 'diary-card';
    const top = document.createElement('div'); top.className = 'diary-top';
    const badges = document.createElement('div'); badges.style.cssText = 'display:flex;gap:0.4rem;flex-wrap:wrap;';
    const db = document.createElement('span'); db.className = 'badge'; db.textContent = `📅 ${d.date}`;
    const mb = document.createElement('span'); mb.className = 'badge badge-success'; mb.textContent = d.mood;
    badges.append(db, mb);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.diary.splice(idx, 1); saveState(); renderDiary(); showToast('ডায়েরি মুছে ফেলা হয়েছে'); };
    top.append(badges, del);
    card.appendChild(top);
    if (d.title) { const h4 = document.createElement('h4'); h4.textContent = d.title; card.appendChild(h4); }
    const body = document.createElement('div'); body.className = 'diary-body'; body.textContent = d.text;
    card.appendChild(body);
    list.appendChild(card);
  });
}

function addDiaryEntry() {
  const date = document.getElementById('diaryDate').value || getTodayStr();
  const mood = document.getElementById('diaryMood').value;
  const title = document.getElementById('diaryTitle').value.trim();
  const text = document.getElementById('diaryText').value.trim();
  if (!text) return showToast('ডায়েরিতে কিছু লিখুন।', true);
  appState.diary.push({ date, mood, title, text });
  document.getElementById('diaryTitle').value = '';
  document.getElementById('diaryText').value = '';
  saveState(); renderDiary(); showToast('ডায়েরি সেভ হয়েছে 📔');
}

// Money (Inside Private Only)
function getMoneySummary() {
  let inc = 0, exp = 0;
  appState.money.forEach(t => { if (t.type === 'income') inc += t.amount; else exp += t.amount; });
  return { inc, exp, bal: inc - exp };
}

function renderMoney() {
  const { inc, exp, bal } = getMoneySummary();
  document.getElementById('moneyIncome').textContent = `৳ ${inc.toLocaleString()}`;
  document.getElementById('moneyExpense').textContent = `৳ ${exp.toLocaleString()}`;
  document.getElementById('moneyBalance').textContent = `৳ ${bal.toLocaleString()}`;

  const filter = document.getElementById('moneyFilter').value;
  const list = document.getElementById('moneyList');
  list.innerHTML = '';
  const filtered = appState.money.map((t, idx) => ({ ...t, idx })).filter(t => filter === 'all' || t.type === filter);
  if (!filtered.length) return list.innerHTML = '<p style="color:var(--muted);">কোনো হিসাব পাওয়া যায়নি।</p>';

  filtered.slice().reverse().forEach(t => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = t.desc;
    const p = document.createElement('p'); p.textContent = `${t.date} • ${t.type === 'income' ? 'আয়' : 'ব্যয়'}`;
    info.append(h4, p);
    const acts = document.createElement('div'); acts.className = 'item-actions';
    const amt = document.createElement('span');
    amt.className = t.type === 'income' ? 'income-text' : 'expense-text';
    amt.textContent = `${t.type === 'income' ? '+' : '-'} ৳${t.amount.toLocaleString()}`;
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = '✕';
    del.onclick = () => { appState.money.splice(t.idx, 1); saveState(); renderMoney(); showToast('হিসাব মুছে ফেলা হয়েছে'); };
    acts.append(amt, del);
    box.append(info, acts);
    list.appendChild(box);
  });
}

function addMoney() {
  const type = document.getElementById('moneyType').value;
  const amount = parseFloat(document.getElementById('moneyAmount').value);
  const desc = document.getElementById('moneyDesc').value.trim();
  const date = document.getElementById('moneyDate').value || getTodayStr();
  if (!amount || amount <= 0 || !desc) return showToast('সঠিক টাকার পরিমাণ ও বিবরণ দিন।', true);
  appState.money.push({ type, amount, desc, date });
  document.getElementById('moneyAmount').value = '';
  document.getElementById('moneyDesc').value = '';
  saveState(); renderMoney(); showToast('হিসাব সেভ হয়েছে ✓');
}

// Secret Notes
function renderPrivateItems() {
  const list = document.getElementById('privateList');
  list.innerHTML = '';
  if (!appState.privateItems.length) return list.innerHTML = '<p style="color:var(--muted);">কোনো গোপন তথ্য যোগ করা হয়নি।</p>';
  appState.privateItems.forEach((p, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = p.title;
    const sec = document.createElement('p'); sec.textContent = '••••••••••••';
    let visible = false;
    info.append(h4, sec);
    if (p.note) { const ex = document.createElement('p'); ex.textContent = p.note; info.appendChild(ex); }

    const acts = document.createElement('div'); acts.className = 'item-actions';
    const eye = document.createElement('button'); eye.className = 'btn btn-outline btn-sm'; eye.textContent = '👁️ দেখুন';
    eye.onclick = () => { visible = !visible; sec.textContent = visible ? p.secret : '••••••••••••'; eye.textContent = visible ? '🙈 লুকান' : '👁️ দেখুন'; };
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.privateItems.splice(i, 1); saveState(); renderPrivateItems(); showToast('মুছে ফেলা হয়েছে'); };
    acts.append(eye, del);
    box.append(info, acts);
    list.appendChild(box);
  });
}

function addPrivateItem() {
  const title = document.getElementById('privTitle').value.trim();
  const secret = document.getElementById('privSecret').value.trim();
  const note = document.getElementById('privNote').value.trim();
  if (!title || !secret) return showToast('শিরোনাম ও গোপন তথ্য দিন।', true);
  appState.privateItems.push({ title, secret, note });
  ['privTitle', 'privSecret', 'privNote'].forEach(id => document.getElementById(id).value = '');
  saveState(); renderPrivateItems(); showToast('গোপন তথ্য সেভ হয়েছে ✓');
}

// --- 5. ROUTINE ---
function renderRoutine() {
  const list = document.getElementById('routineList');
  list.innerHTML = '';
  if (!appState.routines.length) return list.innerHTML = '<p style="color:var(--muted);">আপনার ডেইলি রুটিন যোগ করুন।</p>';
  appState.routines.forEach((r, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.7rem;flex:1;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:20px;height:20px;cursor:pointer;'; cb.checked = !!r.done;
    cb.onchange = () => { r.done = cb.checked; saveState(); renderRoutine(); renderDashboard(); };
    const info = document.createElement('div');
    const h4 = document.createElement('h4'); h4.textContent = r.task; if (r.done) h4.className = 'done-text';
    const p = document.createElement('p'); p.style.cssText = 'font-size:0.82rem;color:var(--muted);'; p.textContent = `🕒 ${r.time}`;
    info.append(h4, p);
    left.append(cb, info);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.routines.splice(i, 1); saveState(); renderRoutine(); renderDashboard(); showToast('মুছে ফেলা হয়েছে'); };
    box.append(left, del);
    list.appendChild(box);
  });
}

function addRoutine() {
  const time = document.getElementById('routTime').value.trim();
  const task = document.getElementById('routTask').value.trim();
  if (!time || !task) return showToast('সময় ও কাজের বিবরণ দিন।', true);
  appState.routines.push({ time, task, done: false });
  document.getElementById('routTime').value = '';
  document.getElementById('routTask').value = '';
  saveState(); renderRoutine(); renderDashboard(); showToast('রুটিন যোগ হয়েছে ✓');
}

function resetRoutineChecks() {
  appState.routines.forEach(r => r.done = false);
  saveState(); renderRoutine(); renderDashboard(); showToast('রিসেট হয়েছে ✓');
}

// --- 6. GOALS ---
const goalFreeNoteEl = document.getElementById('goalFreeNote');
goalFreeNoteEl.addEventListener('input', () => {
  appState.goalNote = goalFreeNoteEl.value;
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => {
    saveState();
    const badge = document.getElementById('goalSaveBadge');
    badge.style.display = 'inline-block';
    setTimeout(() => badge.style.display = 'none', 1200);
  }, 600);
});

function renderGoals() {
  if (document.activeElement !== goalFreeNoteEl) goalFreeNoteEl.value = appState.goalNote || '';
  const list = document.getElementById('goalsList');
  list.innerHTML = '';
  if (!appState.goals.length) return list.innerHTML = '<p style="color:var(--muted);">এখনো কোনো গোল সেট করা হয়নি।</p>';
  appState.goals.forEach((g, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.7rem;flex:1;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:20px;height:20px;cursor:pointer;'; cb.checked = !!g.done;
    cb.onchange = () => { g.done = cb.checked; saveState(); renderGoals(); };
    const info = document.createElement('div');
    const h4 = document.createElement('h4'); h4.textContent = g.title; if (g.done) h4.className = 'done-text';
    const p = document.createElement('p'); p.style.cssText = 'font-size:0.82rem;color:var(--muted);';
    p.textContent = `${g.cat}${g.date ? ' • টার্গেট: ' + g.date : ''}`;
    info.append(h4, p);
    left.append(cb, info);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.goals.splice(i, 1); saveState(); renderGoals(); showToast('মুছে ফেলা হয়েছে'); };
    box.append(left, del);
    list.appendChild(box);
  });
}

function addGoal() {
  const title = document.getElementById('goalTitle').value.trim();
  const cat = document.getElementById('goalCat').value;
  const date = document.getElementById('goalDate').value;
  if (!title) return showToast('আপনার লক্ষ্য লিখুন।', true);
  appState.goals.push({ title, cat, date, done: false });
  document.getElementById('goalTitle').value = '';
  document.getElementById('goalDate').value = '';
  saveState(); renderGoals(); showToast('গোল সেভ হয়েছে ✓');
}

// --- 7. CALENDAR ---
let calYear = new Date().getFullYear(), calMonth = new Date().getMonth(), selectedDate = getTodayStr();
function renderCalendar() {
  const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  document.getElementById('calMonthYear').textContent = `${months[calMonth]} ${calYear}`;
  const grid = document.getElementById('calGrid'); grid.innerHTML = '';
  ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'].forEach(d => {
    const el = document.createElement('div'); el.className = 'cal-day-name'; el.textContent = d; grid.appendChild(el);
  });
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr = getTodayStr();

  for (let i = 0; i < firstDay; i++) { const empty = document.createElement('div'); empty.className = 'cal-cell empty'; grid.appendChild(empty); }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cell = document.createElement('div'); cell.className = 'cal-cell';
    if (dateStr === todayStr) cell.classList.add('today');
    if (dateStr === selectedDate) cell.classList.add('selected');
    cell.textContent = d;
    if (appState.calendar[dateStr] && appState.calendar[dateStr].length > 0) {
      const dot = document.createElement('div'); dot.className = 'cal-dot'; cell.appendChild(dot);
    }
    cell.onclick = () => { selectedDate = dateStr; renderCalendar(); };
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
  document.getElementById('selectedDateHeading').textContent = `📅 ${selectedDate} তারিখের ইভেন্টসমূহ`;
  const list = document.getElementById('calEventsList'); list.innerHTML = '';
  const evs = appState.calendar[selectedDate] || [];
  if (!evs.length) return list.innerHTML = '<p style="color:var(--muted);">এই তারিখে কোনো ইভেন্ট নেই।</p>';
  evs.forEach((ev, i) => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = ev.title;
    const p = document.createElement('p'); p.textContent = ev.type;
    info.append(h4, p);
    const del = document.createElement('button'); del.className = 'btn btn-danger btn-sm'; del.textContent = 'মুছুন';
    del.onclick = () => { appState.calendar[selectedDate].splice(i, 1); if (!appState.calendar[selectedDate].length) delete appState.calendar[selectedDate]; saveState(); renderCalendar(); showToast('মুছে ফেলা হয়েছে'); };
    box.append(info, del);
    list.appendChild(box);
  });
}

function addCalEvent() {
  const title = document.getElementById('calEventTitle').value.trim();
  const type = document.getElementById('calEventType').value;
  if (!title) return showToast('ইভেন্টের নাম লিখুন।', true);
  if (!appState.calendar[selectedDate]) appState.calendar[selectedDate] = [];
  appState.calendar[selectedDate].push({ title, type });
  document.getElementById('calEventTitle').value = '';
  saveState(); renderCalendar(); showToast('ইভেন্ট সেভ হয়েছে ✓');
}

// --- DASHBOARD ---
function renderDashboard() {
  document.getElementById('dashHonors').textContent = `${appState.honors.length} টি (শেষ: ${appState.completedHonors.length})`;
  document.getElementById('dashCourses').textContent = `${appState.courses.length} টি`;
  const doneR = appState.routines.filter(r => r.done).length;
  document.getElementById('dashRoutine').textContent = `${appState.routines.length ? Math.round((doneR / appState.routines.length) * 100) : 0}%`;

  const evC = document.getElementById('dashEvents'); evC.innerHTML = '';
  const todayStr = getTodayStr();
  const upcoming = Object.keys(appState.calendar).filter(d => d >= todayStr).sort().slice(0, 4);
  if (!upcoming.length) evC.innerHTML = '<p style="color:var(--muted);">সামনে কোনো ইভেন্ট সেভ করা নেই।</p>';
  else upcoming.forEach(d => appState.calendar[d].forEach(ev => {
    const box = document.createElement('div'); box.className = 'item-box';
    const info = document.createElement('div'); info.className = 'item-info';
    const h4 = document.createElement('h4'); h4.textContent = ev.title;
    const p = document.createElement('p'); p.textContent = `${d} • ${ev.type}`;
    info.append(h4, p); box.appendChild(info); evC.appendChild(box);
  }));

  const rC = document.getElementById('dashRoutineList'); rC.innerHTML = '';
  if (!appState.routines.length) rC.innerHTML = '<p style="color:var(--muted);">ডেইলি রুটিন ট্যাব থেকে রুটিন যোগ করুন।</p>';
  else appState.routines.forEach(r => {
    const box = document.createElement('div'); box.className = 'item-box';
    const left = document.createElement('div'); left.style.cssText = 'display:flex;align-items:center;gap:0.65rem;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:19px;height:19px;cursor:pointer;'; cb.checked = !!r.done;
    cb.onchange = () => { r.done = cb.checked; saveState(); renderDashboard(); renderRoutine(); };
    const sp = document.createElement('span'); sp.textContent = `${r.time} — ${r.task}`;
    if (r.done) sp.className = 'done-text';
    left.append(cb, sp); box.appendChild(left); rC.appendChild(box);
  });
}

function renderAll() {
  renderHonors();
  renderCompletedHonors();
  renderCourses();
  renderLinks();
  renderRoutine();
  renderGoals();
  renderCalendar();
  renderDashboard();
  if (activeTab === 'private') renderPrivateLockState();
}

// --- BACKUP & RESTORE ---
function exportBackup() {
  const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `my-hub-backup-${getTodayStr()}.json`;
  a.click();
  showToast('ব্যাকআপ ডাউনলোড হয়েছে!');
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      appState = { ...appState, ...parsed };
      saveState(); renderAll(); showToast('ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!');
    } catch { showToast('সঠিক ব্যাকআপ ফাইল দিন।', true); }
  };
  reader.readAsText(file);
}