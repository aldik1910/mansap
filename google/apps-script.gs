/** @OnlyCurrentDoc */
/**
 * Mansap: приём регистраций с сайта в Google Таблицу.
 * Куда вставить: Google Таблица → Расширения → Apps Script → заменить весь код на этот.
 * Инструкция: docs/registrations.md
 *
 * Пароли сюда не приходят: сайт их не отправляет.
 */
const SHEET_NAME = 'Регистрации';
const HEADERS = ['Дата регистрации', 'Роль', 'Имя или название бизнеса', 'Почта', 'Где учится', 'Согласие дано', 'Версия согласия', 'Страница'];
const ROLES = { student: 'Студент', company: 'Компания' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const d = JSON.parse(e.postData.contents);
    if (!d.email || !d.name || !ROLES[d.role]) return reply({ ok: false, error: 'bad data' });
    sheet_().appendRow([
      new Date(),
      ROLES[d.role],
      clean_(d.name),
      clean_(d.email),
      clean_(d.study),
      d.consent_at ? new Date(d.consent_at) : '',
      clean_(d.consent_version),
      clean_(d.page)
    ]);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Открыть адрес веб-приложения в браузере: должно показать {"ok":true,"service":"mansap"}.
function doGet() {
  return reply({ ok: true, service: 'mansap' });
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

// Обрезает длину и не даёт вписать в таблицу формулу (=, +, -, @ в начале строки).
function clean_(v) {
  const s = String(v == null ? '' : v).slice(0, 300);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
