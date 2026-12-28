-- Telegram-бот Mansap: привязка аккаунта, ответы на кнопки и уведомления.
-- Только добавляет новые таблицы и функции, существующие данные не меняет. Можно запускать повторно.
-- Откат: supabase/rollback/2026-12-28-telegram-bot-down.sql
begin;

-- Кто привязал Telegram. chat_id появляется, когда человек открыл бота по коду с сайта.
create table if not exists private.tg_links (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  chat_id bigint unique,
  linked_at timestamptz,
  code text unique,
  code_until timestamptz
);
alter table private.tg_links enable row level security;
revoke all on private.tg_links from public, anon, authenticated;

-- Какие уведомления уже отправлены, чтобы не писать дважды.
create table if not exists private.tg_sent (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  ref uuid not null,
  at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
alter table private.tg_sent enable row level security;
revoke all on private.tg_sent from public, anon, authenticated;

-- Секрет, с которым база вызывает функцию бота по расписанию.
insert into private.settings (key, value)
values ('tg_cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- Язык пользователя: тот же, что у писем.
create or replace function private.tg_kk(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_user and raw_user_meta_data ->> 'lang' = 'kk')
$$;

-- Направление задания: у шаблона своё, у задания «с чистого листа» выбранное.
create or replace function private.tg_dir(t public.tasks) returns text
language sql immutable set search_path = '' as $$
  select case t.tpl when 'smm' then 'SMM' when 'logo' then 'Дизайн' when 'site' then 'Сайт'
    when 'table' then 'Таблицы' when 'text' then 'Тексты' when 'photo' then 'Фото' else t.dir end
$$;

create or replace function private.tg_date(d date, kk boolean) returns text
language sql immutable set search_path = '' as $$
  select to_char(d, 'DD.MM.YYYY')
$$;

-- ---------- для сайта (вошедший пользователь) ----------

-- Одноразовый код на 15 минут. Сайт открывает t.me/<бот>?start=<код>.
create or replace function public.tg_code() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c text; bot text := (select value from private.settings where key = 'tg_bot');
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'not allowed' using errcode = '42501'; end if;
  if bot is null then raise exception 'no bot'; end if;
  c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);
  insert into private.tg_links as l (user_id, code, code_until) values (me, c, now() + interval '15 minutes')
  on conflict (user_id) do update set code = excluded.code, code_until = excluded.code_until;
  return jsonb_build_object('code', c, 'bot', bot);
end $$;

create or replace function public.tg_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'linked', exists (select 1 from private.tg_links where user_id = (select auth.uid()) and chat_id is not null),
    'bot', (select value from private.settings where key = 'tg_bot'))
$$;

create or replace function public.tg_unlink_me() returns void
language sql security definer set search_path = '' as $$
  delete from private.tg_links where user_id = (select auth.uid())
$$;

revoke execute on function public.tg_code(), public.tg_status(), public.tg_unlink_me() from public, anon;
grant execute on function public.tg_code(), public.tg_status(), public.tg_unlink_me() to authenticated;

-- ---------- для функции бота (только ключ сервера) ----------

create or replace function public.tg_cron_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_secret is not null and p_secret = (select value from private.settings where key = 'tg_cron')
$$;

