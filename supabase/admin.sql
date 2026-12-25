-- Mansap: админка (страница admin.html).
-- Как подключить (один раз): Supabase → SQL Editor → вставить весь файл → Run.
-- Затем впишите себя в администраторы (почта вашего аккаунта на сайте):
--   insert into private.admins (user_id) select id from auth.users where email = 'ваша@почта';
-- Админку видит только тот, чей аккаунт есть в private.admins. С сайта эту таблицу изменить нельзя.

create table if not exists private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.admin_check() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.admins a where a.user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- Есть ли у меня доступ (сайт показывает админку только при true).
create or replace function public.admin_me() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()))
$$;

-- Цифры для обзора.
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

-- Все пользователи с почтами.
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

-- Все задания.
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

-- Все решения.
create or replace function public.admin_subs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select s.id, s.created_at, s.kind, s.content, s.file, s.score, s.feedback, s.winner, s.reward, s.evaluated_at,
      s.task_id, t.title, t.co, s.student_id, p.name as student, u.email as student_email
    from public.submissions s
    join public.tasks t on t.id = s.task_id
    left join public.profiles p on p.id = s.student_id
    left join auth.users u on u.id = s.student_id) x), '[]'::jsonb);
end $$;

-- Заблокировать / разблокировать организацию.
create or replace function public.admin_set_approved(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  update public.profiles set approved = p_value where id = p_id and role = 'company';
  if not found then raise exception 'not found'; end if;
end $$;

-- Скрыть задание из ленты / вернуть.
create or replace function public.admin_set_closed(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  -- updated_at: от дня закрытия считается срок для итога. Открытое снова задание ждёт нового итога.
  update public.tasks set closed = p_value, updated_at = case when p_value and not closed then now() else updated_at end,
      outcome = case when p_value or outcome = 'winner' then outcome end, outcome_note = case when p_value then outcome_note end
    where id = p_id;
  if not found then raise exception 'not found'; end if;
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
    select c.submission_id as id, c.kind, c.created_at, c.resolved_at, c.comment, s.content, s.file, s.created_at as sent_at, t.org_id, t.outcome, s.reward, s.winner, s.given_at,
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

revoke execute on function public.admin_check(), public.admin_me(), public.admin_overview(), public.admin_users(),
  public.admin_tasks(), public.admin_subs(), public.admin_set_approved(uuid, boolean), public.admin_set_closed(uuid, boolean),
  public.admin_review_task(uuid, boolean, text, timestamptz), public.admin_claims(), public.admin_claim_done(uuid, boolean)
  from public, anon;
grant execute on function public.admin_me(), public.admin_overview(), public.admin_users(), public.admin_tasks(),
  public.admin_subs(), public.admin_set_approved(uuid, boolean), public.admin_set_closed(uuid, boolean),
  public.admin_review_task(uuid, boolean, text, timestamptz), public.admin_claims(), public.admin_claim_done(uuid, boolean) to authenticated;
