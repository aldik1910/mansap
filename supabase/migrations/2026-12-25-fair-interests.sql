-- Защита решений студентов и интересы.
-- 1. Организация подводит итог за 7 дней после срока: выбирает победителя или пишет, почему никто не подошёл.
--    Пока итога нет, новые задания размещать нельзя. 2. Студент может сообщить, что его работу используют.
-- 3. Интересы студента для подбора заданий.
-- Запуск: Supabase → SQL Editor → вставить весь файл → Run. Файл можно запускать повторно. Ничего не удаляет.
begin;

do $$ begin
  if to_regprocedure('public.choose_winner(uuid)') is null or to_regprocedure('public.can_upload_work(text)') is null then
    raise exception 'Сначала выполните миграции org-tools, files-telegram и winner-closes';
  end if;
end $$;

alter table public.profiles add column if not exists interests text[];
alter table public.profiles drop constraint if exists profiles_interests_check;
alter table public.profiles add constraint profiles_interests_check check (interests is null or interests <@ array['SMM', 'Дизайн', 'Сайт', 'Таблицы', 'Тексты', 'Фото']);
comment on column public.profiles.interests is 'Интересы студента для подбора заданий: null — ещё не спрашивали, {} — пропустил опрос';

alter table public.tasks add column if not exists outcome text, add column if not exists outcome_note text;
alter table public.tasks drop constraint if exists tasks_outcome_check;
alter table public.tasks add constraint tasks_outcome_check check (case when outcome = 'none' then coalesce(char_length(outcome_note) between 10 and 500, false)
    else coalesce(outcome, 'winner') = 'winner' and outcome_note is null end);
update public.tasks t set outcome = 'winner', outcome_note = null
where t.outcome is distinct from 'winner' and exists (select 1 from public.submissions s where s.task_id = t.id and s.winner);

alter table public.reward_claims add column if not exists kind text not null default 'reward';
alter table public.reward_claims drop constraint if exists reward_claims_kind_check;
alter table public.reward_claims add constraint reward_claims_kind_check check (kind in ('reward', 'use'));

create or replace function public.decide_by(t public.tasks) returns date
language sql stable set search_path = '' as $$
  select greatest(case when t.closed then least(t.dl, (t.updated_at at time zone 'Asia/Aqtobe')::date) else t.dl end, date '2026-12-25') + 7
$$;

create or replace function public.org_overdue() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.org_id = (select auth.uid()) and t.review = 'approved' and t.outcome is null
    and public.decide_by(t) < public.today_kz() and exists (select 1 from public.submissions s where s.task_id = t.id))
$$;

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

create or replace function public.save_interests(p_dirs text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not coalesce(p_dirs, '{}') <@ array['SMM', 'Дизайн', 'Сайт', 'Таблицы', 'Тексты', 'Фото'] then raise exception 'bad data'; end if;
  update public.profiles set interests = array(select distinct x from unnest(coalesce(p_dirs, '{}')) x where x is not null order by x)
    where id = (select auth.uid());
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

revoke execute on function public.decide_by(public.tasks), public.org_overdue(), public.finish_without_winner(uuid, text),
  public.use_claim(uuid, text), public.save_interests(text[]) from public, anon;
grant execute on function public.decide_by(public.tasks), public.org_overdue(), public.finish_without_winner(uuid, text),
  public.use_claim(uuid, text), public.save_interests(text[]) to authenticated;

commit;
notify pgrst, 'reload schema';
