/** @OnlyCurrentDoc */
/**
 * Mansap: отправка писем с вашего Gmail.
 * Куда вставить: Google Таблица → Расширения → Apps Script → заменить весь код на этот.
 *
 * Данные сайта живут в Supabase. Этот скрипт только отправляет письма:
 *   - организации, когда студент прислал решение;
 *   - студенту, когда организация оценила работу;
 *   - вам, когда зарегистрировалась новая организация (если в Supabase указана почта администратора).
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
    if (d.action !== 'notify') return reply_({ ok: false, error: 'unknown action' });
    if (['submitted', 'evaluated', 'new_org'].indexOf(d.kind) < 0) return reply_({ ok: false, error: 'bad data' });
    if (!/^[0-9a-f-]{36}$/i.test(String(d.id || '')) || !d.jwt) return reply_({ ok: false, error: 'bad data' });

    const p = PropertiesService.getScriptProperties();
    const url = String(p.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
    const key = p.getProperty('SUPABASE_KEY');
    const secret = p.getProperty('NOTIFY_SECRET');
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
    return reply_({ ok: false, error: 'error' });
  }
}

function reply_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
