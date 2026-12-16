/** @OnlyCurrentDoc */
/**
 * Mansap: сервер сайта на Google Таблице.
 * Куда вставить: Google Таблица → Расширения → Apps Script → заменить весь код на этот.
 * Инструкция: docs/registrations.md
 *
 * Листы создаются сами при первом обращении:
 *   «Регистрации» — журнал регистраций для вас (без паролей);
 *   «Задания»     — задания организаций;
 *   «Решения»     — решения студентов и оценки;
 *   «Аккаунты»    — служебный лист (скрыт): вход на сайт. Пароль там только в виде хеша с солью.
 *                   Не редактируйте его руками.
 */
const SITE = 'https://aldik1910.github.io/mansap/';
const SHEETS = {
  reg:   { name: 'Регистрации', cols: ['Дата регистрации', 'Роль', 'Имя или название', 'Почта', 'Где учится', 'Согласие дано', 'Версия согласия', 'Страница'] },
  acc:   { name: 'Аккаунты', cols: ['id', 'Дата', 'Роль', 'Имя или название', 'Почта', 'Где учится', 'salt', 'hash', 'token'], hidden: true },
  tasks: { name: 'Задания', cols: ['id', 'Дата', 'Организация', 'org_id', 'Задание', 'tpl', 'Описание', 'Срок', 'Награда', 'Сумма', 'Закрыто'] },
  subs:  { name: 'Решения', cols: ['id', 'Дата', 'Задание', 'task_id', 'Студент', 'student_id', 'Тип', 'Решение', 'Чек-лист', 'Оценка', 'Отзыв', 'Победитель', 'Дата оценки'] }
};
const ROLES = { student: 'Студент', company: 'Организация' };
const TPLS = ['smm', 'logo', 'site', 'table', 'text', 'photo'];
const REWARDS = ['money', 'intern', 'review'];
const KINDS = { link: 'Ссылка', text: 'Текст' };