create or replace function public.tg_set_bot(p_secret text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.tg_cron_ok(p_secret) or p_name !~ '^[A-Za-z0-9_]{5,32}$' then raise exception 'not allowed'; end if;
  insert into private.settings (key, value) values ('tg_bot', p_name) on conflict (key) do update set value = excluded.value;
end $$;

-- Кто пишет боту: роль, имя, язык. null, если чат не привязан.
create or replace function public.tg_user(p_chat bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', p.role, 'name', p.name, 'kk', private.tg_kk(p.id))
  from private.tg_links l join public.profiles p on p.id = l.user_id where l.chat_id = p_chat
$$;

-- Привязка по коду. Тот же чат у другого аккаунта отвязывается.
create or replace function public.tg_link(p_code text, p_chat bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select user_id into u from private.tg_links where code = p_code and code_until > now();
  if u is null then return null; end if;
  delete from private.tg_links where chat_id = p_chat and user_id <> u;
  update private.tg_links set chat_id = p_chat, linked_at = now(), code = null, code_until = null where user_id = u;
  return public.tg_user(p_chat);
end $$;

create or replace function public.tg_unlink(p_chat bigint) returns void
language sql security definer set search_path = '' as $$
  delete from private.tg_links where chat_id = p_chat
$$;

-- «Мои задания».
create or replace function public.tg_my(p_chat bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid; r text; today date := public.today_kz();
begin
  select l.user_id, p.role into u, r from private.tg_links l join public.profiles p on p.id = l.user_id where l.chat_id = p_chat;
  if u is null then return null; end if;
  if r = 'student' then
    return jsonb_build_object('role', r,
      'subs', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('title', t.title, 'co', t.co, 'dl', t.dl, 'at', s.created_at,
          'score', s.score, 'winner', s.winner, 'reward', s.reward, 'outcome', t.outcome, 'closed', t.closed) x
        from public.submissions s join public.tasks t on t.id = s.task_id
        where s.student_id = u order by s.created_at desc limit 10) q), '[]'::jsonb),
      'roles', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'project', j.title, 'dl', t.dl,
          'ready', j.ready_at is not null, 'sent', exists (select 1 from public.submissions s where s.task_id = t.id and s.student_id = u)))
        from private.members m join public.tasks t on t.id = m.task_id join public.projects j on j.id = m.project_id
        where m.student_id = u and m.off_at is null and j.closed_at is null), '[]'::jsonb));
  end if;
  return jsonb_build_object('role', r,
    'tasks', coalesce((select jsonb_agg(x order by x->>'dl') from (
      select jsonb_build_object('title', t.title, 'dl', t.dl, 'closed', t.closed, 'outcome', t.outcome,
        'n', (select count(*) from public.submissions s where s.task_id = t.id),
        'todo', (select count(*) from public.submissions s where s.task_id = t.id and s.evaluated_at is null),
        'late', t.dl < today and t.outcome is null) x
      from public.tasks t where t.org_id = u and (t.outcome is null or t.updated_at > now() - interval '14 days')
      order by t.dl limit 15) q), '[]'::jsonb));
end $$;

-- «Что сделать» для компании.
create or replace function public.tg_todo(p_chat bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid; today date := public.today_kz();
begin
  select l.user_id into u from private.tg_links l join public.profiles p on p.id = l.user_id
  where l.chat_id = p_chat and p.role = 'company';
  if u is null then return null; end if;
  return jsonb_build_object(
    'review', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'n', q.n)) from public.tasks t
      join (select task_id, count(*) n from public.submissions where evaluated_at is null group by task_id) q on q.task_id = t.id
      where t.org_id = u and t.outcome is null), '[]'::jsonb),
    'decide', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'by', public.decide_by(t))) from public.tasks t
      where t.org_id = u and t.outcome is null and t.dl < today
        and exists (select 1 from public.submissions s where s.task_id = t.id)), '[]'::jsonb));
end $$;

-- Подходящие открытые задания для студента: по его интересам, без уже сданных.
create or replace function public.tg_match(p_chat bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid; dirs text[]; today date := public.today_kz();
begin
  select l.user_id into u from private.tg_links l join public.profiles p on p.id = l.user_id
  where l.chat_id = p_chat and p.role = 'student';
  if u is null then return null; end if;
  select interests into dirs from private.prefs where user_id = u;
  return jsonb_build_object('dirs', coalesce(to_jsonb(dirs), '[]'::jsonb), 'tasks', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('title', t.title, 'co', t.co, 'dl', t.dl, 'dir', private.tg_dir(t), 'rw', t.rw, 'amt', t.amt) x
    from public.tasks t
    where not t.closed and t.review = 'approved' and t.project_id is null and t.dl >= today and t.outcome is null
      and (coalesce(cardinality(dirs), 0) = 0 or private.tg_dir(t) = any (dirs))
      and not exists (select 1 from public.submissions s where s.task_id = t.id and s.student_id = u)
    order by t.created_at desc limit 5) q), '[]'::jsonb));
end $$;

