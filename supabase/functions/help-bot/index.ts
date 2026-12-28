// Бот-помощник Mansap (@mansap_help_bot). Функция Supabase Edge Functions, проверка JWT выключена.
// Отвечает на вопросы о платформе через Groq по короткой базе знаний ниже. Чего не знает, передаёт человеку:
// вопрос уходит в чат администратора, его ответ реплаем бот пересылает автору вопроса.
// Запросы проверяются так:
//  • от Telegram: заголовок X-Telegram-Bot-Api-Secret-Token, он выводится из ключа бота;
//  • настройка (setup): заголовок x-mansap-cron, база сверяет его с private.settings.tg_cron.
// Секреты функции: HELP_TOKEN (ключ бота от @BotFather) и GROQ_KEY (console.groq.com).
// Данные: supabase/migrations/2026-12-28-help-bot.sql.
import { createClient } from 'npm:@supabase/supabase-js@2';

const TOKEN = Deno.env.get('HELP_TOKEN') ?? '';
const GROQ = Deno.env.get('GROQ_KEY') ?? '';
const GROQ_URL = Deno.env.get('GROQ_URL') ?? 'https://api.groq.com/openai/v1/chat/completions';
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
const hookSecret = () => hex('mansap-help:' + TOKEN).then((h) => h.slice(0, 48));

