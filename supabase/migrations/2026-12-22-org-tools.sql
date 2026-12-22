-- Инструменты для организаций: контакты победителя, управление заданием, материалы,
-- один победитель и статус награды, проверка новых организаций.
-- Перед запуском: supabase/scripts/check-winners.sql (нет ли заданий с несколькими победителями).
-- Запуск: Supabase → SQL Editor → вставить весь файл → Run. Сразу после этого обновить сайт.
-- Данные не удаляются. Файл можно запускать повторно. Откат: supabase/rollback/2026-12-22-org-tools-down.sql
begin;

-- Остановиться, если чего-то не хватает или победителей несколько: ничего не изменится.
do $$
declare bad text;
begin
  if to_regprocedure('public.admin_check()') is null then
    raise exception 'Сначала выполните supabase/admin.sql';
  end if;
  if to_regprocedure('public.criteria_ok(text[])') is null then
    raise exception 'Сначала выполните supabase/migrations/2026-12-20-own-tasks.sql';
  end if;
  select string_agg(x.id || ' «' || x.title || '»', ', ') into bad from (
    select t.id, t.title from public.submissions s join public.tasks t on t.id = s.task_id
    where s.winner group by t.id, t.title having count(*) > 1) x;
  if bad is not null then
    raise exception 'У заданий несколько победителей, решите вручную: %', bad;
  end if;
end $$;

-- ---------- новые поля ----------
-- Все организации, которые уже есть, считаются проверенными. Делается один раз, вместе с созданием поля.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'profiles' and column_name = 'verified') then
    alter table public.profiles add column verified boolean not null default false;
    update public.profiles set verified = true where role = 'company';
  end if;
end $$;
comment on column public.profiles.verified is 'Для организаций: админ одобрил первое задание, следующие публикуются сразу';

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

alter table public.tasks
  add column if not exists materials jsonb,
  add column if not exists review text not null default 'approved',
  add column if not exists review_note text,
  add column if not exists pending_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists notified_pending_at timestamptz,
  add column if not exists notified_review_at timestamptz;
alter table public.tasks drop constraint if exists tasks_materials_check;
alter table public.tasks add constraint tasks_materials_check check (public.materials_ok(materials));
alter table public.tasks drop constraint if exists tasks_review_check;
alter table public.tasks add constraint tasks_review_check check (
  review in ('pending', 'approved', 'rejected') and (review_note is null or char_length(review_note) <= 500));

alter table public.submissions
  add column if not exists reward text,
  add column if not exists won_at timestamptz,
  add column if not exists given_at timestamptz,
  add column if not exists received_at timestamptz,
  add column if not exists notified_win_at timestamptz,
  add column if not exists notified_reward_at timestamptz;

-- Оценка больше не трогает победителя: его выбирает отдельная функция.
drop trigger if exists score_on_evaluate on public.submissions;
update public.submissions set reward = 'waiting', won_at = coalesce(won_at, evaluated_at) where winner and reward is null;
update public.submissions set reward = null where not winner and reward is not null;
create trigger score_on_evaluate before update of checks, feedback on public.submissions
  for each row execute procedure public.score_submission();

-- Победитель у задания только один. Статус награды есть только у победителя.
create unique index if not exists submissions_one_winner on public.submissions (task_id) where winner;
alter table public.submissions drop constraint if exists submissions_reward_check;
alter table public.submissions add constraint submissions_reward_check check (
  case when winner then coalesce(reward in ('waiting', 'given', 'received'), false) else reward is null end);

