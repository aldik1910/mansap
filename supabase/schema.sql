-- Mansap: база данных в Supabase.
-- Как запустить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен только на пустой базе (файл создаёт таблицы с нуля).
--
-- Кто что может (проверяет сама база, а не сайт):
--   гость       — видит одобренные задания и публичные портфолио;
--   студент     — сдаёт решения на открытые задания (одно на задание), видит только свои решения;
--   организация — размещает задания: первое проверяет админ, после одобрения (verified) следующие публикуются сразу;
--                 approved = false приостанавливает её; видит и оценивает решения на свои задания, выбирает одного победителя,
--                 видит имена студентов, приславших ей решения. Почты студентов не видит никто.
--   контакты    — лежат в private.contacts, компания видит контакт студента, который сдал ей решение (student_contacts)
--                 или победил (winner_contact), если он дал согласие; контакт компании видит только победитель.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Служебные настройки, недоступны с сайта: секрет для писем и почта администратора.
create table private.settings (key text primary key, value text not null);

-- Администраторы (функции админки: supabase/admin.sql).
create table if not exists private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Сегодняшняя дата по времени Казахстана (UTC+5).
create or replace function public.today_kz() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Aqtobe')::date $$;

-- ---------- профили ----------
-- Направления заданий. Список один для базы; на сайте он же в index.html (DG).
create or replace function public.dirs() returns text[]
language sql immutable set search_path = '' as $$
  select array['IT', 'Сайт', 'Приложения', 'Боты и ИИ', 'Игры', 'Тестирование', 'IT-помощь', 'Таблицы', 'Исследования',
    'Дизайн', 'Презентации', 'Фото', 'Видео', 'Анимация', '3D', 'Аудио',
    'SMM', 'Реклама', 'SEO', 'Тексты', 'Переводы']
$$;
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'company')),
  name text not null check (char_length(name) between 1 and 120),
  study text check (study is null or char_length(study) <= 200),
  approved boolean not null default true,
  consent_at timestamptz,
  consent_version text,
  notified_admin_at timestamptz,
  created_at timestamptz not null default now(),
  verified boolean not null default false,
  interests text[],
  constraint profiles_interests_check check (interests is null or interests <@ public.dirs())
);
comment on column public.profiles.interests is 'Отметка опроса: null — ещё не спрашивали, {} — спросили. Сами интересы в private.prefs, компании их не видят';
comment on column public.profiles.verified is 'Для организаций: админ одобрил первое задание, следующие публикуются сразу';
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
  if r = 'student' and m ->> 'contact' ~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$' then
    insert into private.contacts (user_id, contact, share, on_submit, shared_at) values (new.id, m ->> 'contact', true, true, now());
  end if;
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
-- Материалы: до 5 ссылок {label, url}, только https. null у старых заданий, [] значит «материалов нет».
create or replace function public.materials_ok(m jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when m is null then true
    when jsonb_typeof(m) <> 'array' then false
    when jsonb_array_length(m) > 5 then false
    else not exists (select 1 from jsonb_array_elements(m) x where not case
      when jsonb_typeof(x) <> 'object' then false
      else x - 'label' - 'url' = '{}'::jsonb
        and coalesce(jsonb_typeof(x -> 'label') = 'string' and jsonb_typeof(x -> 'url') = 'string', false)
        and char_length(trim(x ->> 'label')) between 1 and 60
        and char_length(x ->> 'url') <= 1000
        and x ->> 'url' ~* '^https://[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?([/?#][^[:space:]<>"'']*)?$' end)
  end
$$;
-- Командный проект. Роли проекта лежат в tasks (project_id): это обычные задания с одним исполнителем.
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  org_id uuid not null references public.profiles (id) on delete cascade,
  co text not null check (char_length(co) between 1 and 120),
  title text not null check (char_length(title) between 1 and 120),
  about text not null check (char_length(about) between 1 and 2000),
  -- Дней на работу со дня сборки и день, до которого ищем людей.
  days integer not null check (days between 3 and 30),
  gather_by date not null,
  ready_at timestamptz,
  closed_at timestamptz,
  notified_ready_at timestamptz
);
create index on public.projects (org_id);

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
      coalesce(dir = 'Другое' or dir = any (public.dirs()), false)
      and coalesce(char_length(trim(res)) between 1 and 500, false)
      and public.criteria_ok(criteria)
    else dir is null and res is null and criteria is null end),
  materials jsonb,
  -- Проверка первого задания новой организации. Меняет только админ (admin_review_task).
  review text not null default 'approved',
  review_note text,
  pending_at timestamptz,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  project_id uuid references public.projects (id) on delete cascade,
  notified_pending_at timestamptz,
  notified_review_at timestamptz,
  -- Итог: winner (выбран победитель) или none (никто не подошёл, причина в outcome_note).
  outcome text,
  outcome_note text,
  constraint tasks_outcome_check check (case when outcome = 'none' then coalesce(char_length(outcome_note) between 10 and 500, false)
    else coalesce(outcome, 'winner') = 'winner' and outcome_note is null end),
  constraint tasks_materials_check check (public.materials_ok(materials)),
  constraint tasks_review_check check (
    review in ('pending', 'approved', 'rejected') and (review_note is null or char_length(review_note) <= 500))
);
create index on public.tasks (org_id);
create index on public.tasks (project_id);

-- ---------- решения ----------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- link: ссылка, text: текст, file: файл (content — имя файла, file — путь в хранилище works).
  kind text not null check (kind in ('link', 'text', 'file')),
  file text,
  content text not null check (char_length(content) between 1 and 5000),
  checks smallint[],
  score numeric(2, 1),
  feedback text check (feedback is null or char_length(feedback) <= 2000),
  winner boolean not null default false,
  evaluated_at timestamptz,
  notified_org_at timestamptz,
  notified_student_at timestamptz,
  -- Награда победителю: waiting (ожидает) → given (компания выдала) → received (студент подтвердил).
  reward text,
  won_at timestamptz,
  given_at timestamptz,
  received_at timestamptz,
  notified_win_at timestamptz,
  notified_reward_at timestamptz,
  constraint submissions_file_check check (
    case when kind = 'file' then coalesce(char_length(content) <= 200
      and file ~ ('^' || student_id || '/' || task_id || '/[0-9a-f-]{36}\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|webp)$'), false)
    else file is null end),
  constraint submissions_reward_check check (
    case when winner then coalesce(reward in ('waiting', 'given', 'received'), false) else reward is null end),
  unique (task_id, student_id),
  check (kind <> 'link' or content ~* '^https?://')
);
create index on public.submissions (student_id);
-- Победитель у задания только один.
create unique index submissions_one_winner on public.submissions (task_id) where winner;

