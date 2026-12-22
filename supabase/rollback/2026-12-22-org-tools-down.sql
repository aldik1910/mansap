-- Откат supabase/migrations/2026-12-22-org-tools.sql: база снова подходит старой версии сайта.
-- Сначала верните старый сайт, затем выполните файл в SQL Editor.
-- Данные не удаляются: контакты, материалы, статусы наград и обращения остаются в базе, но сайт их не показывает.
-- Задания «На проверке» остаются скрытыми от студентов. Миграцию потом можно запустить снова.
begin;
drop trigger if exists guard_task on public.tasks;
revoke update, delete on public.tasks from authenticated;
drop policy if exists "организация меняет свои задания" on public.tasks;
drop policy if exists "организация удаляет свои задания" on public.tasks;

-- Старая форма оценки сама отмечает победителя.
alter table public.submissions drop constraint if exists submissions_reward_check;
drop index if exists public.submissions_one_winner;
drop trigger if exists score_on_evaluate on public.submissions;
create trigger score_on_evaluate before update of checks, feedback, winner on public.submissions
  for each row execute procedure public.score_submission();
grant update (checks, feedback, winner) on public.submissions to authenticated;

revoke execute on function public.my_contact(), public.save_contact(text, boolean, boolean), public.winner_contact(uuid),
  public.choose_winner(uuid), public.reward_given(uuid), public.reward_received(uuid), public.reward_missing(uuid, text)
  from authenticated;
commit;
notify pgrst, 'reload schema';
