/** @OnlyCurrentDoc */
/**
 * Mansap: отправка писем с вашего Gmail.
 * Куда вставить: Google Таблица → Расширения → Apps Script → заменить весь код на этот.
 *
 * Данные сайта живут в Supabase. Этот скрипт только отправляет письма:
 *   - организации, когда студент прислал решение;
 *   - студенту, когда организация оценила работу;
 *   - студенту, когда его выбрали победителем и когда компания отметила, что выдала награду;
 *   - организации, когда её задание одобрено или отклонено;
 *   - новому человеку, чтобы он подтвердил почту, и тому, кто забыл пароль (их просит сама база, supabase/auth-mail.sql);
 *   - вам, когда зарегистрировалась новая организация или задание ждёт проверки (если в Supabase указана почта администратора).
 *
 * Кому и что отправить, решает база Supabase (функция notify_payload): она проверяет, что действие
 * совершил этот пользователь, и отдаёт каждое письмо только один раз. Написать кому-то другому
 * через скрипт нельзя.
 *
 * Настройка: Настройки проекта (шестерёнка) → Свойства скрипта → добавить три свойства:
 *   SUPABASE_URL   — адрес проекта, например https://abcd1234.supabase.co
 *   SUPABASE_KEY   — Publishable key (публичный ключ, тот же, что на сайте)
 *   NOTIFY_SECRET  — секрет, тот же, что вы записали в Supabase (см. docs/supabase.md)
 */

function doGet() {
  return reply_({ ok: true, service: 'mansap-mail' });
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action === 'auth_mail') return authMail_(d);
    if (d.action !== 'notify') return reply_({ ok: false, error: 'unknown action' });
    if (['submitted', 'evaluated', 'new_org', 'winner', 'reward', 'review', 'pending'].indexOf(d.kind) < 0) return reply_({ ok: false, error: 'bad data' });
    if (!/^[0-9a-f-]{36}$/i.test(String(d.id || '')) || !d.jwt) return reply_({ ok: false, error: 'bad data' });

    const p = PropertiesService.getScriptProperties();
    const url = String(p.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
    const key = String(p.getProperty('SUPABASE_KEY') || '').trim();
    const secret = String(p.getProperty('NOTIFY_SECRET') || '').trim();
    if (!url || !key || !secret) return reply_({ ok: false, error: 'not configured' });

    const r = UrlFetchApp.fetch(url + '/rest/v1/rpc/notify_payload', {
      method: 'post',
      contentType: 'application/json',
      headers: { apikey: key, Authorization: 'Bearer ' + String(d.jwt) },
      payload: JSON.stringify({ p_secret: secret, p_kind: d.kind, p_id: d.id }),
      muteHttpExceptions: true
    });
    if (r.getResponseCode() !== 200) return reply_({ ok: false, error: 'not allowed' });
    const m = JSON.parse(r.getContentText() || 'null');
    if (!m || !m.to) return reply_({ ok: true, sent: false });
    MailApp.sendEmail(String(m.to), String(m.subject).slice(0, 250), String(m.body));
    return reply_({ ok: true, sent: true });
  } catch (err) {
    return reply_({ ok: false, error: 'error', detail: String(err && err.message || err).slice(0, 200) });
  }
}

// Письма входа. Их присылает база Supabase вместе с секретом, с сайта их вызвать нельзя.
const AUTH_MAIL = {
  signup: ['Подтвердите почту на Mansap', 'Подтвердите почту', 'Вы зарегистрировались на Mansap. Откройте ссылку, и аккаунт заработает.', 'Подтвердить почту', 'Если вы не регистрировались, просто не обращайте внимания на это письмо.'],
  recovery: ['Новый пароль на Mansap', 'Новый пароль', 'Вы попросили сменить пароль на Mansap. Откройте ссылку и придумайте новый.', 'Сменить пароль', 'Если вы не просили менять пароль, просто не обращайте внимания на это письмо.']
};

function authMail_(d) {
  const p = PropertiesService.getScriptProperties();
  const url = String(p.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const secret = String(p.getProperty('NOTIFY_SECRET') || '').trim();
  if (!url || !secret) return reply_({ ok: false, error: 'not configured' });
  if (String(d.secret || '') !== secret) return reply_({ ok: false, error: 'not allowed' });
  const t = Object.prototype.hasOwnProperty.call(AUTH_MAIL, d.kind) ? AUTH_MAIL[d.kind] : null;
  const to = String(d.to || ''), token = String(d.token || '');
  if (!t || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(to) || !/^[\w-]{20,200}$/.test(token)) return reply_({ ok: false, error: 'bad data' });
  const link = url + '/auth/v1/verify?token=' + encodeURIComponent(token) + '&type=' + d.kind + '&redirect_to=' + encodeURIComponent(String(d.redirect || ''));
  MailApp.sendEmail({
    to: to,
    name: 'Mansap',
    subject: t[0],
    body: 'Здравствуйте! ' + t[2] + '\n\n' + link + '\n\n' + t[4] + '\n\nMansap',
    htmlBody: '<div style="max-width:480px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#141823">'
      + '<h2 style="margin:0 0 12px">' + t[1] + '</h2><p>Здравствуйте! ' + t[2] + '</p>'
      + '<p style="margin:24px 0"><a href="' + link.replace(/&/g, '&amp;') + '" style="display:inline-block;padding:12px 24px;border-radius:99px;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold">' + t[3] + '</a></p>'
      + '<p style="color:#555555;font-size:14px">' + t[4] + '</p></div>'
  });
  return reply_({ ok: true, sent: true });
}

// Проверка настройки: выберите checkSetup в списке функций вверху и нажмите «Выполнить».
// Google при первом запуске попросит разрешения. Результат появится в «Журнале выполнения».
function checkSetup() {
  const p = PropertiesService.getScriptProperties();
  const url = String(p.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  Logger.log('SUPABASE_URL: ' + (url || 'НЕТ'));
  Logger.log('SUPABASE_KEY: ' + (p.getProperty('SUPABASE_KEY') ? 'есть' : 'НЕТ'));
  Logger.log('NOTIFY_SECRET: ' + (p.getProperty('NOTIFY_SECRET') ? 'есть' : 'НЕТ'));
  const r = UrlFetchApp.fetch(url + '/auth/v1/health', { headers: { apikey: String(p.getProperty('SUPABASE_KEY') || '').trim() }, muteHttpExceptions: true });
  Logger.log('Supabase отвечает: ' + r.getResponseCode());
  Logger.log('Почта: осталось писем на сегодня ' + MailApp.getRemainingDailyQuota());
}

function reply_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
