// Telegram-бот Mansap (@mansap_kz_bot). Функция Supabase Edge Functions, проверка JWT выключена:
// Telegram и расписание базы вызывают её без входа. Запросы проверяются так:
//  • от Telegram: заголовок X-Telegram-Bot-Api-Secret-Token, он выводится из ключа бота;
//  • от базы (pg_cron): заголовок x-mansap-cron, база сверяет его с private.settings.tg_cron.
// Язык чата выбирается кнопкой при первом /start (private.tg_chats), см. 2026-12-28-help-bot.sql.
// Секрет функции: TG_TOKEN (ключ бота от @BotFather). Логика данных в supabase/migrations/2026-12-28-telegram-bot.sql.
import { createClient } from 'npm:@supabase/supabase-js@2';

const TOKEN = Deno.env.get('TG_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? ''; } catch { return ''; }
})();
const SITE = 'https://mansap-jade.vercel.app/';
// Адреса Telegram и Groq можно подменить только для локальной проверки.
const TG_API = Deno.env.get('TG_API') ?? 'https://api.telegram.org';
const db = createClient(SB_URL, KEY, { auth: { persistSession: false } });

const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const hookSecret = () => hex('mansap-hook:' + TOKEN).then((h) => h.slice(0, 48));

const tg = async (method: string, body: unknown) => {
  const r = await fetch(`${TG_API}/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
};
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const day = (d: string) => (d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '');
const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(fn + ': ' + error.message);
  return data;
};

type Who = { role: 'student' | 'company'; name: string; kk: boolean } | null;

const T = {
  ru: {
    my: 'Мои задания', match: 'Подходящие задания', todo: 'Что сделать', help: 'Помощь', site: 'Открыть сайт',
    hello: (n: string) => `Здравствуйте, ${esc(n)}! Бот подключён к вашему аккаунту Mansap.`,
    helloStu: 'Я напишу, когда компания оценит ваше решение, когда вы победите, когда соберётся команда и когда выйдет задание по вашим интересам.',
    helloCo: 'Я напишу, когда придёт новое решение и когда закончится срок задания, чтобы вы не забыли выбрать победителя.',
    notLinked: 'Этот чат пока не связан с аккаунтом Mansap.\n\nЧтобы подключить: войдите на сайте, откройте «Кабинет» и нажмите «Подключить Telegram».',
    badCode: 'Код устарел или уже использован. Нажмите «Подключить Telegram» на сайте ещё раз.',
    stopped: 'Бот отключён от аккаунта, уведомлений больше не будет. Подключить снова можно в кабинете на сайте.',
    helpStu: 'Кнопки внизу:\n• <b>Мои задания</b>: что вы сдали, оценки и роли в командах.\n• <b>Подходящие задания</b>: открытые задания по вашим интересам.\n\nСдавать решения нужно на сайте. Отключить бота: /stop',
    helpCo: 'Кнопки внизу:\n• <b>Мои задания</b>: решения и сроки по каждому заданию.\n• <b>Что сделать</b>: что ждёт оценки и где пора выбрать победителя.\n\nОценивать решения нужно на сайте. Отключить бота: /stop',
    noSubs: 'Вы ещё не сдавали решения. Посмотрите «Подходящие задания».',
    subsH: '<b>Ваши решения</b>', rolesH: '<b>Роли в командах</b>',
    won: 'победа', score: (s: number) => `оценка ${s} из 5`, wait: 'ждёт оценки',
    gathering: 'команда собирается', sent: 'решение сдано', until: (d: string) => `срок до ${d}`,
    noTasks: 'У вас пока нет заданий. Разместить задание можно на сайте.',
    tasksH: '<b>Ваши задания</b>',
    taskLine: (n: number, t: number) => `решений: ${n}` + (t ? `, не оценено: ${t}` : ''),
    winner: 'победитель выбран', none: 'закрыто без победителя', late: 'срок прошёл, выберите победителя',
    todoNone: 'Сейчас ничего не ждёт вашего действия.',
    todoReview: (t: string, n: number) => `«${t}»: оценить решений: ${n}`,
    todoDecide: (t: string, d: string) => `«${t}»: выбрать победителя до ${d}`,
    matchH: '<b>Открытые задания для вас</b>',
    matchNone: 'Сейчас нет открытых заданий по вашим интересам. Я напишу, когда появится новое.',
    matchAll: 'Интересы не выбраны, показываю все свежие задания. Выбрать интересы можно в кабинете на сайте.',
    rw: (r: string, a: number) => r === 'money' ? `${a.toLocaleString('ru-RU')} ₸` : r === 'intern' ? 'стажировка' : 'отзыв и кейс',
    onlyStu: 'Эта кнопка для студентов.', onlyCo: 'Эта кнопка для компаний.',
    err: 'Не получилось ответить. Попробуйте ещё раз чуть позже.', langSet: 'Язык: русский',
  },
  kk: {
    my: 'Менің тапсырмаларым', match: 'Маған сай тапсырмалар', todo: 'Не істеу керек', help: 'Көмек', site: 'Сайтты ашу',
    hello: (n: string) => `Сәлеметсіз бе, ${esc(n)}! Бот Mansap аккаунтыңызға қосылды.`,
    helloStu: 'Компания шешіміңізді бағалағанда, жеңгенде, команда жиналғанда және қызығушылығыңызға сай тапсырма шыққанда жазамын.',
    helloCo: 'Жаңа шешім келгенде және тапсырма мерзімі аяқталғанда жазамын, жеңімпазды таңдауды ұмытпайсыз.',
    notLinked: 'Бұл чат Mansap аккаунтына әлі қосылмаған.\n\nҚосу үшін: сайтқа кіріп, «Кабинет» бөлімін ашыңыз да, «Telegram-ды қосу» түймесін басыңыз.',
    badCode: 'Код ескірген немесе қолданылған. Сайтта «Telegram-ды қосу» түймесін қайта басыңыз.',
    stopped: 'Бот аккаунттан ажыратылды, хабарламалар енді келмейді. Қайта қосуды сайттағы кабинеттен жасауға болады.',
    helpStu: 'Төмендегі түймелер:\n• <b>Менің тапсырмаларым</b>: тапсырған шешімдеріңіз, бағалар және командадағы рөлдер.\n• <b>Маған сай тапсырмалар</b>: қызығушылығыңызға сай ашық тапсырмалар.\n\nШешімді сайтта тапсырасыз. Ботты өшіру: /stop',
    helpCo: 'Төмендегі түймелер:\n• <b>Менің тапсырмаларым</b>: әр тапсырма бойынша шешімдер мен мерзімдер.\n• <b>Не істеу керек</b>: бағалауды күтетін шешімдер және жеңімпазды таңдау уақыты.\n\nШешімдерді сайтта бағалайсыз. Ботты өшіру: /stop',
    noSubs: 'Сіз әлі шешім тапсырмадыңыз. «Маған сай тапсырмалар» бөлімін қараңыз.',
    subsH: '<b>Сіздің шешімдеріңіз</b>', rolesH: '<b>Командадағы рөлдер</b>',
    won: 'жеңіс', score: (s: number) => `бағасы ${s} / 5`, wait: 'бағалауды күтуде',
    gathering: 'команда жиналуда', sent: 'шешім тапсырылды', until: (d: string) => `мерзімі ${d}`,
    noTasks: 'Сізде әлі тапсырма жоқ. Тапсырманы сайтта жариялай аласыз.',
    tasksH: '<b>Сіздің тапсырмаларыңыз</b>',
    taskLine: (n: number, t: number) => `шешімдер: ${n}` + (t ? `, бағаланбаған: ${t}` : ''),
    winner: 'жеңімпаз таңдалды', none: 'жеңімпазсыз жабылды', late: 'мерзім өтті, жеңімпазды таңдаңыз',
    todoNone: 'Қазір сіздің әрекетіңізді күтетін ештеңе жоқ.',
    todoReview: (t: string, n: number) => `«${t}»: бағалау керек шешімдер: ${n}`,
    todoDecide: (t: string, d: string) => `«${t}»: жеңімпазды ${d} дейін таңдаңыз`,
    matchH: '<b>Сізге арналған ашық тапсырмалар</b>',
    matchNone: 'Қазір қызығушылығыңызға сай ашық тапсырма жоқ. Жаңасы шыққанда жазамын.',
    matchAll: 'Қызығушылықтар таңдалмаған, барлық жаңа тапсырмаларды көрсетемін. Оларды сайттағы кабинетте таңдауға болады.',
    rw: (r: string, a: number) => r === 'money' ? `${a.toLocaleString('ru-RU')} ₸` : r === 'intern' ? 'тағылымдама' : 'пікір және кейс',
    onlyStu: 'Бұл түйме студенттерге арналған.', onlyCo: 'Бұл түйме компанияларға арналған.',
    err: 'Жауап бере алмадым. Сәлден кейін қайталап көріңіз.', langSet: 'Тіл: қазақша',
  },
};
type L = typeof T.ru;
const lang = (w: Who, from?: { language_code?: string }): L => (w ? (w.kk ? T.kk : T.ru) : from?.language_code === 'kk' ? T.kk : T.ru);
// Язык чата: человек выбирает его кнопкой при первом /start, сменить можно командой /lang.
const LANG_Q = 'Тілді таңдаңыз · Выберите язык';
const langKb = (mark?: string, tag = 'lang') => ({
  inline_keyboard: [[
    { text: (mark === 'kk' ? '✓ ' : '') + 'Қазақша', callback_data: tag + ':kk' },
    { text: (mark === 'ru' ? '✓ ' : '') + 'Русский', callback_data: tag + ':ru' },
  ]],
});
const askLang = (chat: number, mark?: string, tag = 'lang') => send(chat, LANG_Q, { reply_markup: langKb(mark, tag) });
const welcome = (chat: number, who: Who, t: L) => who
  ? send(chat, t.hello(who.name) + '\n\n' + (who.role === 'student' ? t.helloStu : t.helloCo) + '\n\n' + (who.role === 'student' ? t.helpStu : t.helpCo), { reply_markup: keyboard(who, t) })
  : send(chat, t.notLinked, { reply_markup: siteBtn(t) });

const keyboard = (w: Who, t: L) => w ? {
  keyboard: w.role === 'student' ? [[{ text: t.my }, { text: t.match }], [{ text: t.help }]] : [[{ text: t.my }, { text: t.todo }], [{ text: t.help }]],
  resize_keyboard: true, is_persistent: true,
} : { remove_keyboard: true };
const siteBtn = (t: L, hash = 'cabinet') => ({ inline_keyboard: [[{ text: t.site, url: SITE + '#' + hash }]] });

const send = (chat: number, text: string, extra: Record<string, unknown> = {}) =>
  tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

async function myText(chat: number, t: L) {
  const j = await rpc('tg_my', { p_chat: chat });
  if (!j) return t.notLinked;
  if (j.role === 'student') {
    const subs = j.subs ?? [], roles = j.roles ?? [];
    if (!subs.length && !roles.length) return t.noSubs;
    const out: string[] = [];
    if (subs.length) {
      out.push(t.subsH);
      for (const s of subs) {
        const st = s.winner ? t.won : s.score != null ? t.score(Number(s.score)) : t.wait;
        out.push(`• «${esc(s.title)}», ${esc(s.co)}: ${st}`);
      }
    }
    if (roles.length) {
      out.push('', t.rolesH);
      for (const r of roles) out.push(`• «${esc(r.title)}» (${esc(r.project)}): ${!r.ready ? t.gathering : r.sent ? t.sent : t.until(day(r.dl))}`);
    }
    return out.join('\n').trim();
  }
  const tasks = j.tasks ?? [];
  if (!tasks.length) return t.noTasks;
  const out = [t.tasksH];
  for (const x of tasks) {
    const st = x.outcome === 'winner' ? t.winner : x.outcome === 'none' ? t.none : x.late && x.n ? t.late : t.until(day(x.dl));
    out.push(`• «${esc(x.title)}»: ${t.taskLine(Number(x.n), Number(x.todo))}; ${st}`);
  }
  return out.join('\n');
}

async function todoText(chat: number, t: L) {
  const j = await rpc('tg_todo', { p_chat: chat });
  if (!j) return t.onlyCo;
  const out: string[] = [];
  for (const r of j.review ?? []) out.push('• ' + t.todoReview(esc(r.title), Number(r.n)));
  for (const d of j.decide ?? []) out.push('• ' + t.todoDecide(esc(d.title), day(d.by)));
  return out.length ? out.join('\n') : t.todoNone;
}

async function matchText(chat: number, t: L) {
  const j = await rpc('tg_match', { p_chat: chat });
  if (!j) return t.onlyStu;
  const tasks = j.tasks ?? [];
  if (!tasks.length) return t.matchNone;
  const out = [t.matchH];
  if (!(j.dirs ?? []).length) out.push(t.matchAll);
  for (const x of tasks) out.push(`• «${esc(x.title)}», ${esc(x.co)} · ${esc(x.dir ?? '')} · ${t.rw(x.rw, Number(x.amt))} · ${t.until(day(x.dl))}`);
  return out.join('\n');
}

async function onMessage(m: { chat: { id: number; type: string }; text?: string; from?: { language_code?: string } }) {
  if (m.chat.type !== 'private' || !m.text) return;
  const chat = m.chat.id, text = m.text.trim();
  let who: Who = await rpc('tg_user', { p_chat: chat });
  const chosen: string | null = await rpc('tg_lang_get', { p_bot: 'notify', p_chat: chat });
  let t = lang(who, m.from);
  if (text.startsWith('/start')) {
    const code = text.split(/\s+/)[1];
    if (code && /^[0-9a-f]{24}$/.test(code)) {
      const linked: Who = await rpc('tg_link', { p_code: code, p_chat: chat });
      if (!linked) return send(chat, t.badCode, { reply_markup: keyboard(who, t) });
      who = linked; t = lang(who);
      // Язык ещё не выбран: спрашиваем, отмечен язык сайта. Приветствие придёт после выбора.
      if (!chosen) return askLang(chat, who.kk ? 'kk' : 'ru');
      return welcome(chat, who, t);
    }
    if (!chosen) return askLang(chat, who ? (who.kk ? 'kk' : 'ru') : m.from?.language_code === 'kk' ? 'kk' : undefined);
    if (!who) return send(chat, t.notLinked, { reply_markup: siteBtn(t) });
    return send(chat, who.role === 'student' ? t.helpStu : t.helpCo, { reply_markup: keyboard(who, t) });
  }
  if (text === '/lang') return askLang(chat, who ? (who.kk ? 'kk' : 'ru') : chosen ?? undefined, 'relang');
  if (text === '/stop') {
    await rpc('tg_unlink', { p_chat: chat });
    return send(chat, t.stopped, { reply_markup: { remove_keyboard: true } });
  }
  if (!who) return send(chat, t.notLinked, { reply_markup: siteBtn(t) });
  const is = (k: 'my' | 'match' | 'todo' | 'help') => text === T.ru[k] || text === T.kk[k] || text === '/' + k;
  if (is('my')) return send(chat, await myText(chat, t), { reply_markup: siteBtn(t) });
  if (is('match')) return send(chat, await matchText(chat, t), { reply_markup: siteBtn(t, 'tasks') });
  if (is('todo')) return send(chat, await todoText(chat, t), { reply_markup: siteBtn(t) });
  return send(chat, who.role === 'student' ? t.helpStu : t.helpCo, { reply_markup: keyboard(who, t) });
}

type Cb = { id: string; data?: string; from: { id: number }; message?: { chat: { id: number }; message_id: number } };
async function onCallback(q: Cb) {
  const chat = q.message?.chat.id ?? q.from.id;
  const lm = (q.data ?? '').match(/^(lang|relang):(ru|kk)$/);
  if (!lm) return tg('answerCallbackQuery', { callback_query_id: q.id });
  await rpc('tg_lang_set', { p_bot: 'notify', p_chat: chat, p_lang: lm[2] });
  const t = lm[2] === 'kk' ? T.kk : T.ru;
  await tg('answerCallbackQuery', { callback_query_id: q.id, text: t.langSet });
  if (q.message) await tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: t.langSet });
  const who: Who = await rpc('tg_user', { p_chat: chat });
  if (lm[1] === 'lang') return welcome(chat, who, t);
  return who ? send(chat, who.role === 'student' ? t.helpStu : t.helpCo, { reply_markup: keyboard(who, t) }) : send(chat, t.notLinked, { reply_markup: siteBtn(t) });
}

async function setup(secret: string) {
  const me = await tg('getMe', {});
  if (!me.ok) return { ok: false, step: 'getMe', error: me.description };
  await rpc('tg_set_bot', { p_secret: secret, p_name: me.result.username });
  const hook = await tg('setWebhook', {
    url: SB_URL + '/functions/v1/tg-bot', secret_token: await hookSecret(),
    allowed_updates: ['message', 'callback_query'], drop_pending_updates: true,
  });
  const cmds = (t: L) => [{ command: 'start', description: t.help }, { command: 'my', description: t.my }, { command: 'lang', description: 'Тіл · Язык' }, { command: 'stop', description: '/stop' }];
  await tg('setMyCommands', { commands: cmds(T.ru) });
  await tg('setMyCommands', { commands: cmds(T.kk), language_code: 'kk' });
  await tg('setMyDescription', { description: 'Mansap: реальные задания от бизнеса для студентов Казахстана. Бот присылает оценки, новые решения и сроки по вашему аккаунту.' });
  await tg('setMyDescription', { description: 'Mansap: Қазақстан студенттеріне бизнестің нақты тапсырмалары. Бот аккаунтыңыз бойынша бағаларды, жаңа шешімдерді және мерзімдерді жібереді.', language_code: 'kk' });
  return { ok: hook.ok === true, bot: me.result.username, hook: hook.description };
}

async function due(secret: string) {
  const rows: { chat: number; msg: string }[] = await rpc('tg_due', { p_secret: secret });
  let sent = 0;
  for (const r of rows ?? []) {
    const res = await send(r.chat, esc(r.msg), { reply_markup: { inline_keyboard: [[{ text: 'Mansap', url: SITE + '#cabinet' }]] } });
    if (res.ok) sent++;
    // Человек заблокировал бота: отвязываем, чтобы не писать впустую.
    else if (res.error_code === 403) await rpc('tg_unlink', { p_chat: r.chat });
    await new Promise((ok) => setTimeout(ok, 40));
  }
  return { ok: true, due: rows?.length ?? 0, sent };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !TOKEN || !KEY) return new Response('ok');
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  try {
    const cron = req.headers.get('x-mansap-cron');
    if (cron) {
      if (!(await rpc('tg_cron_ok', { p_secret: cron }))) return json({ ok: false }, 403);
      const body = await req.json().catch(() => ({}));
      return json(body.action === 'setup' ? await setup(cron) : await due(cron));
    }
    if (req.headers.get('x-telegram-bot-api-secret-token') !== (await hookSecret())) return json({ ok: false }, 403);
    const upd = await req.json();
    if (upd.message) {
      try { await onMessage(upd.message); } catch (e) {
        console.error(e);
        await send(upd.message.chat.id, lang(null, upd.message.from).err);
      }
    } else if (upd.callback_query) {
      try { await onCallback(upd.callback_query); } catch (e) { console.error(e); }
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
});
