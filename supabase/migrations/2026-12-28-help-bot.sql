-- Бот-помощник @mansap_help_bot и выбор языка в обоих ботах.
-- Только добавляет новое и заменяет две функции бота уведомлений (язык из выбора в чате). Данные не меняет. Можно запускать повторно.
-- Откат: supabase/rollback/2026-12-28-help-bot-down.sql
begin;

-- Язык, который человек выбрал в чате с ботом: notify (@mansap_kz_bot) или help (@mansap_help_bot).
create table if not exists private.tg_chats (
  bot text not null check (bot in ('notify', 'help')),
  chat bigint not null,
  lang text not null check (lang in ('ru', 'kk')),
  at timestamptz not null default now(),
  primary key (bot, chat)
);
alter table private.tg_chats enable row level security;
revoke all on private.tg_chats from public, anon, authenticated;

-- Вопросы в бот-помощник. admin_msg: сообщение у администратора, на которое он отвечает реплаем.
create table if not exists private.help_msgs (
  id bigint generated always as identity primary key,
  chat bigint not null,
  name text,
  q text not null,
  at timestamptz not null default now(),
  forwarded_at timestamptz,
  admin_msg bigint
);
create index if not exists help_msgs_chat_at on private.help_msgs (chat, at);
create index if not exists help_msgs_admin_msg on private.help_msgs (admin_msg) where admin_msg is not null;
alter table private.help_msgs enable row level security;
revoke all on private.help_msgs from public, anon, authenticated;

-- Код, которым администратор один раз подключает свой чат командой /admin <код>.
insert into private.settings (key, value)
values ('help_admin_code', substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
on conflict (key) do nothing;

-- Язык для уведомлений: выбор в чате бота, иначе язык сайта.
create or replace function private.tg_is_kk(p_user uuid, p_chat bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select lang = 'kk' from private.tg_chats where bot = 'notify' and chat = p_chat), private.tg_kk(p_user))
$$;
revoke execute on function private.tg_is_kk(uuid, bigint) from public, anon, authenticated;

create or replace function public.tg_lang_get(p_bot text, p_chat bigint) returns text
language sql stable security definer set search_path = '' as $$
  select lang from private.tg_chats where bot = p_bot and chat = p_chat
$$;

create or replace function public.tg_lang_set(p_bot text, p_chat bigint, p_lang text) returns void
language sql security definer set search_path = '' as $$
  insert into private.tg_chats (bot, chat, lang) values (p_bot, p_chat, p_lang)
  on conflict (bot, chat) do update set lang = excluded.lang, at = now()
$$;

