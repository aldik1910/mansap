-- Mansap: база данных в Supabase.
-- Как запустить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен только на пустой базе (файл создаёт таблицы с нуля).
--
-- Кто что может (проверяет сама база, а не сайт):
--   гость       — видит задания и публичные портфолио;
--   студент     — сдаёт решения на открытые задания (одно на задание), видит только свои решения;
--   организация — сразу после регистрации размещает задания (approved = false блокирует её), видит и оценивает решения на свои задания,
--                 видит имена студентов, приславших ей решения. Почты студентов не видит никто.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Служебные настройки, недоступны с сайта: секрет для писем и почта администратора.
create table private.settings (key text primary key, value text not null);

-- Сегодняшняя дата по времени Казахстана (UTC+5).
create or replace function public.today_kz() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Aqtobe')::date $$;

-- ---------- профили ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'company')),
  name text not null check (char_length(name) between 1 and 120),
  study text check (study is null or char_length(study) <= 200),
  approved boolean not null default true,
  consent_at timestamptz,
  consent_version text,
  notified_admin_at timestamptz,
  created_at timestamptz not null default now()
);
comment on column public.profiles.approved is 'Для организаций: true — может размещать задания (по умолчанию), false — заблокирована';

-- Профиль создаётся сам при регистрации, из данных формы.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := case when m ->> 'role' = 'company' then 'company' else 'student' end;
begin
  insert into public.profiles (id, role, name, study, consent_at, consent_version)
  values (
    new.id, r,
    left(coalesce(nullif(trim(m ->> 'name'), ''), 'Без имени'), 120),
    case when r = 'student' then left(nullif(trim(m ->> 'study'), ''), 200) end,
    case when m ->> 'consent_at' ~ '^\d{4}-\d{2}-\d{2}T' then (m ->> 'consent_at')::timestamptz end,
    left(m ->> 'consent_version', 40)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------- задания ----------
-- Чек-лист задания «с чистого листа»: 2–8 непустых пунктов до 200 символов.
create or replace function public.criteria_ok(c text[]) returns boolean
language sql immutable set search_path = '' as $$
  select c is not null and cardinality(c) between 2 and 8
     and not exists (select 1 from unnest(c) x where x is null or char_length(trim(x)) not between 1 and 200)
$$;
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  org_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  co text not null check (char_length(co) between 1 and 120),
  title text not null check (char_length(title) between 1 and 120),
  tpl text not null check (tpl in ('smm', 'logo', 'site', 'table', 'text', 'photo', 'own')),
  about text not null check (char_length(about) between 1 and 2000),
  dl date not null,
  rw text not null default 'review' check (rw in ('money', 'intern', 'review')),
  amt integer not null default 0 check (amt between 0 and 10000000),
  closed boolean not null default false,
  -- Только для заданий «с чистого листа» (tpl = 'own'): направление, результат и свой чек-лист.
  dir text,
  res text,
  criteria text[],
  constraint tasks_own_check check (
    case when tpl = 'own' then
      coalesce(dir in ('SMM', 'Дизайн', 'Сайт', 'Таблицы', 'Тексты', 'Фото', 'Другое'), false)
      and coalesce(char_length(trim(res)) between 1 and 500, false)
      and public.criteria_ok(criteria)
    else dir is null and res is null and criteria is null end)
);
create index on public.tasks (org_id);

-- ---------- решения ----------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('link', 'text')),
  content text not null check (char_length(content) between 1 and 5000),
  checks smallint[],
  score numeric(2, 1),
  feedback text check (feedback is null or char_length(feedback) <= 2000),
  winner boolean not null default false,
  evaluated_at timestamptz,
  notified_org_at timestamptz,
  notified_student_at timestamptz,
  unique (task_id, student_id),
  check (kind <> 'link' or content ~* '^https?://')
);
create index on public.submissions (student_id);

-- Оценку считает база: доля отмеченных пунктов чек-листа, по 5-балльной шкале.
create or replace function public.score_submission() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.checks is null or cardinality(new.checks) = 0 or cardinality(new.checks) > 10
     or coalesce(trim(new.feedback), '') = '' then
    raise exception 'bad data';
  end if;
  -- Своё задание: отметок столько же, сколько пунктов в чек-листе.
  if exists (select 1 from public.tasks t where t.id = new.task_id and t.tpl = 'own'
             and cardinality(t.criteria) <> cardinality(new.checks)) then
    raise exception 'bad data';
  end if;
  new.checks := array(select case when x = 1 then 1 else 0 end from unnest(new.checks) x)::smallint[];
  new.score := round((select sum(x) from unnest(new.checks) x)::numeric / cardinality(new.checks) * 5, 1);
  new.evaluated_at := now();
  return new;
end $$;
create trigger score_on_evaluate before update of checks, feedback, winner on public.submissions
  for each row execute procedure public.score_submission();

-- ---------- вспомогательные проверки для правил доступа ----------
create or replace function public.is_approved_company() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'company' and p.approved)
$$;
create or replace function public.is_student() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
$$;
create or replace function public.owns_task(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and x.org_id = (select auth.uid()))
$$;
create or replace function public.task_open(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and not x.closed and x.dl >= public.today_kz())
$$;
create or replace function public.applied_to_me(st uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.submissions s join public.tasks t on t.id = s.task_id
                 where s.student_id = st and t.org_id = (select auth.uid()))
