-- Команда под проект: роли это обычные задания с project_id, кто их занял, знает private.members.
-- Сначала выполните остальные файлы от 2026-12-25. Можно запускать повторно, ничего не удаляет.
begin;

create table if not exists public.projects (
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
create index if not exists projects_org_id_idx on public.projects (org_id);
alter table public.tasks add column if not exists project_id uuid references public.projects (id) on delete cascade;
create index if not exists tasks_project_id_idx on public.tasks (project_id);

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

alter table public.projects enable row level security;
revoke all on public.projects from anon, authenticated;
grant select on public.projects to anon, authenticated;
drop policy if exists "проекты видны всем" on public.projects;
create policy "проекты видны всем" on public.projects for select to anon, authenticated using (true);

create or replace function public.task_open(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and x.review = 'approved' and not x.closed and x.dl >= public.today_kz()
    -- Роль в команде сдаёт только тот, кто её занял, и только после сборки.
    and (x.project_id is null or exists (select 1 from public.projects p join private.members m on m.project_id = p.id
      where p.id = x.project_id and p.ready_at is not null and m.task_id = x.id and m.student_id = (select auth.uid()) and m.off_at is null)))
$$;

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
        || case when p.verified then E'\n\nЕё задания публикуются сразу, без проверки. Админка: ' else E'\n\nЕё первое задание придёт вам на проверку: ' end || site || 'admin.html');
  end if;
  return null;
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
  select p.* into j from public.projects p join public.tasks x on x.project_id = p.id where x.id = p_task for update of p;
  if j.id is null then raise exception 'not found'; end if;
  select * into t from public.tasks where id = p_task;
  if j.closed_at is not null or t.closed or t.review <> 'approved'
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

revoke execute on function public.team_taken(), public.create_project(jsonb), public.join_role(uuid, boolean), public.leave_role(uuid),
  public.team_share(uuid, boolean), public.free_role(uuid, text), public.extend_project(uuid), public.close_project(uuid), public.my_teams() from public, anon, authenticated;
grant execute on function public.team_taken() to anon, authenticated;
grant execute on function public.create_project(jsonb), public.join_role(uuid, boolean), public.leave_role(uuid),
  public.team_share(uuid, boolean), public.free_role(uuid, text), public.extend_project(uuid), public.close_project(uuid), public.my_teams() to authenticated;

commit;
notify pgrst, 'reload schema';