// Открыть адрес /exec в браузере: должно показать {"ok":true,"service":"mansap"}.
function doGet() {
  return reply_({ ok: true, service: 'mansap' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return reply_({ ok: false, error: 'bad request' }); }
  const fn = API[d.action || 'legacy'];
  if (!fn) return reply_({ ok: false, error: 'unknown action' });
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    return reply_(Object.assign({ ok: true }, fn(d)));
  } catch (err) {
    return reply_({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    lock.releaseLock();
  }
}

const API = {
  // Старая версия сайта присылала только строку регистрации.
  legacy(d) {
    if (!ROLES[d.role] || !d.email) fail_('bad data');
    logReg_(d);
    return {};
  },

  signup(d) {
    const role = d.role;
    const name = str_(d.name, 120);
    const email = email_(d.email);
    const study = role === 'student' ? str_(d.study, 200) : '';
    if (!ROLES[role] || !name) fail_('bad data');
    if (role === 'student' && !study) fail_('bad data');
    if (String(d.password || '').length < 8) fail_('password');
    if (!d.consent_at) fail_('consent');
    if (findAcc_('email', email)) fail_('exists');
    const salt = 's' + uuid_();
    const a = { id: 'u' + uuid_().slice(0, 12), role, name, email, study, salt, hash: hash_(salt, String(d.password)), token: 'k' + uuid_() + uuid_() };
    append_('acc', [a.id, new Date(), role, name, email, study, a.salt, a.hash, a.token]);
    logReg_({ role, name, email, study, consent_at: d.consent_at, consent_version: d.consent_version, page: d.page });
    return { user: pub_(a) };
  },

  signin(d) {
    const a = findAcc_('email', email_(d.email));
    if (!a || a.hash !== hash_(a.salt, String(d.password || ''))) fail_('invalid login');
    return { user: pub_(a) };
  },

  // Данные для сайта. Каждый получает только то, что ему положено видеть.
  data(d) {
    const u = d.token ? findAcc_('token', String(d.token)) : null;
    const all = rows_('subs').map(subObj_);
    const count = {};
    all.forEach(s => { count[s.task] = (count[s.task] || 0) + 1; });
    const tasks = rows_('tasks').map(taskObj_).map(t => Object.assign(t, { n: count[t.id] || 0 }));
    let subs = [];
    const students = {};
    if (u && u.role === 'company') {
      const mine = {};
      tasks.forEach(t => { if (t.coId === u.id) mine[t.id] = true; });
      // Решения на свои задания + оценённые работы всех студентов (их портфолио).
      subs = all.filter(s => mine[s.task] || s.ev);
      rows_('acc').map(accObj_).filter(a => a.role === 'student').forEach(a => { students[a.id] = { name: a.name, study: a.study }; });
    } else if (u) {
      subs = all.filter(s => s.stId === u.id);
      students[u.id] = { name: u.name, study: u.study };
    }
    const own = {};
    subs.forEach(s => { own[s.task] = true; });
    const visible = u && u.role === 'company' ? tasks : tasks.filter(t => !t.closed || own[t.id]);
    return { user: u ? pub_(u) : null, tasks: visible, subs, students };
  },

  createTask(d) {
    const u = auth_(d, 'company');
    if (TPLS.indexOf(d.tpl) < 0) fail_('bad data');
    const about = str_(d.about, 2000);
    const dl = String(d.dl || '');
    if (!about || !/^\d{4}-\d{2}-\d{2}$/.test(dl)) fail_('bad data');
    const rw = REWARDS.indexOf(d.rw) >= 0 ? d.rw : 'review';
    const amt = rw === 'money' ? Math.max(0, Math.min(10000000, Math.round(Number(d.amt) || 0))) : 0;
    const co = str_(d.co, 120) || u.name;
    const id = 't' + uuid_().slice(0, 12);
    append_('tasks', [id, new Date(), co, u.id, str_(d.title, 120), d.tpl, about, dl, rw, amt, '']);
    return { id };
  },

  submit(d) {
    const u = auth_(d, 'student');
    const t = rows_('tasks').map(taskObj_).filter(x => x.id === d.task)[0];
    if (!t || t.closed) fail_('task closed');
    if (rows_('subs').map(subObj_).some(s => s.task === t.id && s.stId === u.id)) fail_('already sent');
    const kind = KINDS[d.kind] ? d.kind : 'text';
    const content = str_(d.content, 5000);
    if (!content) fail_('bad data');
    if (kind === 'link' && !/^https?:\/\//i.test(content)) fail_('bad link');
    const id = 's' + uuid_().slice(0, 12);
    append_('subs', [id, new Date(), t.title, t.id, u.name, u.id, KINDS[kind], content, '', '', '', '', '']);
    const org = findAcc_('id', t.coId);
    const mailed = org ? mail_(org.email, 'Mansap: новое решение по заданию «' + t.title + '»',
      'Здравствуйте!\n\n' + u.name + ' отправил(а) решение по заданию «' + t.title + '».\n\n' +
      'Решение:\n' + content + '\n\nОценить решение: ' + SITE + '#cabinet\n\nMansap') : false;
    return { id, mailed };
  },

  evaluate(d) {
    const u = auth_(d, 'company');
    const hit = rows_('subs').filter(x => x.r[0] === d.sub)[0];
    if (!hit) fail_('not found');
    const s = subObj_(hit);
    const t = rows_('tasks').map(taskObj_).filter(x => x.id === s.task)[0];
    if (!t || t.coId !== u.id) fail_('not allowed');
    const c = (Array.isArray(d.c) ? d.c : []).slice(0, 10).map(v => (v ? 1 : 0));
    const txt = str_(d.txt, 2000);
    if (!c.length || !txt) fail_('bad data');
    const win = !!d.win;
    const score = Math.round(c.reduce((a, b) => a + b, 0) / c.length * 50) / 10;
    sheet_('subs').getRange(hit.row, 9, 1, 5).setValues([[JSON.stringify(c), score + ' / 5', safe_(txt), win ? 'Да' : '', new Date()]]);
    const st = findAcc_('id', s.stId);
    if (st) mail_(st.email, 'Mansap: «' + t.co + '» оценили вашу работу',
      'Здравствуйте, ' + st.name + '!\n\n' + t.co + ' оценили ваше решение по заданию «' + t.title + '»: ' + score + ' из 5.' +
      (win ? '\nВаше решение выбрали победителем!' : '') + '\n\nОтзыв:\n' + txt +
      '\n\nРабота уже в вашем портфолио: ' + SITE + '#portfolio\n\nMansap');
    return {};
  }
};

// ---------- данные ----------

function sheet_(k) {
  const s = SHEETS[k];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(s.name);
  if (!sh) {
    sh = ss.insertSheet(s.name);
    sh.appendRow(s.cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, s.cols.length).setFontWeight('bold');
    if (s.hidden) sh.hideSheet();
  }
  return sh;
}

function rows_(k) {
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const v = sheet_(k).getDataRange().getValues();
  return v.slice(1).map((r, i) => ({
    row: i + 2,
    r: r.map(x => (x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : x))
  })).filter(x => x.r[0] !== '');
}

function accObj_(x) {
  const r = x.r;
  return { id: r[0], role: r[2], name: String(r[3]), email: String(r[4]), study: String(r[5]), salt: String(r[6]), hash: String(r[7]), token: String(r[8]) };
}
function taskObj_(x) {
  const r = x.r;
  return { id: r[0], at: r[1], co: String(r[2]), coId: r[3], title: String(r[4]), tpl: r[5], about: String(r[6]), dl: String(r[7]), rw: r[8], amt: Number(r[9]) || 0, closed: !!r[10] };
}
function subObj_(x) {
  const r = x.r;
  let ev = null;
  if (r[8]) {
    try { ev = { c: JSON.parse(r[8]), txt: String(r[10]), win: r[11] === 'Да' }; } catch (e) { ev = null; }
  }
  return { id: r[0], at: r[1], task: r[3], st: String(r[4]), stId: r[5], kind: r[6] === KINDS.link ? 'link' : 'text', content: String(r[7]), ev };
}

function findAcc_(field, value) {
  if (!value) return null;
  return rows_('acc').map(accObj_).filter(a => a[field] === value)[0] || null;
}

function auth_(d, role) {
  const u = findAcc_('token', String(d.token || ''));
  if (!u) fail_('auth');
  if (role && u.role !== role) fail_('not allowed');
  return u;
}

function pub_(a) {
  return { id: a.id, role: a.role, name: a.name, email: a.email, study: a.study, token: a.token };
}

function logReg_(d) {
  append_('reg', [new Date(), ROLES[d.role], str_(d.name, 120), str_(d.email, 200), str_(d.study, 200),
    d.consent_at ? new Date(d.consent_at) : '', str_(d.consent_version, 40), str_(d.page, 300)]);
}

function append_(k, values) {
  sheet_(k).appendRow(values.map(safe_));
}

// ---------- мелочи ----------

function mail_(to, subject, body) {
  try {
    MailApp.sendEmail(to, subject, body);
    return true;
  } catch (e) {
    console.warn('Письмо не отправлено: ' + e);
    return false;
  }
}

function hash_(salt, password) {
  let h = salt + password;
  for (let i = 0; i < 200; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8)
      .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
  }
  return 'h' + h;
}

function uuid_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function email_(v) {
  const e = String(v || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) fail_('email');
  return e;
}

function str_(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

// Не даёт вписать в таблицу формулу (=, +, -, @ в начале строки).
function safe_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function fail_(msg) {
  throw new Error(msg);
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