const tg = async (method: string, body: unknown) => {
  const r = await fetch(`${TG_API}/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
};
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(fn + ': ' + error.message);
  return data;
};
const send = (chat: number, text: string, extra: Record<string, unknown> = {}) =>
  tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

// Что знает помощник. Источник: тексты сайта (частые вопросы, тарифы, «Как это работает»). Меняется вместе с сайтом.
export const KB = `Mansap — платформа реальных заданий от бизнеса для студентов и школьников Казахстана. Сайт: ${SITE}
Как это работает для компании: 1) создаёт задание из готового шаблона (SMM, дизайн, сайт, тексты, таблицы, фото и др.) или с чистого листа, по шаблону это 5 минут; 2) заполняет детали: что сделать, материалы, срок и награду; 3) оценивает решения по чек-листу, готовому или своему; 4) выбирает лучшего: оплачивает или зовёт на стажировку.
Как это работает для студента: 1) создаёт профиль: учёба, навыки, интересы; 2) находит задание в ленте с фильтром по направлению; 3) сдаёт решение ссылкой, файлом или текстом; 4) получает отзыв и кейс в публичное портфолио.
Награда за задание: деньги (сумма в тенге), стажировка или отзыв и кейс в портфолио. Задания короткие, на несколько часов.
Стоимость для бизнеса: сейчас размещение заданий бесплатное. Позже появятся тарифы: первое задание 0 ₸ (любой шаблон, оценка по чек-листу, без привязки карты); одно задание 3 000 ₸; пакет из 5 заданий 12 000 ₸ вместо 15 000 ₸ (2 400 ₸ за задание, на 3 месяца); подписка 20 000 ₸ в месяц (безлимит заданий, приоритет в ленте, статистика). Первое задание останется бесплатным. Заявку на тариф принимает человек.
Права на работы: каждая работа принадлежит студенту. Права на решение победителя переходят организации только после того, как она выдала награду. Остальные работы организация не может публиковать или использовать без отдельной договорённости и оплаты автору. Студент может показывать все свои работы в портфолио.
Если компания не выбрала победителя: после срока у неё 7 дней, чтобы выбрать победителя или оценить все работы и объяснить, почему никто не подошёл. Пока не ответит, новые задания размещать нельзя. Если работу используют без победы и награды, студент нажимает «Мою работу используют» в разделе «Моё портфолио»: решение и дата сдачи сохранены, нарушителю закрывают размещение заданий.
Качество: чек-лист оценки в каждом шаблоне и отзыв организации к каждой работе. Организации с фейковыми заданиями блокируются.
Отличие от hh.kz: там нужно резюме, здесь студент показывает умения делом и получает портфолио, которое можно приложить к резюме.
Командные задания: проект можно разделить на роли, студенты собираются в команду, каждый сдаёт свою часть.
Уведомления: бот @mansap_kz_bot присылает оценки, новые решения и сроки. Подключается в кабинете на сайте кнопкой «Подключить Telegram».
Регистрация и вход: на сайте, по почте. Решения сдаются и оцениваются только на сайте.
Вузам и школам: возможен пилот, по нему отвечает человек.`;

const T = {
  ru: {
    hello: 'Здравствуйте! Я помощник Mansap. Спросите о платформе: как разместить задание, как сдать решение, награды, тарифы, права на работы.\n\nЕсли нужен человек, нажмите «Позвать человека» под ответом.\n\nОтветы готовит ИИ (сервис Groq), поэтому не пишите в вопросе телефоны, почту и пароли.',
    human: 'Позвать человека', site: 'Открыть сайт',
    passed: 'Передал ваш вопрос команде Mansap. Ответ придёт сюда, в этот чат.',
    already: 'Этот вопрос уже передан. Ответ придёт сюда.',
    noAdmin: 'Сейчас некому передать вопрос. Попробуйте чуть позже.',
    auto: 'Этот вопрос лучше решит человек. Передал его команде Mansap, ответ придёт сюда.',
    limit: 'Сегодня вопросов уже очень много. Напишите завтра.',
    err: 'Не получилось ответить. Передал вопрос человеку, ответ придёт сюда.',
    plan: (p: string) => `Заявка на тариф «${p}» передана команде Mansap. С вами свяжутся здесь. Можете дописать вопрос сообщением.`,
    reply: 'Ответ команды Mansap:',
    langSet: 'Язык: русский',
    onlyText: 'Пока я понимаю только текст. Напишите вопрос словами.',
  },
  kk: {
    hello: 'Сәлеметсіз бе! Мен Mansap көмекшісімін. Платформа туралы сұраңыз: тапсырманы қалай жариялау, шешімді қалай тапсыру, марапаттар, тарифтер, жұмыстарға құқық.\n\nАдам керек болса, жауаптың астындағы «Адамды шақыру» түймесін басыңыз.\n\nЖауаптарды ЖИ (Groq сервисі) дайындайды, сондықтан сұраққа телефон, пошта мен құпиясөз жазбаңыз.',
    human: 'Адамды шақыру', site: 'Сайтты ашу',
    passed: 'Сұрағыңызды Mansap командасына жібердім. Жауап осы чатқа келеді.',
    already: 'Бұл сұрақ жіберілген. Жауап осында келеді.',
    noAdmin: 'Қазір сұрақты жіберетін адам жоқ. Сәлден кейін көріңіз.',
    auto: 'Бұл сұрақты адам жақсырақ шешеді. Mansap командасына жібердім, жауап осында келеді.',
    limit: 'Бүгін сұрақ тым көп. Ертең жазыңыз.',
    err: 'Жауап бере алмадым. Сұрақты адамға жібердім, жауап осында келеді.',
    plan: (p: string) => `«${p}» тарифіне өтінім Mansap командасына жіберілді. Сізбен осында байланысады. Сұрағыңызды хабарламамен жаза аласыз.`,
    reply: 'Mansap командасының жауабы:',
    langSet: 'Тіл: қазақша',
    onlyText: 'Әзірге тек мәтінді түсінемін. Сұрағыңызды сөзбен жазыңыз.',
  },
};
type Lang = 'ru' | 'kk';
const LANG_Q = 'Тілді таңдаңыз · Выберите язык';
const langKb = (mark?: string, tag = 'lang') => ({
  inline_keyboard: [[
    { text: (mark === 'kk' ? '✓ ' : '') + 'Қазақша', callback_data: tag + ':kk' },
    { text: (mark === 'ru' ? '✓ ' : '') + 'Русский', callback_data: tag + ':ru' },
  ]],
});
const PLANS: Record<string, string> = { one: 'Одно задание', pack: 'Пакет из 5', sub: 'Подписка', pilot: 'Пилот для вуза или школы' };

const humanKb = (l: Lang, id: number) => ({ inline_keyboard: [[{ text: T[l].human, callback_data: 'human:' + id }]] });

// Ответ модели. Первая строка [HUMAN], если вопрос должен решить человек.
export async function ask(q: string, l: Lang): Promise<{ text: string; human: boolean }> {
  const sys = `Ты помощник платформы Mansap в Telegram. Отвечай только по фактам ниже, коротко (до 6 предложений), простым языком, на «вы». ` +
    `Язык ответа: ${l === 'kk' ? 'казахский' : 'русский'}. Не выдумывай цифры, сроки и правила, которых нет ниже. ` +
    `Если ответа нет в фактах, вопрос про конкретный аккаунт, оплату, заявку на тариф, пилот, жалобу, ошибку на сайте или человек просит связаться с командой, ` +
    `начни ответ строкой [HUMAN] и одной фразой скажи, что передаёшь вопрос команде. Не используй разметку Markdown.\n\nФакты:\n${KB}`;
  const r = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b', reasoning_effort: 'low', temperature: 0.2, max_completion_tokens: 700,
      messages: [{ role: 'system', content: sys }, { role: 'user', content: q.slice(0, 2000) }],
    }),
  });
  if (!r.ok) throw new Error('groq ' + r.status);
  const j = await r.json();
  let text = String(j.choices?.[0]?.message?.content ?? '').trim();
  const human = /^\[HUMAN\]/i.test(text);
  text = text.replace(/^\[HUMAN\]\s*/i, '').replace(/\*\*/g, '').trim();
  if (!text) throw new Error('empty');
  return { text, human };
}

async function forward(id: number, chat: number, l: Lang, quiet = false) {
  const f = await rpc('help_forward', { p_id: id, p_chat: chat });
  if (!f) return;
  if (!f.admin) return quiet ? null : send(chat, T[l].noAdmin);
  if (f.already) return quiet ? null : send(chat, T[l].already);
  const m = await send(f.admin, `<b>Вопрос в помощник</b> от ${esc(f.name || 'без имени')}:\n\n${esc(f.q)}\n\n<i>Ответьте на это сообщение (Reply), и бот перешлёт ответ.</i>`);
  if (m.ok) await rpc('help_mark', { p_id: id, p_admin_msg: m.result.message_id });
  return quiet ? null : send(chat, T[l].passed);
}

type Msg = {
  chat: { id: number; type: string }; message_id: number; text?: string;
  from?: { language_code?: string; first_name?: string; last_name?: string; username?: string };
  reply_to_message?: { message_id: number };
};
const nameOf = (m: Msg) => [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') + (m.from?.username ? ' @' + m.from.username : '');

async function onMessage(m: Msg) {
  if (m.chat.type !== 'private') return;
  const chat = m.chat.id;
  const chosen: Lang | null = await rpc('tg_lang_get', { p_bot: 'help', p_chat: chat });
  const l: Lang = chosen ?? (m.from?.language_code === 'kk' ? 'kk' : 'ru');
  const t = T[l];
  if (!m.text) return send(chat, t.onlyText);
  const text = m.text.trim();

  // Администратор отвечает реплаем на пересланный вопрос.
  const admin = await rpc('help_admin');
  if (admin && Number(admin) === chat && m.reply_to_message) {
    const to = await rpc('help_target', { p_admin_chat: chat, p_admin_msg: m.reply_to_message.message_id });
    if (!to) return send(chat, 'Не нашёл, кому это ответ. Ответьте реплаем именно на сообщение с вопросом.');
    const toLang: Lang = (await rpc('tg_lang_get', { p_bot: 'help', p_chat: to })) ?? 'ru';
    const r = await send(Number(to), `<b>${T[toLang].reply}</b>\n\n${esc(text)}`);
    return send(chat, r.ok ? 'Отправлено.' : 'Не отправилось: человек, вероятно, остановил бота.');
  }

  if (text.startsWith('/admin')) {
    const ok = await rpc('help_admin_claim', { p_code: text.split(/\s+/)[1] ?? '', p_chat: chat });
    return send(chat, ok ? 'Готово: вопросы, которые бот не решит сам, будут приходить в этот чат. Отвечайте на них реплаем.' : 'Код не подошёл.');
  }
  if (text === '/lang') return send(chat, LANG_Q, { reply_markup: langKb(l, 'relang') });
  if (text.startsWith('/start')) {
    const arg = text.split(/\s+/)[1] ?? '';
    const plan = PLANS[arg.replace(/^plan_/, '')];
    if (arg.startsWith('plan_') && plan) {
      const id = await rpc('help_ask', { p_chat: chat, p_name: nameOf(m), p_q: 'Заявка на тариф: ' + plan });
      if (id > 0) await forward(id, chat, l, true);
      await send(chat, t.plan(plan));
    }
    if (!chosen) return send(chat, LANG_Q, { reply_markup: langKb(m.from?.language_code === 'kk' ? 'kk' : undefined) });
    if (!plan) return send(chat, t.hello, { reply_markup: { inline_keyboard: [[{ text: t.site, url: SITE }]] } });
    return;
  }
  if (text.startsWith('/')) return send(chat, t.hello);

  const id: number = await rpc('help_ask', { p_chat: chat, p_name: nameOf(m), p_q: text });
  if (id < 0) return send(chat, t.limit);
  if (!GROQ) { await forward(id, chat, l, true); return send(chat, t.auto); }
  await tg('sendChatAction', { chat_id: chat, action: 'typing' });
  try {
    const a = await ask(text, l);
    if (a.human) { await forward(id, chat, l, true); return send(chat, esc(a.text) + '\n\n' + t.passed); }
    return send(chat, esc(a.text), { reply_markup: humanKb(l, id) });
  } catch (e) {
    console.error(e);
    await forward(id, chat, l, true);
    return send(chat, t.err);
  }
}

type Cb = { id: string; data?: string; from: { id: number }; message?: { chat: { id: number }; message_id: number } };
async function onCallback(q: Cb) {
  const chat = q.message?.chat.id ?? q.from.id, d = q.data ?? '';
  const lm = d.match(/^(lang|relang):(ru|kk)$/);
  if (lm) {
    const l = lm[2] as Lang;
    await rpc('tg_lang_set', { p_bot: 'help', p_chat: chat, p_lang: l });
    await tg('answerCallbackQuery', { callback_query_id: q.id, text: T[l].langSet });
    if (q.message) await tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: T[l].langSet });
    return send(chat, T[l].hello, { reply_markup: { inline_keyboard: [[{ text: T[l].site, url: SITE }]] } });
  }
  const hm = d.match(/^human:(\d+)$/);
  await tg('answerCallbackQuery', { callback_query_id: q.id });
  if (hm) {
    const l: Lang = (await rpc('tg_lang_get', { p_bot: 'help', p_chat: chat })) ?? 'ru';
    return forward(Number(hm[1]), chat, l);
  }
}

async function setup() {
  const me = await tg('getMe', {});
  if (!me.ok) return { ok: false, step: 'getMe', error: me.description };
  const hook = await tg('setWebhook', {
    url: SB_URL + '/functions/v1/help-bot', secret_token: await hookSecret(),
    allowed_updates: ['message', 'callback_query'], drop_pending_updates: true,
  });
  await tg('setMyCommands', { commands: [{ command: 'start', description: 'Начать' }, { command: 'lang', description: 'Тіл · Язык' }] });
  await tg('setMyCommands', { commands: [{ command: 'start', description: 'Бастау' }, { command: 'lang', description: 'Тіл · Язык' }], language_code: 'kk' });
  await tg('setMyDescription', { description: 'Помощник Mansap: отвечает на вопросы о платформе реальных заданий для студентов Казахстана. Если нужно, передаёт вопрос команде.' });
  await tg('setMyDescription', { description: 'Mansap көмекшісі: студенттерге арналған нақты тапсырмалар платформасы туралы сұрақтарға жауап береді. Керек болса, сұрақты командаға жібереді.', language_code: 'kk' });
  await tg('setMyShortDescription', { short_description: 'Вопросы о Mansap · Mansap туралы сұрақтар' });
  return { ok: hook.ok === true, bot: me.result.username, hook: hook.description, groq: !!GROQ };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !TOKEN || !KEY) return new Response('ok');
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  try {
    const cron = req.headers.get('x-mansap-cron');
    if (cron) {
      if (!(await rpc('tg_cron_ok', { p_secret: cron }))) return json({ ok: false }, 403);
      return json(await setup());
    }
    if (req.headers.get('x-telegram-bot-api-secret-token') !== (await hookSecret())) return json({ ok: false }, 403);
    const upd = await req.json();
    try {
      if (upd.message) await onMessage(upd.message);
      else if (upd.callback_query) await onCallback(upd.callback_query);
    } catch (e) {
      console.error(e);
      const chat = upd.message?.chat?.id ?? upd.callback_query?.message?.chat?.id;
      if (chat) await send(chat, T.ru.err.split('.')[0] + '.');
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
});