-- ---------- контакты ----------
-- Схема private недоступна с сайта: контакты отдают только функции ниже.
create table if not exists private.contacts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  contact text not null check (contact ~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$'),
  share boolean not null default false,
  minor boolean not null default false,
  shared_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table private.contacts enable row level security;
revoke all on private.contacts from public, anon, authenticated;

create or replace function public.my_contact() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('contact', c.contact, 'share', c.share, 'minor', c.minor)
  from private.contacts c where c.user_id = (select auth.uid())
$$;

-- Пустой контакт удаляет запись: так студент отзывает и контакт, и согласие.
create or replace function public.save_contact(p_contact text, p_share boolean, p_minor boolean) returns void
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
  insert into private.contacts as x (user_id, contact, share, minor, shared_at)
  values (me, c, sh, r = 'student' and coalesce(p_minor, false), case when sh then now() end)
  on conflict (user_id) do update set contact = excluded.contact, share = excluded.share, minor = excluded.minor,
    shared_at = case when excluded.share then case when x.share then x.shared_at else now() end end, updated_at = now();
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

create or replace function public.task_open(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and x.review = 'approved' and not x.closed and x.dl >= public.today_kz())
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
    if public.has_subs(old.id) then raise exception 'has submissions'; end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.materials is null then raise exception 'no materials'; end if;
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
  if new.dl is distinct from old.dl and new.dl < public.today_kz() then raise exception 'bad deadline'; end if;
  if public.has_subs(old.id) then
    if (new.co, new.title, new.tpl, new.about, new.rw, new.amt, new.dir, new.res, new.criteria)
       is distinct from (old.co, old.title, old.tpl, old.about, old.rw, old.amt, old.dir, old.res, old.criteria) then
      raise exception 'has submissions';
    end if;
    if new.dl < old.dl then raise exception 'only extend'; end if;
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
drop trigger if exists guard_task on public.tasks;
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
  return new;
end $$;
drop trigger if exists guard_submission on public.submissions;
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

-- Обращения «Награду не получил». Организация их не видит.
create table if not exists public.reward_claims (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.reward_claims enable row level security;
revoke all on public.reward_claims from anon, authenticated;
grant select on public.reward_claims to authenticated;
drop policy if exists "студент видит свои обращения" on public.reward_claims;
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
  on conflict (submission_id) do update set comment = excluded.comment, created_at = now(), resolved_at = null
    where c.resolved_at is not null;
end $$;

-- ---------- права ----------
revoke update on public.submissions from anon, authenticated;
grant update (checks, feedback) on public.submissions to authenticated;
grant insert (materials) on public.tasks to authenticated;
grant update (co, title, tpl, about, dl, rw, amt, dir, res, criteria, materials, closed) on public.tasks to authenticated;
grant delete on public.tasks to authenticated;

drop policy if exists "задания видны всем" on public.tasks;
drop policy if exists "одобренные задания видны всем, свои — организации" on public.tasks;
create policy "одобренные задания видны всем, свои — организации" on public.tasks for select to anon, authenticated
  using (review = 'approved' or org_id = (select auth.uid()));
drop policy if exists "организация меняет свои задания" on public.tasks;
create policy "организация меняет свои задания" on public.tasks for update to authenticated
  using (org_id = (select auth.uid())) with check (org_id = (select auth.uid()));
drop policy if exists "организация удаляет свои задания" on public.tasks;
create policy "организация удаляет свои задания" on public.tasks for delete to authenticated
  using (org_id = (select auth.uid()));

-- ---------- письма ----------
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
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: вы победили в задании «' || t.title || '»',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' выбрали ваше решение лучшим. Награда: '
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
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» отметили, что выдали награду',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' отметили, что выдали награду за задание «' || t.title || '».'
        || E'\n\nПолучили? Подтвердите. Не получили? Нажмите «Награду не получил», и мы разберёмся: ' || site || '#portfolio'
        || E'\n\nMansap');

  -- Задание одобрено или отклонено: письмо организации отправляет админ.
  elsif p_kind = 'review' then
    if not exists (select 1 from private.admins a where a.user_id = me) then return null; end if;
    update public.tasks x set notified_review_at = now()
      where x.id = p_id and x.review in ('approved', 'rejected') and x.reviewed_at is not null
        and (x.notified_review_at is null or x.notified_review_at < x.reviewed_at)
      returning * into t;
    if t.id is null then return null; end if;
    select email into addr from auth.users where id = t.org_id;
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
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: зарегистрировалась организация «' || p.name || '»',
      'body', 'Зарегистрировалась организация «' || p.name || '» (' || (select email from auth.users where id = me) || ').'
        || E'\n\nЕё первое задание придёт вам на проверку: ' || site || 'admin.html');
  end if;
  return null;
end $$;

-- ---------- админка ----------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare week timestamptz := now() - interval '7 days';
begin
  perform public.admin_check();
  return jsonb_build_object(
    'students', (select count(*) from public.profiles where role = 'student'),
    'companies', (select count(*) from public.profiles where role = 'company'),
    'blocked', (select count(*) from public.profiles where role = 'company' and not approved),
    'tasks', (select count(*) from public.tasks),
    'tasks_open', (select count(*) from public.tasks where review = 'approved' and not closed and dl >= public.today_kz()),
    'pending', (select count(*) from public.tasks where review = 'pending' and not closed),
    'claims', (select count(*) from public.reward_claims where resolved_at is null),
    'subs', (select count(*) from public.submissions),
    'subs_rated', (select count(*) from public.submissions where score is not null),
    'w_students', (select count(*) from public.profiles where role = 'student' and created_at >= week),
    'w_companies', (select count(*) from public.profiles where role = 'company' and created_at >= week),
    'w_tasks', (select count(*) from public.tasks where created_at >= week),
    'w_subs', (select count(*) from public.submissions where created_at >= week));
