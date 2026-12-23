-- Когда компания выбирает победителя, задание завершается.
-- Запуск: Supabase → SQL Editor → вставить весь файл → Run. Файл можно запускать повторно.
-- Ничего не удаляет. Задания, где победитель уже выбран, тоже станут завершёнными.
begin;

do $$ begin
  if to_regprocedure('public.choose_winner(uuid)') is null then
    raise exception 'Сначала выполните supabase/migrations/2026-12-22-org-tools.sql';
  end if;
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
end $$;

update public.tasks t set closed = true, updated_at = now()
where not t.closed and exists (select 1 from public.submissions s where s.task_id = t.id and s.winner);

commit;