$$;

-- ---------- права доступа ----------
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;

revoke all on public.profiles, public.tasks, public.submissions from anon, authenticated;
grant select on public.tasks to anon, authenticated;
grant insert (co, title, tpl, about, dl, rw, amt, dir, res, criteria) on public.tasks to authenticated;
grant select on public.profiles to authenticated;
grant select on public.submissions to authenticated;
grant insert (task_id, kind, content) on public.submissions to authenticated;
grant update (checks, feedback, winner) on public.submissions to authenticated;

create policy "задания видны всем" on public.tasks for select to anon, authenticated using (true);
create policy "задания размещает проверенная организация" on public.tasks for insert to authenticated
  with check (org_id = (select auth.uid()) and public.is_approved_company() and dl >= public.today_kz());

create policy "свой профиль" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "организация видит своих участников" on public.profiles for select to authenticated
  using (role = 'student' and public.applied_to_me(id));

create policy "студент видит свои решения" on public.submissions for select to authenticated
  using (student_id = (select auth.uid()));
create policy "организация видит решения на свои задания" on public.submissions for select to authenticated
  using (public.owns_task(task_id));
create policy "студент сдаёт решение на открытое задание" on public.submissions for insert to authenticated
  with check (student_id = (select auth.uid()) and public.is_student() and public.task_open(task_id));
create policy "организация оценивает решения на свои задания" on public.submissions for update to authenticated
  using (public.owns_task(task_id)) with check (public.owns_task(task_id));

-- ---------- открытые функции для сайта ----------
-- Число решений по каждому заданию (без самих решений).
create or replace function public.task_counts() returns table (task_id uuid, n bigint)
language sql stable security definer set search_path = '' as $$
  select s.task_id, count(*) from public.submissions s group by s.task_id
$$;

-- Публичное портфолио по ссылке: имя, место учёбы и оценённые работы. Без почты.
create or replace function public.public_portfolio(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'student', jsonb_build_object('name', p.name, 'study', coalesce(p.study, '')),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'at', to_char(s.created_at at time zone 'Asia/Aqtobe', 'YYYY-MM-DD'), 'kind', s.kind, 'content', s.content,
        'ev', jsonb_build_object('c', s.checks, 'txt', s.feedback, 'win', s.winner),
        'task', jsonb_build_object('title', t.title, 'tpl', t.tpl, 'co', t.co, 'dir', t.dir)) order by s.evaluated_at desc)
      from public.submissions s join public.tasks t on t.id = s.task_id
      where s.student_id = p.id and s.evaluated_at is not null), '[]'::jsonb))
  from public.profiles p where p.id = p_id and p.role = 'student'
$$;

-- Письмо для скрипта Google: кому и что отправить. Вызывается только скриптом (он знает секрет)
-- от имени пользователя, который совершил действие. Каждое письмо отдаётся один раз.
create or replace function public.notify_payload(p_secret text, p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  site text := 'https://aldik1910.github.io/mansap/';
  s public.submissions; t public.tasks; st public.profiles; p public.profiles;
  addr text;
begin
  if me is null or p_secret is null
     or p_secret is distinct from (select value from private.settings where key = 'notify_secret') then
    raise exception 'not allowed';
  end if;

  if p_kind = 'submitted' then
    update public.submissions set notified_org_at = now()
      where id = p_id and student_id = me and notified_org_at is null returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = t.org_id;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: новое решение по заданию «' || t.title || '»',
      'body', 'Здравствуйте!' || E'\n\n' || st.name || ' отправил(а) решение по заданию «' || t.title || '».' || E'\n\n'
        || 'Решение:' || E'\n' || s.content || E'\n\n' || 'Оценить решение: ' || site || '#cabinet' || E'\n\nMansap');

  elsif p_kind = 'evaluated' then
    update public.submissions x set notified_student_at = now()
      where x.id = p_id and x.evaluated_at is not null
        and (x.notified_student_at is null or x.notified_student_at < x.evaluated_at)
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» оценили вашу работу',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' оценили ваше решение по заданию «' || t.title || '»: '
        || s.score || ' из 5.' || case when s.winner then E'\nВаше решение выбрали победителем!' else '' end
        || E'\n\nОтзыв:\n' || s.feedback || E'\n\n' || 'Работа уже в вашем портфолио: ' || site || '#p/' || st.id
        || E'\nЭту ссылку можно приложить к резюме.\n\nMansap');

  elsif p_kind = 'new_org' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.profiles set notified_admin_at = now()
      where id = me and role = 'company' and notified_admin_at is null returning * into p;
    if p.id is null then return null; end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: зарегистрировалась организация «' || p.name || '»',
      'body', 'Зарегистрировалась организация «' || p.name || '» (' || (select email from auth.users where id = me) || ').'
        || E'\n\nОна уже может размещать задания. Если это фейк, откройте в Supabase таблицу profiles и поставьте approved = false.');
  end if;
  return null;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.today_kz(), public.task_counts(), public.public_portfolio(uuid) to anon, authenticated;
grant execute on function public.is_approved_company(), public.is_student(), public.owns_task(uuid),
  public.task_open(uuid), public.applied_to_me(uuid), public.notify_payload(text, text, uuid), public.criteria_ok(text[]) to authenticated;