end $$;

create or replace function public.admin_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select p.id, p.role, p.name, p.study, p.approved, p.verified, p.created_at, u.email, u.last_sign_in_at,
      (select count(*) from public.tasks t where t.org_id = p.id) as tasks,
      (select count(*) from public.submissions s where s.student_id = p.id) as subs,
      (select count(*) from public.submissions s join public.tasks t on t.id = s.task_id where t.org_id = p.id) as received
    from public.profiles p join auth.users u on u.id = p.id) x), '[]'::jsonb);
end $$;

create or replace function public.admin_tasks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select t.id, t.created_at, t.org_id, t.co, t.title, t.tpl, t.about, t.dl, t.rw, t.amt, t.closed,
      t.dir, t.res, t.criteria, t.materials, t.review, t.review_note, t.pending_at, t.updated_at,
      (t.dl < public.today_kz()) as expired, u.email as org_email,
      p.name as org_name, p.approved as org_approved, p.created_at as org_created_at,
      (select count(*) from public.submissions s where s.task_id = t.id) as subs
    from public.tasks t join public.profiles p on p.id = t.org_id left join auth.users u on u.id = t.org_id) x), '[]'::jsonb);
end $$;

create or replace function public.admin_subs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select s.id, s.created_at, s.kind, s.content, s.score, s.feedback, s.winner, s.reward, s.evaluated_at,
      s.task_id, t.title, t.co, s.student_id, p.name as student, u.email as student_email
    from public.submissions s
    join public.tasks t on t.id = s.task_id
    left join public.profiles p on p.id = s.student_id
    left join auth.users u on u.id = s.student_id) x), '[]'::jsonb);
end $$;

-- Одобрить или отклонить задание. p_seen: версия, которую видел админ. Если организация успела
-- изменить задание, решение не принимается: сначала нужно посмотреть новую версию.
create or replace function public.admin_review_task(p_id uuid, p_ok boolean, p_reason text, p_seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  perform public.admin_check();
  if p_ok is null or (not p_ok and coalesce(trim(p_reason), '') = '') then raise exception 'bad data'; end if;
  update public.tasks set review = case when p_ok then 'approved' else 'rejected' end,
      review_note = case when p_ok then null else left(trim(p_reason), 500) end, reviewed_at = now()
    where id = p_id and review = 'pending' and not closed and updated_at = p_seen
    returning org_id into org;
  if org is null then raise exception 'changed'; end if;
  if p_ok then update public.profiles set verified = true where id = org; end if;
end $$;

create or replace function public.admin_claims() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select c.submission_id as id, c.created_at, c.resolved_at, c.comment, s.reward, s.winner, s.given_at,
      t.title, t.co, t.rw, t.amt, p.name as student, su.email as student_email, ou.email as org_email
    from public.reward_claims c
    join public.submissions s on s.id = c.submission_id
    join public.tasks t on t.id = s.task_id
    join public.profiles p on p.id = c.student_id
    left join auth.users su on su.id = c.student_id
    left join auth.users ou on ou.id = t.org_id) x), '[]'::jsonb);
end $$;

create or replace function public.admin_claim_done(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  update public.reward_claims set resolved_at = case when p_value then now() end where submission_id = p_id;
  if not found then raise exception 'not found'; end if;
end $$;

revoke execute on function public.materials_ok(jsonb), public.my_contact(), public.save_contact(text, boolean, boolean),
  public.winner_contact(uuid), public.has_subs(uuid), public.guard_task(), public.guard_submission(),
  public.choose_winner(uuid), public.reward_given(uuid), public.reward_received(uuid), public.reward_missing(uuid, text),
  public.admin_review_task(uuid, boolean, text, timestamptz), public.admin_claims(), public.admin_claim_done(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.materials_ok(jsonb), public.my_contact(), public.save_contact(text, boolean, boolean),
  public.winner_contact(uuid), public.has_subs(uuid),
  public.choose_winner(uuid), public.reward_given(uuid), public.reward_received(uuid), public.reward_missing(uuid, text),
  public.admin_review_task(uuid, boolean, text, timestamptz), public.admin_claims(), public.admin_claim_done(uuid, boolean)
  to authenticated;

commit;
notify pgrst, 'reload schema';