-- Кто занял роль в командном проекте. Таблица закрыта: сайту её отдаёт my_teams().
create table if not exists private.members (
  task_id uuid not null references public.tasks (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  -- Согласие показать контакт компании и участникам этой команды.
  share boolean not null default false,
  joined_at timestamptz not null default now(),
  -- Компания освободила роль: причину видит студент, в этот проект он не вернётся.
  off_at timestamptz,
  off_reason text check (off_reason is null or char_length(off_reason) <= 300),
  notified_ready_at timestamptz,
  notified_off_at timestamptz,
  primary key (task_id, student_id)
);
alter table private.members enable row level security;
revoke all on private.members from public, anon, authenticated;
create unique index if not exists members_one_per_role on private.members (task_id) where off_at is null;
create unique index if not exists members_one_role on private.members (project_id, student_id) where off_at is null;
create index if not exists members_student on private.members (student_id);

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
create trigger score_on_evaluate before update of checks, feedback on public.submissions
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
  select exists (select 1 from public.tasks x where x.id = t and x.review = 'approved' and not x.closed and x.dl >= public.today_kz()
    -- Роль в команде сдаёт только тот, кто её занял, и только после сборки.
    and (x.project_id is null or exists (select 1 from public.projects p join private.members m on m.project_id = p.id
      where p.id = x.project_id and p.ready_at is not null and m.task_id = x.id and m.student_id = (select auth.uid()) and m.off_at is null)))
$$;
create or replace function public.applied_to_me(st uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.submissions s join public.tasks t on t.id = s.task_id
                 where s.student_id = st and t.org_id = (select auth.uid()))
$$;

-- ---------- контакты ----------
-- Схема private недоступна с сайта: контакты отдают только функции ниже.
create table if not exists private.contacts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  contact text not null check (contact ~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$'),
  share boolean not null default false,
  minor boolean not null default false,
  -- Согласие показать контакт компании, которой студент сдал решение (иначе только при победе).
  on_submit boolean not null default false,
  shared_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table private.contacts enable row level security;
revoke all on private.contacts from public, anon, authenticated;

create or replace function public.my_contact() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('contact', c.contact, 'share', c.share, 'on_submit', c.on_submit, 'minor', c.minor)
  from private.contacts c where c.user_id = (select auth.uid())
$$;

-- Контакты студентов, которые сдали решения этой организации: {id студента: контакт}.
create or replace function public.student_contacts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.user_id, c.contact), '{}'::jsonb) from private.contacts c
  where c.share and c.on_submit and public.is_approved_company() and public.applied_to_me(c.user_id)
$$;

-- Пустой контакт удаляет запись: так студент отзывает и контакт, и согласие.
create or replace function public.save_contact(p_contact text, p_share boolean, p_minor boolean, p_on_submit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r text := (select role from public.profiles where id = me);
  c text := nullif(trim(p_contact), '');
  sh boolean := r = 'company' or coalesce(p_share, false);
begin
  if r is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if c is null then
    delete from private.contacts where user_id = me;
    return;
  end if;
  if c !~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$' then raise exception 'bad contact'; end if;
  insert into private.contacts as x (user_id, contact, share, minor, on_submit, shared_at)
  values (me, c, sh, r = 'student' and coalesce(p_minor, false), r = 'student' and sh and coalesce(p_on_submit, false), case when sh then now() end)
  on conflict (user_id) do update set contact = excluded.contact, share = excluded.share, minor = excluded.minor, on_submit = excluded.on_submit,
    shared_at = case when excluded.share then case when x.share then x.shared_at else now() end end, updated_at = now();
  -- «Мне нет 18» отзывает и согласие на ИИ: иначе оно вернулось бы, если убрать контакт.
  if r = 'student' and coalesce(p_minor, false) then update private.prefs set ai_ok_at = null where user_id = me; end if;
end $$;

-- Контакт второй стороны: только организации-владельцу и действующему победителю её задания.
create or replace function public.winner_contact(p_task uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  org uuid; win uuid;
begin
  select t.org_id, s.student_id into org, win
    from public.tasks t join public.submissions s on s.task_id = t.id and s.winner where t.id = p_task;
  if me is null or win is null or me not in (org, win) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if me = org then
    if not public.is_approved_company() then raise exception 'not approved'; end if;
    return jsonb_build_object('contact', (select c.contact from private.contacts c where c.user_id = win and c.share));
  end if;
  return jsonb_build_object('contact', (select c.contact from private.contacts c where c.user_id = org),
    'mine', exists (select 1 from private.contacts c where c.user_id = me and c.share));
end $$;

-- ---------- управление заданием ----------
create or replace function public.has_subs(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.submissions s where s.task_id = t)
$$;

-- ---------- итог задания ----------
-- До какого дня организация подводит итог: 7 дней после срока или досрочного закрытия.
-- Для заданий, которые закончились раньше 25.12.2026 (до появления правила), отсчёт идёт с этой даты.
create or replace function public.decide_by(t public.tasks) returns date
language sql stable set search_path = '' as $$
  select greatest(case when t.closed then least(t.dl, (t.updated_at at time zone 'Asia/Aqtobe')::date) else t.dl end, date '2026-12-25') + 7
$$;
-- Есть ли у организации задание с решениями, по которому она не подвела итог вовремя.
create or replace function public.org_overdue() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.org_id = (select auth.uid()) and t.review = 'approved' and t.outcome is null
    and public.decide_by(t) < public.today_kz() and exists (select 1 from public.submissions s where s.task_id = t.id))
$$;

-- Правила для запросов с сайта. Функции админа и SQL Editor работают от имени владельца базы, их это не касается.
create or replace function public.guard_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.project_id is not null then raise exception 'team task'; end if;
    if public.has_subs(old.id) then raise exception 'has submissions'; end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.materials is null then raise exception 'no materials'; end if;
    if new.rw = 'money' and new.amt < 1000 then raise exception 'bad amount'; end if;
    -- Сначала итог по прошлым заданиям, потом новые.
    if public.org_overdue() then raise exception 'overdue'; end if;
    -- Первое задание новой организации ждёт проверки.
    if exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.verified) then
      new.review := 'approved';
    else
      new.review := 'pending';
      new.pending_at := now();
    end if;
    return new;
  end if;

  if old.closed then raise exception 'task closed'; end if;
  -- Роль в команде: условия не меняются, после сборки можно только продлить срок.
  if old.project_id is not null and (new.closed or new.dl < old.dl
     or (new.co, new.title, new.tpl, new.about, new.rw, new.amt, new.dir, new.res, new.criteria, new.materials)
        is distinct from (old.co, old.title, old.tpl, old.about, old.rw, old.amt, old.dir, old.res, old.criteria, old.materials)
     or not exists (select 1 from public.projects p where p.id = old.project_id and p.ready_at is not null)) then
    raise exception 'team task';
  end if;
  new.updated_at := now();
  if new.closed then
    -- Закрытие ничего другого не меняет.
    if (new.co, new.title, new.tpl, new.about, new.dl, new.rw, new.amt, new.dir, new.res, new.criteria, new.materials)
       is distinct from (old.co, old.title, old.tpl, old.about, old.dl, old.rw, old.amt, old.dir, old.res, old.criteria, old.materials) then
      raise exception 'task closed';
    end if;
    return new;
  end if;
  if not public.is_approved_company() then raise exception 'not approved'; end if;
  if new.materials is null and old.materials is not null then raise exception 'no materials'; end if;
  if new.rw = 'money' and new.amt < 1000 and (new.rw, new.amt) is distinct from (old.rw, old.amt) then raise exception 'bad amount'; end if;
  if new.dl is distinct from old.dl and new.dl < public.today_kz() then raise exception 'bad deadline'; end if;
  if public.has_subs(old.id) then
    if (new.co, new.title, new.tpl, new.about, new.rw, new.amt, new.dir, new.res, new.criteria)
       is distinct from (old.co, old.title, old.tpl, old.about, old.rw, old.amt, old.dir, old.res, old.criteria) then
      raise exception 'has submissions';
    end if;
    if new.dl < old.dl then raise exception 'only extend'; end if;
    if new.dl > old.dl and public.decide_by(old) < public.today_kz() then raise exception 'overdue'; end if;
    if old.materials is not null and not (new.materials @> old.materials
       and jsonb_array_length(new.materials) >= jsonb_array_length(old.materials)) then
      raise exception 'only add materials';
    end if;
  end if;
  -- Отклонённое задание после исправления снова уходит на проверку.
  if old.review = 'rejected' then
    new.review := 'pending';
    new.review_note := null;
    new.pending_at := now();
  end if;
  return new;
