-- Карта профессии: выбор студента хранится рядом с ответами опроса.
-- Сначала выполните 2026-12-25-survey-chat.sql. Можно запускать повторно, ничего не удаляет.
-- Если потом повторно запустить survey-chat, выполните и этот файл: он обновляет ту же my_prefs().
begin;

alter table private.prefs add column if not exists career text;

create or replace function public.my_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  -- Строка есть всегда: по полю career сайт понимает, что база знает карту профессии.
  select jsonb_build_object('goal', p.goal, 'level', p.level, 'pace', p.pace, 'ai', p.ai_ok_at is not null, 'career', p.career)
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

revoke execute on function public.my_prefs(), public.save_career(text) from public, anon;
grant execute on function public.my_prefs(), public.save_career(text) to authenticated;

commit;
notify pgrst, 'reload schema';
