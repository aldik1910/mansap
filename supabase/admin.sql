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
    'tasks_open', (select count(*) from public.tasks where not closed and dl >= public.today_kz()),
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
    select p.id, p.role, p.name, p.study, p.approved, p.created_at, u.email, u.last_sign_in_at,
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
      (t.dl < public.today_kz()) as expired, u.email as org_email,
      (select count(*) from public.submissions s where s.task_id = t.id) as subs
    from public.tasks t left join auth.users u on u.id = t.org_id) x), '[]'::jsonb);
end $$;

-- Все решения.
create or replace function public.admin_subs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select s.id, s.created_at, s.kind, s.content, s.score, s.feedback, s.winner, s.evaluated_at,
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
  update public.tasks set closed = p_value where id = p_id;
  if not found then raise exception 'not found'; end if;
end $$;

revoke execute on function public.admin_check(), public.admin_me(), public.admin_overview(), public.admin_users(),
  public.admin_tasks(), public.admin_subs(), public.admin_set_approved(uuid, boolean), public.admin_set_closed(uuid, boolean)
  from public, anon;
grant execute on function public.admin_me(), public.admin_overview(), public.admin_users(), public.admin_tasks(),
  public.admin_subs(), public.admin_set_approved(uuid, boolean), public.admin_set_closed(uuid, boolean) to authenticated;
