-- Проверка бэкенда 26.12.2026. Запускать последней, после 2026-12-25-teams.sql. Можно повторно.
--   интересы студента переезжают из профиля в private.prefs: компании их больше не видят;
--   «Мне нет 18» отзывает согласие на ИИ; оплата не меньше 1000 тенге;
--   в проект приостановленной организации вступить нельзя, лимит в две команды не обойти двумя запросами сразу.
begin;
alter table private.prefs add column if not exists interests text[] constraint prefs_interests_check check (interests is null or interests <@ public.dirs());
insert into private.prefs as p (user_id, interests) select id, interests from public.profiles where role = 'student' and interests is not null
  on conflict (user_id) do update set interests = case when cardinality(excluded.interests) > 0 then excluded.interests else coalesce(p.interests, excluded.interests) end;
update public.profiles set interests = '{}' where cardinality(interests) > 0;
comment on column public.profiles.interests is 'Отметка опроса: null — ещё не спрашивали, {} — спросили. Сами интересы в private.prefs, компании их не видят';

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

create or replace function public.my_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  -- Строка есть всегда: по полю career сайт понимает, что база знает карту профессии.
  select jsonb_build_object('goal', p.goal, 'level', p.level, 'pace', p.pace, 'ai', p.ai_ok_at is not null, 'career', p.career, 'interests', p.interests)
  from (select (select auth.uid()) as id) me left join private.prefs p on p.user_id = me.id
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
commit;