end $$;
create trigger guard_task before insert or update or delete on public.tasks
  for each row execute procedure public.guard_task();

-- Решение и правка задания не могут пройти одновременно: сдача ждёт, пока правка закончится.
create or replace function public.guard_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  if (select auth.uid()) is null then return new; end if;
  select * into t from public.tasks where id = new.task_id for share;
  if t.id is null or t.review <> 'approved' or t.closed or t.dl < public.today_kz() then
    raise exception 'task closed';
  end if;
  if t.project_id is not null and not public.task_open(t.id) then raise exception 'not in team'; end if;
  if new.kind = 'file' and not exists (select 1 from storage.objects o where o.bucket_id = 'works' and o.name = new.file) then
    raise exception 'no file';
  end if;
  return new;
end $$;
create trigger guard_submission before insert on public.submissions
  for each row execute procedure public.guard_submission();

-- ---------- победитель и награда ----------
create or replace function public.choose_winner(p_sub uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tid uuid; s public.submissions; w public.submissions;
begin
  select t.id into tid from public.tasks t join public.submissions x on x.task_id = t.id
    where x.id = p_sub and t.org_id = (select auth.uid()) for update of t;
  if tid is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into s from public.submissions where id = p_sub;
  if s.evaluated_at is null then raise exception 'not evaluated'; end if;
  select * into w from public.submissions where task_id = tid and winner;
  if w.id = p_sub then return; end if;
  if w.id is not null then
    if w.reward <> 'waiting' then raise exception 'reward given'; end if;
    update public.submissions set winner = false, reward = null, won_at = null where id = w.id;
  end if;
  update public.submissions set winner = true, reward = 'waiting', won_at = now() where id = p_sub;
  -- Победитель выбран: задание завершено, новые решения не принимаем.
  update public.tasks set closed = true, updated_at = now() where id = tid and not closed;
  update public.tasks set outcome = 'winner', outcome_note = null where id = tid;
end $$;

-- Никто не подошёл: сначала отзыв каждому студенту, затем причина. Причину видят студенты.
create or replace function public.finish_without_winner(p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare r text := trim(coalesce(p_reason, ''));
begin
  perform 1 from public.tasks t where t.id = p_task and t.org_id = (select auth.uid()) for update;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(r) not between 10 and 500 then raise exception 'short reason'; end if;
  if not public.has_subs(p_task) or exists (select 1 from public.submissions where task_id = p_task and winner) then
    raise exception 'bad status';
  end if;
  if exists (select 1 from public.submissions where task_id = p_task and evaluated_at is null) then raise exception 'evaluate all'; end if;
  update public.tasks set updated_at = case when closed then updated_at else now() end, closed = true, outcome = 'none', outcome_note = r where id = p_task;
end $$;

create or replace function public.reward_given(p_sub uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Та же блокировка, что при выборе победителя: смена и выдача не пройдут одновременно.
  perform 1 from public.tasks t join public.submissions x on x.task_id = t.id
    where x.id = p_sub and t.org_id = (select auth.uid()) for update of t;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.submissions set reward = 'given', given_at = now() where id = p_sub and winner and reward = 'waiting';
  if not found then raise exception 'bad status'; end if;
end $$;

-- ---------- команда под проект ----------
-- p: {co, title, about, days, rw, materials, roles: [{title, dir, res, criteria, amt}]}, ролей от 2 до 4.
create or replace function public.create_project(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pid uuid; r jsonb; d integer; m jsonb := p -> 'materials';
begin
  if not public.is_approved_company() then raise exception 'not approved'; end if;
  if not exists (select 1 from public.profiles where id = me and verified) then raise exception 'verify first'; end if;
  if public.org_overdue() then raise exception 'overdue'; end if;
  if jsonb_typeof(p -> 'roles') is distinct from 'array' or jsonb_array_length(p -> 'roles') not between 2 and 4 then raise exception 'bad roles'; end if;
  if jsonb_typeof(m) is distinct from 'array' then raise exception 'no materials'; end if;
  if coalesce(p ->> 'days', '') !~ '^[0-9]{1,2}$' then raise exception 'bad data'; end if;
  d := (p ->> 'days')::integer;
  insert into public.projects (org_id, co, title, about, days, gather_by)
    values (me, trim(p ->> 'co'), trim(p ->> 'title'), trim(p ->> 'about'), d, public.today_kz() + 7) returning id into pid;
  for r in select * from jsonb_array_elements(p -> 'roles') loop
    if jsonb_typeof(r -> 'criteria') is distinct from 'array' or coalesce(r ->> 'amt', '0') !~ '^[0-9]{1,8}$' then raise exception 'bad data'; end if;
    if p ->> 'rw' = 'money' and coalesce(r ->> 'amt', '0')::integer < 1000 then raise exception 'bad amount'; end if;
    -- Время у ролей разное: по нему сайт держит порядок, в котором их описала компания.
    insert into public.tasks (created_at, org_id, project_id, co, title, tpl, about, dl, rw, amt, dir, res, criteria, materials)
      values (clock_timestamp(), me, pid, trim(p ->> 'co'), trim(r ->> 'title'), 'own', trim(p ->> 'about'), public.today_kz() + 7 + d, p ->> 'rw',
        case when p ->> 'rw' = 'money' then coalesce(r ->> 'amt', '0')::integer else 0 end, r ->> 'dir', trim(r ->> 'res'),
        array(select trim(x) from jsonb_array_elements_text(r -> 'criteria') x), m);
  end loop;
  return pid;
end $$;

-- Занять роль. Возвращает true, если команда собрана. Проект блокируется: последнюю роль не займут двое.
create or replace function public.join_role(p_task uuid, p_share boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); j public.projects; t public.tasks; d date := public.today_kz();
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- Свои вступления идут по очереди: иначе два запроса сразу обошли бы лимит в две команды.
  perform 1 from public.profiles where id = me for no key update;
  select p.* into j from public.projects p join public.tasks x on x.project_id = p.id where x.id = p_task for update of p;
  if j.id is null then raise exception 'not found'; end if;
  select * into t from public.tasks where id = p_task;
  if j.closed_at is not null or t.closed or t.review <> 'approved'
     or not exists (select 1 from public.profiles o where o.id = j.org_id and o.approved)
     or j.ready_at is null and exists (select 1 from public.tasks x where x.project_id = j.id and x.closed) then raise exception 'team closed'; end if;
  if exists (select 1 from private.members m where m.project_id = j.id and m.student_id = me and m.off_at is not null) then raise exception 'left team'; end if;
  if exists (select 1 from private.members m where m.project_id = j.id and m.student_id = me) then raise exception 'in team'; end if;
  if exists (select 1 from private.members m where m.task_id = p_task and m.off_at is null) then raise exception 'role taken'; end if;
  if j.gather_by < d then raise exception 'gather over'; end if;
  if (select count(*) from private.members m join public.tasks x on x.id = m.task_id where m.student_id = me and m.off_at is null
      and not x.closed and x.dl >= d and not exists (select 1 from public.submissions s where s.task_id = x.id and s.student_id = me)) >= 2 then
    raise exception 'two teams';
  end if;
  if coalesce(p_share, false) and not exists (select 1 from private.contacts c where c.user_id = me) then raise exception 'bad contact'; end if;
  insert into private.members (task_id, project_id, student_id, share) values (p_task, j.id, me, coalesce(p_share, false));
  if j.ready_at is not null then
    -- Замена: на работу столько же дней, сколько было у всех.
    update public.tasks set dl = greatest(dl, d + j.days), updated_at = now() where id = p_task;
    return true;
  end if;
  if exists (select 1 from public.tasks x where x.project_id = j.id
             and not exists (select 1 from private.members m where m.task_id = x.id and m.off_at is null)) then return false; end if;
  update public.projects set ready_at = now() where id = j.id;
  update public.tasks set dl = d + j.days, updated_at = now() where project_id = j.id;
  return true;
end $$;

-- Выйти можно, пока команда не собрана.
create or replace function public.leave_role(p_task uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.projects;
begin
  select p.* into j from public.projects p join public.tasks x on x.project_id = p.id where x.id = p_task for update of p;
  if j.ready_at is not null then raise exception 'team ready'; end if;
  delete from private.members where task_id = p_task and student_id = (select auth.uid()) and off_at is null;
  if not found then raise exception 'bad status'; end if;
end $$;

-- Согласие показать контакт команде можно дать и отозвать в любой момент.
create or replace function public.team_share(p_task uuid, p_share boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if coalesce(p_share, false) and not exists (select 1 from private.contacts c where c.user_id = me) then raise exception 'bad contact'; end if;
  update private.members set share = coalesce(p_share, false) where task_id = p_task and student_id = me and off_at is null;
  if not found then raise exception 'bad status'; end if;
end $$;

-- Организация освобождает роль пропавшего участника. Сданную работу так убрать нельзя: её нужно оценить.
create or replace function public.free_role(p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.projects; r text := trim(coalesce(p_reason, ''));
begin
  select p.* into j from public.projects p join public.tasks x on x.project_id = p.id
    where x.id = p_task and p.org_id = (select auth.uid()) for update of p;
  if j.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(r) not between 10 and 300 then raise exception 'short reason'; end if;
  -- Сдача работы ждёт эту блокировку.
  perform 1 from public.tasks x where x.id = p_task and not x.closed for update;
  if not found or j.ready_at is null then raise exception 'bad status'; end if;
  if public.has_subs(p_task) then raise exception 'work sent'; end if;
  update private.members set off_at = now(), off_reason = r where task_id = p_task and off_at is null;
  if not found then raise exception 'bad status'; end if;
  update public.projects set gather_by = public.today_kz() + 7 where id = j.id;
end $$;

-- Искать людей ещё 7 дней.
create or replace function public.extend_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.projects;
begin
  select * into j from public.projects where id = p_project and org_id = (select auth.uid()) for update;
  if j.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if j.closed_at is not null or not exists (select 1 from public.tasks x where x.project_id = j.id and not x.closed
     and not exists (select 1 from private.members m where m.task_id = x.id and m.off_at is null)) then raise exception 'bad status'; end if;
  update public.projects set gather_by = public.today_kz() + 7 where id = j.id;
  if j.ready_at is null then update public.tasks set dl = public.today_kz() + 7 + j.days where project_id = j.id; end if;
end $$;

-- До сборки закрывает весь проект, после сборки только роли, на которые никого не нашли.
create or replace function public.close_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.projects;
begin
  select * into j from public.projects where id = p_project and org_id = (select auth.uid()) for update;
  if j.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if j.closed_at is not null then raise exception 'bad status'; end if;
  update public.tasks x set closed = true, updated_at = now() where x.project_id = j.id and not x.closed
    and (j.ready_at is null or not exists (select 1 from private.members m where m.task_id = x.id and m.off_at is null));
  if not found and j.ready_at is not null then raise exception 'bad status'; end if;
  if j.ready_at is null then update public.projects set closed_at = now() where id = j.id; end if;
end $$;

-- Занятые роли, без имён: видно всем в ленте.
create or replace function public.team_taken() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(m.task_id), '[]'::jsonb) from private.members m where m.off_at is null
$$;

-- Команда работает: собрана, и хотя бы одна роль не завершена. Только в это время видны контакты.
create or replace function private.team_on(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p join public.tasks x on x.project_id = p.id
                 where p.id = p_project and p.ready_at is not null and not x.closed)
$$;

-- Мои команды. Организация видит участников своих проектов сразу, участники друг друга после сборки.
create or replace function public.my_teams() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as (select m.project_id from private.members m, me where m.student_id = me.id and m.off_at is null)
  select jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('task', m.task_id, 'project', m.project_id, 'st', m.student_id, 'name', s.name,
        'study', case when p.org_id = me.id then coalesce(s.study, '') else '' end, 'share', m.share,
        'contact', case when m.share and private.team_on(p.id) and (p.org_id <> me.id or public.is_approved_company()) then c.contact end) order by m.joined_at)
      from me, private.members m join public.projects p on p.id = m.project_id join public.profiles s on s.id = m.student_id
        left join private.contacts c on c.user_id = m.student_id
      where m.off_at is null and (m.student_id = me.id or p.org_id = me.id
        or p.ready_at is not null and m.project_id in (select project_id from mine))), '[]'::jsonb),
    'orgs', coalesce((select jsonb_object_agg(p.id, c.contact) from public.projects p join private.contacts c on c.user_id = p.org_id
      where p.id in (select project_id from mine) and private.team_on(p.id)), '{}'::jsonb),
    'off', coalesce((select jsonb_agg(jsonb_build_object('task', m.task_id, 'project', m.project_id, 'reason', m.off_reason))
      from private.members m, me where m.student_id = me.id and m.off_at > now() - interval '30 days'), '[]'::jsonb))
$$;

-- Обращения «Награду не получил» и «Мою работу используют». Организация их не видит.
create table if not exists public.reward_claims (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  -- reward: победитель не получил награду, use: работу используют без победы и награды.
  kind text not null default 'reward' constraint reward_claims_kind_check check (kind in ('reward', 'use')),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.reward_claims enable row level security;
revoke all on public.reward_claims from anon, authenticated;
grant select on public.reward_claims to authenticated;
create policy "студент видит свои обращения" on public.reward_claims for select to authenticated
  using (student_id = (select auth.uid()));

create or replace function public.reward_received(p_sub uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.submissions set reward = 'received', received_at = now()
    where id = p_sub and student_id = (select auth.uid()) and winner and reward = 'given';
  if not found then raise exception 'bad status'; end if;
  update public.reward_claims set resolved_at = now() where submission_id = p_sub and resolved_at is null;
end $$;

create or replace function public.reward_missing(p_sub uuid, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.submissions s where s.id = p_sub and s.student_id = me
                 and s.winner and s.reward in ('waiting', 'given')) then
    raise exception 'bad status';
  end if;
  insert into public.reward_claims as c (submission_id, student_id, comment)
  values (p_sub, me, left(nullif(trim(p_comment), ''), 1000))
  on conflict (submission_id) do update set kind = 'reward', comment = excluded.comment, created_at = now(), resolved_at = null
    where c.resolved_at is not null;
end $$;

-- Студент сообщает, что его работу используют, хотя он не победил.
create or replace function public.use_claim(p_sub uuid, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c text := trim(coalesce(p_comment, ''));
begin
  if not exists (select 1 from public.submissions s where s.id = p_sub and s.student_id = me and not s.winner) then
    raise exception 'bad status';
  end if;
  if char_length(c) not between 10 and 1000 then raise exception 'short reason'; end if;
  insert into public.reward_claims as x (submission_id, student_id, kind, comment) values (p_sub, me, 'use', c)
  on conflict (submission_id) do update set kind = 'use', comment = excluded.comment, created_at = now(), resolved_at = null
    where x.resolved_at is not null;
end $$;

-- Ответы опроса студента. Лежат отдельно от профиля: компании их не видят.
create table if not exists private.prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  goal text check (goal in ('money', 'intern', 'review')),
  level text check (level in ('new', 'some', 'pro')),
  pace text check (pace in ('low', 'mid', 'high')),
  updated_at timestamptz not null default now(),
  -- Когда студент подтвердил, что ему есть 18 и что его сообщения помощнику прочитает ИИ.
  ai_ok_at timestamptz,
  -- Кем студент хочет стать: ключ профессии из career.js.
  career text,
  -- Интересные направления: null — ещё не спрашивали, {} — пропустил опрос.
  interests text[] constraint prefs_interests_check check (interests is null or interests <@ public.dirs())
);
alter table private.prefs enable row level security;

-- Интересы студента: пустой список значит «показывать всё подряд».
create or replace function public.save_interests(p_dirs text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not coalesce(p_dirs, '{}') <@ public.dirs() then raise exception 'bad data'; end if;
  insert into private.prefs as p (user_id, interests)
    values ((select auth.uid()), array(select distinct x from unnest(coalesce(p_dirs, '{}')) x where x is not null order by x))
    on conflict (user_id) do update set interests = excluded.interests, updated_at = now();
  -- Профиль студента видит компания, которой он сдал работу: там остаётся только отметка, что опрос пройден.
  update public.profiles set interests = '{}' where id = (select auth.uid());
end $$;

-- Опрос целиком: направления, цель, опыт, время. Ответ null значит «не выбрал».
create or replace function public.save_survey(p_dirs text[], p_goal text, p_level text, p_pace text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.save_interests(p_dirs);
  insert into private.prefs as p (user_id, goal, level, pace) values ((select auth.uid()), p_goal, p_level, p_pace)
  on conflict (user_id) do update set goal = excluded.goal, level = excluded.level, pace = excluded.pace, updated_at = now();
end $$;
create or replace function public.my_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  -- Строка есть всегда: по полю career сайт понимает, что база знает карту профессии.
  select jsonb_build_object('goal', p.goal, 'level', p.level, 'pace', p.pace, 'ai', p.ai_ok_at is not null, 'career', p.career, 'interests', p.interests)
  from (select (select auth.uid()) as id) me left join private.prefs p on p.user_id = me.id
$$;
-- Карта профессии: ключ из career.js. Пустое значение убирает карту. Компании выбор не видят.
create or replace function public.save_career(p_career text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_career !~ '^[a-z0-9-]{1,24}$' then raise exception 'bad data'; end if;
  insert into private.prefs as p (user_id, career) values ((select auth.uid()), p_career)
  on conflict (user_id) do update set career = excluded.career;
end $$;

-- Проверка задания с ИИ. Лимит: 10 в день на организацию и 90 на весь сайт (бесплатный план Groq).
create table if not exists private.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  n integer not null default 1,
  primary key (user_id, day)
);
alter table private.ai_usage enable row level security;
-- Вызывает скрипт писем от имени организации: без секрета лимит не потратить.
create or replace function public.ai_gate(p_secret text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); d date := public.today_kz();
begin
  if me is null or p_secret is null
     or p_secret is distinct from (select value from private.settings where key = 'notify_secret')
     or not public.is_approved_company() then
    raise exception 'not allowed';
  end if;
  if coalesce((select sum(n) from private.ai_usage where day = d), 0) >= 90
     or coalesce((select n from private.ai_usage where user_id = me and day = d), 0) >= 10 then return 'limit'; end if;
  insert into private.ai_usage as u (user_id, day) values (me, d) on conflict (user_id, day) do update set n = u.n + 1;
  return 'ok';
end $$;

-- Чат-помощник в опросе. Согласие: «мне есть 18, мои сообщения прочитает ИИ». Без него ИИ не отвечает.
create or replace function public.ai_consent(p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); yes boolean := coalesce(p_yes, false);
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  if yes and exists (select 1 from private.contacts c where c.user_id = me and c.minor) then raise exception 'minor'; end if;
  insert into private.prefs as p (user_id, ai_ok_at) values (me, case when yes then now() end)
  on conflict (user_id) do update set ai_ok_at = excluded.ai_ok_at;
end $$;
-- Вызывает скрипт Google от имени студента. Лимит: 12 сообщений в день на студента, 60 на все чаты,
-- чтобы из общих 90 компаниям осталось на проверку заданий.
create or replace function public.ai_chat_gate(p_secret text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); d date := public.today_kz();
begin
  if me is null or p_secret is null
     or p_secret is distinct from (select value from private.settings where key = 'notify_secret')
     or not public.is_student()
     or not exists (select 1 from private.prefs p where p.user_id = me and p.ai_ok_at is not null)
     or exists (select 1 from private.contacts c where c.user_id = me and c.minor) then
    raise exception 'not allowed';
  end if;
  if coalesce((select sum(n) from private.ai_usage where day = d), 0) >= 90
     or coalesce((select sum(u.n) from private.ai_usage u join public.profiles p on p.id = u.user_id where u.day = d and p.role = 'student'), 0) >= 60
     or coalesce((select n from private.ai_usage where user_id = me and day = d), 0) >= 12 then return 'limit'; end if;
  insert into private.ai_usage as u (user_id, day) values (me, d) on conflict (user_id, day) do update set n = u.n + 1;
  return 'ok';
end $$;

-- ---------- права доступа ----------
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;
alter table public.projects enable row level security;

revoke all on public.profiles, public.tasks, public.submissions, public.projects from anon, authenticated;
grant select on public.projects to anon, authenticated;
grant select on public.tasks to anon, authenticated;
grant insert (co, title, tpl, about, dl, rw, amt, dir, res, criteria, materials) on public.tasks to authenticated;
grant update (co, title, tpl, about, dl, rw, amt, dir, res, criteria, materials, closed) on public.tasks to authenticated;
grant delete on public.tasks to authenticated;
grant select on public.profiles to authenticated;
grant select on public.submissions to authenticated;
grant insert (task_id, kind, content, file) on public.submissions to authenticated;
grant update (checks, feedback) on public.submissions to authenticated;

create policy "одобренные задания видны всем, свои — организации" on public.tasks for select to anon, authenticated
  using (review = 'approved' or org_id = (select auth.uid()));
-- Проекты видны всем. Менять их можно только функциями ниже: прав на запись нет.
create policy "проекты видны всем" on public.projects for select to anon, authenticated using (true);
create policy "организация меняет свои задания" on public.tasks for update to authenticated
  using (org_id = (select auth.uid())) with check (org_id = (select auth.uid()));
create policy "организация удаляет свои задания" on public.tasks for delete to authenticated
  using (org_id = (select auth.uid()));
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

-- ---------- файлы решений ----------
-- Хранилище: до 10 МБ, только документы и картинки. Файл открывается по ссылке со случайным именем,
-- списка файлов посторонним хранилище не отдаёт.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('works', 'works', true, 10485760, array[
  'application/pdf', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Загружать может только студент, в свою папку открытого задания, пока решение не сдано, не больше 5 попыток.
create or replace function public.can_upload_work(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_name ~ ('^' || (select auth.uid()) || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|webp)$')
    and public.is_student()
    and exists (select 1 from public.tasks t where t.id::text = split_part(p_name, '/', 2) and public.task_open(t.id))
    and not exists (select 1 from public.submissions s where s.student_id = (select auth.uid()) and s.task_id::text = split_part(p_name, '/', 2))
    and (select count(*) from storage.objects o where o.bucket_id = 'works'
         and o.name like (select auth.uid()) || '/' || split_part(p_name, '/', 2) || '/%') < 5, false)
$$;
drop policy if exists "студент загружает файл решения" on storage.objects;
create policy "студент загружает файл решения" on storage.objects for insert to authenticated
  with check (bucket_id = 'works' and public.can_upload_work(name));
drop policy if exists "студент видит свои файлы" on storage.objects;
create policy "студент видит свои файлы" on storage.objects for select to authenticated
  using (bucket_id = 'works' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Сданный файл удалить нельзя, несданный можно.
drop policy if exists "студент убирает несданный файл" on storage.objects;
create policy "студент убирает несданный файл" on storage.objects for delete to authenticated
  using (bucket_id = 'works' and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.submissions s where s.file = objects.name));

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
        'id', s.id, 'at', to_char(s.created_at at time zone 'Asia/Aqtobe', 'YYYY-MM-DD'), 'kind', s.kind, 'content', s.content, 'file', s.file,
        'ev', jsonb_build_object('c', s.checks, 'txt', s.feedback, 'win', s.winner),
        'task', jsonb_build_object('title', t.title, 'tpl', t.tpl, 'co', t.co, 'dir', t.dir, 'team', t.project_id is not null)) order by s.evaluated_at desc)
      from public.submissions s join public.tasks t on t.id = s.task_id
      where s.student_id = p.id and s.evaluated_at is not null), '[]'::jsonb))
  from public.profiles p where p.id = p_id and p.role = 'student'
$$;

-- Письмо для скрипта Google: кому и что отправить. Вызывается только скриптом (он знает секрет)
-- от имени пользователя, который совершил действие. Каждое письмо отдаётся один раз.
-- Письма идут на языке получателя. Сайт запоминает его в данных входа (user_metadata.lang).
create or replace function private.mail_kk(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where email = p_email and raw_user_meta_data ->> 'lang' = 'kk')
$$;
revoke execute on function private.mail_kk(text) from public, anon, authenticated;

create or replace function public.notify_payload(p_secret text, p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  site text := 'https://aldik1910.github.io/mansap/';
  s public.submissions; t public.tasks; st public.profiles; p public.profiles; j public.projects;
  addr text; who uuid; why text;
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
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.title || '» тапсырмасына жаңа шешім келді',
      'body', 'Сәлеметсіз бе!' || E'\n\n' || st.name || ' «' || t.title || '» тапсырмасына шешім жіберді.' || E'\n\n' || 'Шешім:' || E'\n' || s.content || E'\n\n' || 'Шешімді бағалау: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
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
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» жұмысыңызды бағалады',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» «' || t.title || '» тапсырмасына берген шешіміңізді бағалады: ' || s.score || ' (5-тен).' || E'\n\nПікір:\n' || s.feedback || E'\n\n' || 'Жұмыс портфолиоңызға қосылды: ' || site || '#p/' || st.id || E'\nБұл сілтемені түйіндемеге тіркеуге болады.\n\nMansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» оценили вашу работу',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' оценили ваше решение по заданию «' || t.title || '»: '
        || s.score || ' из 5.'
        || E'\n\nОтзыв:\n' || s.feedback || E'\n\n' || 'Работа уже в вашем портфолио: ' || site || '#p/' || st.id
        || E'\nЭту ссылку можно приложить к резюме.\n\nMansap');

  -- Победитель выбран: одно письмо на решение, даже если выбор меняли туда и обратно.
  elsif p_kind = 'winner' then
    update public.submissions x set notified_win_at = now()
      where x.id = p_id and x.winner and x.notified_win_at is null
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', case when t.project_id is null then 'Mansap: сіз жеңдіңіз, «' else 'Mansap: жұмысыңыз қабылданды, «' end || t.title || '»',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» ' || case when t.project_id is null then 'сіздің шешіміңізді үздік деп таңдады' else 'командалық жобадағы сіздің бөлігіңізді қабылдады' end || '. Сыйақы: ' || case t.rw when 'money' then t.amt || ' теңге' when 'intern' then 'тағылымдама' else 'пікір және кейс' end || '.' || E'\n\n' || case when exists (select 1 from private.contacts c where c.user_id = st.id and c.share) then 'Компания сіздің байланысыңызды қазірдің өзінде көріп тұр.' else 'Компания сізбен хабарласа алуы үшін оған байланысыңызды ашыңыз.' end || E'\nКомпанияның байланысы және сыйақы мәртебесі: ' || site || '#portfolio' || E'\n\nСыйақыны компания береді. Mansap ақша қабылдамайды және аудармайды.\n\nMansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', case when t.project_id is null then 'Mansap: вы победили в задании «' else 'Mansap: вашу работу приняли, «' end || t.title || '»',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || case when t.project_id is null then ' выбрали ваше решение лучшим' else ' приняли вашу часть командного проекта' end || '. Награда: '
        || case t.rw when 'money' then t.amt || ' тенге' when 'intern' then 'стажировка' else 'отзыв и кейс' end || '.' || E'\n\n'
        || case when exists (select 1 from private.contacts c where c.user_id = st.id and c.share)
             then 'Компания уже видит ваш контакт.'
             else 'Откройте компании свой контакт, чтобы она могла с вами связаться.' end
        || E'\nКонтакт компании и статус награды: ' || site || '#portfolio'
        || E'\n\nНаграду выдаёт компания. Mansap деньги не принимает и не переводит.\n\nMansap');

  elsif p_kind = 'reward' then
    update public.submissions x set notified_reward_at = now()
      where x.id = p_id and x.winner and x.reward = 'given' and x.notified_reward_at is null
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» сыйақы бергенін белгіледі',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» «' || t.title || '» тапсырмасы үшін сыйақы бергенін белгіледі.' || E'\n\n' || 'Алдыңыз ба? Растаңыз. Алмасаңыз, «Сыйақыны алмадым» түймесін басыңыз, біз анықтаймыз: ' || site || '#portfolio' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» отметили, что выдали награду',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' отметили, что выдали награду за задание «' || t.title || '».'
        || E'\n\nПолучили? Подтвердите. Не получили? Нажмите «Награду не получил», и мы разберёмся: ' || site || '#portfolio'
        || E'\n\nMansap');

  -- Команда собрана: письмо участнику (p_id роль). Просит компания или участник этой команды.
  elsif p_kind = 'team' then
    update private.members m set notified_ready_at = now()
      from public.projects pj
      where m.task_id = p_id and m.off_at is null and m.notified_ready_at is null and pj.id = m.project_id and pj.ready_at is not null
        and (pj.org_id = me or exists (select 1 from private.members y where y.project_id = pj.id and y.student_id = me and y.off_at is null))
      returning m.student_id into who;
    if who is null then return null; end if;
    select * into t from public.tasks where id = p_id;
    select * into j from public.projects where id = t.project_id;
    select * into st from public.profiles where id = who;
    select email into addr from auth.users where id = who;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда жиналды, «' || j.title || '»',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || j.title || '» жобасының (' || t.co || ') командасы жиналды, жұмысты бастауға болады.' || E'\n\n' || 'Сіздің рөліңіз: ' || t.title || E'\nТапсыру мерзімі: ' || to_char(t.dl, 'DD.MM.YYYY') || E'\n\n' || 'Қатысушылар және сіздің жұмыс бөлігіңіз: ' || site || '#portfolio' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда собрана, «' || j.title || '»',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || 'Команда проекта «' || j.title || '» (' || t.co || ') собрана, можно начинать.'
        || E'\n\nВаша роль: ' || t.title || E'\nСдать до: ' || to_char(t.dl, 'DD.MM.YYYY')
        || E'\n\nУчастники и ваша часть работы: ' || site || '#portfolio' || E'\n\nMansap');

  -- Команда собрана: письмо организации (p_id проект).
  elsif p_kind = 'team_org' then
    update public.projects pj set notified_ready_at = now()
      where pj.id = p_id and pj.ready_at is not null and pj.notified_ready_at is null
        and exists (select 1 from private.members y where y.project_id = pj.id and y.student_id = me and y.off_at is null)
      returning * into j;
    if j.id is null then return null; end if;
    select email into addr from auth.users where id = j.org_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда жиналды, «' || j.title || '»',
      'body', 'Сәлеметсіз бе!' || E'\n\n' || '«' || j.title || '» жобасының барлық рөлі алынды, команда жұмысқа кірісті. Жұмысқа берілген күн: ' || j.days || '.' || E'\n\n' || 'Қатысушылар және олардың жұмыстары: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда собрана, «' || j.title || '»',
      'body', 'Здравствуйте!' || E'\n\n' || 'Все роли в проекте «' || j.title || '» заняты, команда начинает работу. Дней на работу: ' || j.days || '.'
        || E'\n\nУчастники и их работы: ' || site || '#cabinet' || E'\n\nMansap');

  -- Организация освободила роль: письмо студенту (p_id роль).
  elsif p_kind = 'team_off' then
    update private.members m set notified_off_at = now()
      from public.projects pj
      where m.task_id = p_id and m.off_at is not null and m.notified_off_at is null and pj.id = m.project_id and pj.org_id = me
        and m.off_at = (select max(y.off_at) from private.members y where y.task_id = p_id)
      returning m.student_id, m.off_reason into who, why;
    if who is null then return null; end if;
    select * into t from public.tasks where id = p_id;
    select * into st from public.profiles where id = who;
    select email into addr from auth.users where id = who;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.title || '» рөліңіз босатылды',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» командалық жобадағы «' || t.title || '» рөліңізді босатты.' || E'\n\n' || 'Себебі: ' || why || E'\n\n' || 'Басқа тапсырмалар мен командалар: ' || site || '#tasks' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: ваша роль «' || t.title || '» освобождена',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' освободили вашу роль «' || t.title || '» в командном проекте.'
        || E'\n\nПричина: ' || why || E'\n\nДругие задания и команды: ' || site || '#tasks' || E'\n\nMansap');

  -- Задание одобрено или отклонено: письмо организации отправляет админ.
  elsif p_kind = 'review' then
    if not exists (select 1 from private.admins a where a.user_id = me) then return null; end if;
    update public.tasks x set notified_review_at = now()
      where x.id = p_id and x.review in ('approved', 'rejected') and x.reviewed_at is not null
        and (x.notified_review_at is null or x.notified_review_at < x.reviewed_at)
      returning * into t;
    if t.id is null then return null; end if;
    select email into addr from auth.users where id = t.org_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', case when t.review = 'approved' then 'Mansap: «' || t.title || '» тапсырмасы жарияланды' else 'Mansap: «' || t.title || '» тапсырмасын түзету керек' end,
      'body', 'Сәлеметсіз бе!' || E'\n\n' || case when t.review = 'approved' then 'Біз «' || t.title || '» тапсырмасын тексердік, студенттер оны таспада көріп тұр. Келесі тапсырмалар бірден жарияланады.' else 'Біз «' || t.title || '» тапсырмасын тексердік, әзірге оны жариялай алмаймыз.' || E'\n\n' || 'Себебі: ' || coalesce(t.review_note, '') || E'\n\n' || 'Тапсырманы түзетіп, қайта жіберіңіз.' end || E'\n\n' || 'Тапсырмаларыңыз: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', case when t.review = 'approved' then 'Mansap: задание «' || t.title || '» опубликовано'
                      else 'Mansap: задание «' || t.title || '» нужно исправить' end,
      'body', 'Здравствуйте!' || E'\n\n' || case when t.review = 'approved'
          then 'Мы проверили задание «' || t.title || '», студенты уже видят его в ленте. Следующие задания будут публиковаться сразу.'
          else 'Мы проверили задание «' || t.title || '» и пока не можем его опубликовать.' || E'\n\nПричина: ' || coalesce(t.review_note, '')
            || E'\n\nИсправьте задание и отправьте его снова.' end
        || E'\n\nВаши задания: ' || site || '#cabinet' || E'\n\nMansap');

  -- Задание ждёт проверки: письмо админу.
  elsif p_kind = 'pending' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.tasks x set notified_pending_at = now()
      where x.id = p_id and x.org_id = me and x.review = 'pending'
        and (x.notified_pending_at is null or x.notified_pending_at < x.pending_at)
      returning * into t;
    if t.id is null then return null; end if;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: тапсырма тексеруде «' || t.title || '»',
      'body', '«' || t.co || '» ұйымы (' || (select email from auth.users where id = me) || ') тапсырманы тексеруге жіберді: «' || t.title || '».' || E'\n\n' || 'Мақұлдау немесе қабылдамау: ' || site || 'admin.html'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: задание на проверке «' || t.title || '»',
      'body', 'Организация «' || t.co || '» (' || (select email from auth.users where id = me) || ') отправила задание на проверку: «'
        || t.title || '».' || E'\n\nОдобрить или отклонить: ' || site || 'admin.html');

  elsif p_kind = 'new_org' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.profiles set notified_admin_at = now()
      where id = me and role = 'company' and notified_admin_at is null returning * into p;
    if p.id is null then return null; end if;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || p.name || '» ұйымы тіркелді',
      'body', '«' || p.name || '» ұйымы тіркелді (' || (select email from auth.users where id = me) || ').' || case when p.verified then E'\n\nОның тапсырмалары тексерусіз бірден жарияланады. Басқару беті: ' else E'\n\nОның алғашқы тапсырмасы сізге тексеруге келеді: ' end || site || 'admin.html'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: зарегистрировалась организация «' || p.name || '»',
      'body', 'Зарегистрировалась организация «' || p.name || '» (' || (select email from auth.users where id = me) || ').'
        || case when p.verified then E'\n\nЕё задания публикуются сразу, без проверки. Админка: ' else E'\n\nЕё первое задание придёт вам на проверку: ' end || site || 'admin.html');
  end if;
  return null;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.today_kz(), public.task_counts(), public.public_portfolio(uuid), public.team_taken() to anon, authenticated;
grant execute on function public.is_approved_company(), public.is_student(), public.owns_task(uuid),
  public.task_open(uuid), public.applied_to_me(uuid), public.notify_payload(text, text, uuid), public.criteria_ok(text[]),
  public.materials_ok(jsonb), public.my_contact(), public.save_contact(text, boolean, boolean, boolean), public.student_contacts(), public.can_upload_work(text), public.winner_contact(uuid),
  public.has_subs(uuid), public.choose_winner(uuid), public.reward_given(uuid), public.reward_received(uuid),
  public.reward_missing(uuid, text), public.decide_by(public.tasks), public.org_overdue(),
  public.finish_without_winner(uuid, text), public.use_claim(uuid, text), public.save_interests(text[]), public.dirs(),
  public.save_survey(text[], text, text, text), public.my_prefs(), public.ai_gate(text), public.ai_consent(boolean), public.ai_chat_gate(text), public.save_career(text),
  public.create_project(jsonb), public.join_role(uuid, boolean), public.leave_role(uuid),
  public.team_share(uuid, boolean), public.free_role(uuid, text), public.extend_project(uuid), public.close_project(uuid), public.my_teams() to authenticated;