-- Уведомления, которые пора отправить. Отмечает их отправленными. Только события после привязки.
create or replace function public.tg_due(p_secret text) returns table (chat bigint, msg text)
language plpgsql security definer set search_path = '' as $$
declare today date := public.today_kz();
begin
  if not public.tg_cron_ok(p_secret) then raise exception 'not allowed'; end if;
  return query
  with ev as (
    -- студенту: оценка
    select l.user_id u, l.chat_id c, 'eval' k, s.id ref,
      case when private.tg_kk(l.user_id)
        then format('Компания «%s» сіздің «%s» тапсырмасы бойынша шешіміңізді бағалады: %s / 5. Пікір сайттағы кабинетте.', t.co, t.title, s.score)
        else format('Компания «%s» оценила ваше решение по заданию «%s»: %s из 5. Отзыв в кабинете на сайте.', t.co, t.title, s.score) end m
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.evaluated_at > l.linked_at
    union all
    -- студенту: победа
    select l.user_id, l.chat_id, 'win', s.id,
      case when private.tg_kk(l.user_id)
        then format('Құттықтаймыз! «%s» тапсырмасында сіз жеңдіңіз. «%s» компаниясы марапат туралы хабарласады.', t.title, t.co)
        else format('Поздравляем! Вы победили в задании «%s». Компания «%s» свяжется с вами насчёт награды.', t.title, t.co) end
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.winner and s.won_at > l.linked_at
    union all
    -- студенту: команда собрана
    select l.user_id, l.chat_id, 'team', m.task_id,
      case when private.tg_kk(l.user_id)
        then format('«%s» жобасының командасы жиналды. Сіздің рөліңіз: «%s», мерзімі %s.', j.title, t.title, private.tg_date(t.dl, true))
        else format('Команда проекта «%s» собрана. Ваша роль: «%s», срок до %s.', j.title, t.title, private.tg_date(t.dl, false)) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at > l.linked_at
    union all
    -- студенту: завтра срок по роли, решение ещё не сдано
    select l.user_id, l.chat_id, 'role_dl', m.task_id,
      case when private.tg_kk(l.user_id)
        then format('Ертең «%s» рөлі бойынша мерзім аяқталады (%s жобасы). Шешімді сайтта тапсыруды ұмытпаңыз.', t.title, j.title)
        else format('Завтра заканчивается срок по роли «%s» (проект «%s»). Не забудьте сдать решение на сайте.', t.title, j.title) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at is not null and j.closed_at is null and t.dl = today + 1
      and not exists (select 1 from public.submissions s where s.task_id = t.id and s.student_id = l.user_id)
    union all
    -- студенту: новое задание по его интересам
    select l.user_id, l.chat_id, 'new', t.id,
      case when private.tg_kk(l.user_id)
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
      case when private.tg_kk(l.user_id)
        then format('«%s» тапсырмасы бойынша жаңа шешім келді. Оны сайттағы кабинетте бағалаңыз.', t.title)
        else format('Новое решение по заданию «%s». Оценить его можно в кабинете на сайте.', t.title) end
    from private.tg_links l join public.tasks t on t.org_id = l.user_id join public.submissions s on s.task_id = t.id
    where l.chat_id is not null and s.created_at > l.linked_at
    union all
    -- компании: срок вышел, пора подвести итог
    select l.user_id, l.chat_id, 'decide', t.id,
      case when private.tg_kk(l.user_id)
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

revoke execute on function public.tg_cron_ok(text), public.tg_set_bot(text, text), public.tg_user(bigint), public.tg_link(text, bigint),
  public.tg_unlink(bigint), public.tg_my(bigint), public.tg_todo(bigint), public.tg_match(bigint), public.tg_due(text)
  from public, anon, authenticated;
grant execute on function public.tg_cron_ok(text), public.tg_set_bot(text, text), public.tg_user(bigint), public.tg_link(text, bigint),
  public.tg_unlink(bigint), public.tg_my(bigint), public.tg_todo(bigint), public.tg_match(bigint), public.tg_due(text)
  to service_role;
revoke execute on function private.tg_kk(uuid), private.tg_dir(public.tasks), private.tg_date(date, boolean) from public, anon, authenticated;

commit;