create or replace function public.tg_user(p_chat bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', p.role, 'name', p.name, 'kk', private.tg_is_kk(p.id, l.chat_id))
  from private.tg_links l join public.profiles p on p.id = l.user_id where l.chat_id = p_chat
$$;

create or replace function public.tg_due(p_secret text) returns table (chat bigint, msg text)
language plpgsql security definer set search_path = '' as $$
declare today date := public.today_kz();
begin
  if not public.tg_cron_ok(p_secret) then raise exception 'not allowed'; end if;
  return query
  with ev as (
    -- студенту: оценка
    select l.user_id u, l.chat_id c, 'eval' k, s.id ref,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('Компания «%s» сіздің «%s» тапсырмасы бойынша шешіміңізді бағалады: %s / 5. Пікір сайттағы кабинетте.', t.co, t.title, s.score)
        else format('Компания «%s» оценила ваше решение по заданию «%s»: %s из 5. Отзыв в кабинете на сайте.', t.co, t.title, s.score) end m
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.evaluated_at > l.linked_at
    union all
    -- студенту: победа
    select l.user_id, l.chat_id, 'win', s.id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('Құттықтаймыз! «%s» тапсырмасында сіз жеңдіңіз. «%s» компаниясы марапат туралы хабарласады.', t.title, t.co)
        else format('Поздравляем! Вы победили в задании «%s». Компания «%s» свяжется с вами насчёт награды.', t.title, t.co) end
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.winner and s.won_at > l.linked_at
    union all
    -- студенту: команда собрана
    select l.user_id, l.chat_id, 'team', m.task_id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('«%s» жобасының командасы жиналды. Сіздің рөліңіз: «%s», мерзімі %s.', j.title, t.title, private.tg_date(t.dl, true))
        else format('Команда проекта «%s» собрана. Ваша роль: «%s», срок до %s.', j.title, t.title, private.tg_date(t.dl, false)) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at > l.linked_at
    union all
    -- студенту: завтра срок по роли, решение ещё не сдано
    select l.user_id, l.chat_id, 'role_dl', m.task_id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('Ертең «%s» рөлі бойынша мерзім аяқталады (%s жобасы). Шешімді сайтта тапсыруды ұмытпаңыз.', t.title, j.title)
        else format('Завтра заканчивается срок по роли «%s» (проект «%s»). Не забудьте сдать решение на сайте.', t.title, j.title) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at is not null and j.closed_at is null and t.dl = today + 1
      and not exists (select 1 from public.submissions s where s.task_id = t.id and s.student_id = l.user_id)
    union all
    -- студенту: новое задание по его интересам
    select l.user_id, l.chat_id, 'new', t.id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('Сізге сәйкес жаңа тапсырма: «%s» (%s), мерзімі %s.', t.title, t.co, private.tg_date(t.dl, true))
        else format('Новое задание по вашим интересам: «%s» (%s), срок до %s.', t.title, t.co, private.tg_date(t.dl, false)) end
    from private.tg_links l join public.profiles p on p.id = l.user_id and p.role = 'student'
      join private.prefs f on f.user_id = l.user_id and cardinality(f.interests) > 0
      join public.tasks t on private.tg_dir(t) = any (f.interests)
    where l.chat_id is not null and t.created_at > l.linked_at and not t.closed and t.review = 'approved'
      and t.project_id is null and t.dl >= today
    union all
    -- компании: новое решение
    select l.user_id, l.chat_id, 'sub', s.id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('«%s» тапсырмасы бойынша жаңа шешім келді. Оны сайттағы кабинетте бағалаңыз.', t.title)
        else format('Новое решение по заданию «%s». Оценить его можно в кабинете на сайте.', t.title) end
    from private.tg_links l join public.tasks t on t.org_id = l.user_id join public.submissions s on s.task_id = t.id
    where l.chat_id is not null and s.created_at > l.linked_at
    union all
    -- компании: срок вышел, пора подвести итог
    select l.user_id, l.chat_id, 'decide', t.id,
      case when private.tg_is_kk(l.user_id, l.chat_id)
        then format('«%s» тапсырмасының мерзімі аяқталды. Шешімдерді бағалап, жеңімпазды %s дейін таңдаңыз.', t.title, private.tg_date(public.decide_by(t), true))
        else format('Срок задания «%s» закончился. Оцените решения и выберите победителя до %s.', t.title, private.tg_date(public.decide_by(t), false)) end
    from private.tg_links l join public.tasks t on t.org_id = l.user_id
    where l.chat_id is not null and t.outcome is null and t.dl < today and t.dl >= (l.linked_at at time zone 'Asia/Aqtobe')::date - 1
      and exists (select 1 from public.submissions s where s.task_id = t.id)
  ), fresh as (
    select ev.* from ev where not exists (select 1 from private.tg_sent x where x.user_id = ev.u and x.kind = ev.k and x.ref = ev.ref)
    limit 200
  ), mark as (
    insert into private.tg_sent (user_id, kind, ref) select u, k, ref from fresh on conflict do nothing
  )
  select fresh.c, fresh.m from fresh;
end $$;

-- Новый вопрос в помощник. Не больше 30 вопросов за сутки с одного чата: иначе -1.
create or replace function public.help_ask(p_chat bigint, p_name text, p_q text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n int; id bigint;
begin
  select count(*) into n from private.help_msgs where chat = p_chat and at > now() - interval '1 day';
  if n >= 30 then return -1; end if;
  delete from private.help_msgs where at < now() - interval '90 days';
  insert into private.help_msgs (chat, name, q) values (p_chat, left(p_name, 100), left(p_q, 2000)) returning help_msgs.id into id;
  return id;
end $$;

-- Передать вопрос человеку. Возвращает вопрос и чат администратора; already, если уже передан.
create or replace function public.help_forward(p_id bigint, p_chat bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m private.help_msgs; adm text := (select value from private.settings where key = 'help_admin');
begin
  select * into m from private.help_msgs where id = p_id and chat = p_chat;
  if m.id is null then return null; end if;
  if m.forwarded_at is null and adm is not null then update private.help_msgs set forwarded_at = now() where id = p_id; end if;
  return jsonb_build_object('q', m.q, 'name', m.name, 'admin', adm::bigint, 'already', m.forwarded_at is not null);
end $$;

create or replace function public.help_mark(p_id bigint, p_admin_msg bigint) returns void
language sql security definer set search_path = '' as $$
  update private.help_msgs set admin_msg = p_admin_msg where id = p_id
$$;

-- Администратор ответил реплаем: кому переслать.
create or replace function public.help_target(p_admin_chat bigint, p_admin_msg bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select m.chat from private.help_msgs m
  where m.admin_msg = p_admin_msg and p_admin_chat::text = (select value from private.settings where key = 'help_admin')
$$;

create or replace function public.help_admin() returns bigint
language sql stable security definer set search_path = '' as $$
  select value::bigint from private.settings where key = 'help_admin'
$$;

-- /admin <код>: этот чат становится чатом администратора. Код одноразовый, после него меняется.
create or replace function public.help_admin_claim(p_code text, p_chat bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_code is null or p_code <> (select value from private.settings where key = 'help_admin_code') then return false; end if;
  insert into private.settings (key, value) values ('help_admin', p_chat::text) on conflict (key) do update set value = excluded.value;
  update private.settings set value = substr(replace(gen_random_uuid()::text, '-', ''), 1, 16) where key = 'help_admin_code';
  return true;
end $$;

revoke execute on function public.tg_lang_get(text, bigint), public.tg_lang_set(text, bigint, text),
  public.help_ask(bigint, text, text), public.help_forward(bigint, bigint), public.help_mark(bigint, bigint),
  public.help_target(bigint, bigint), public.help_admin(), public.help_admin_claim(text, bigint)
  from public, anon, authenticated;
grant execute on function public.tg_lang_get(text, bigint), public.tg_lang_set(text, bigint, text),
  public.help_ask(bigint, text, text), public.help_forward(bigint, bigint), public.help_mark(bigint, bigint),
  public.help_target(bigint, bigint), public.help_admin(), public.help_admin_claim(text, bigint)
  to service_role;
revoke execute on function public.tg_user(bigint), public.tg_due(text) from public, anon, authenticated;
grant execute on function public.tg_user(bigint), public.tg_due(text) to service_role;

commit;
