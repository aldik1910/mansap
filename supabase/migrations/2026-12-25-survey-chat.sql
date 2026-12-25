-- Чат-помощник в опросе студента: согласие на ИИ и лимит сообщений.
-- Сначала выполните 2026-12-25-directions-survey-ai.sql. Можно запускать повторно, ничего не удаляет.
begin;

alter table private.prefs add column if not exists ai_ok_at timestamptz;

create or replace function public.my_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('goal', p.goal, 'level', p.level, 'pace', p.pace, 'ai', p.ai_ok_at is not null) from private.prefs p where p.user_id = (select auth.uid())
$$;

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

revoke execute on function public.my_prefs(), public.ai_consent(boolean), public.ai_chat_gate(text) from public, anon;
grant execute on function public.my_prefs(), public.ai_consent(boolean), public.ai_chat_gate(text) to authenticated;

commit;
notify pgrst, 'reload schema';
