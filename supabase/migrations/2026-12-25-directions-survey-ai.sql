-- Больше направлений, подробный опрос студента и проверка задания с ИИ.
-- Запуск: Supabase → SQL Editor → вставить весь файл → Run. Файл можно запускать повторно. Ничего не удаляет.
begin;

do $$ begin
  if to_regprocedure('public.save_interests(text[])') is null then
    raise exception 'Сначала выполните миграцию 2026-12-25-fair-interests.sql';
  end if;
end $$;

-- Направления заданий. Список один для базы; на сайте он же в index.html (DG).
create or replace function public.dirs() returns text[]
language sql immutable set search_path = '' as $$
  select array['IT', 'Сайт', 'Приложения', 'Боты и ИИ', 'Игры', 'Тестирование', 'IT-помощь', 'Таблицы', 'Исследования',
    'Дизайн', 'Презентации', 'Фото', 'Видео', 'Анимация', '3D', 'Аудио',
    'SMM', 'Реклама', 'SEO', 'Тексты', 'Переводы']
$$;

alter table public.profiles drop constraint if exists profiles_interests_check;
alter table public.profiles add constraint profiles_interests_check check (interests is null or interests <@ public.dirs());
alter table public.tasks drop constraint if exists tasks_own_check;
alter table public.tasks add constraint tasks_own_check check (
    case when tpl = 'own' then
      coalesce(dir = 'Другое' or dir = any (public.dirs()), false)
      and coalesce(char_length(trim(res)) between 1 and 500, false)
      and public.criteria_ok(criteria)
    else dir is null and res is null and criteria is null end);

-- Ответы опроса студента. Лежат отдельно от профиля: компании их не видят.
create table if not exists private.prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  goal text check (goal in ('money', 'intern', 'review')),
  level text check (level in ('new', 'some', 'pro')),
  pace text check (pace in ('low', 'mid', 'high')),
  updated_at timestamptz not null default now()
);
alter table private.prefs enable row level security;

-- Интересы студента: пустой список значит «показывать всё подряд».
create or replace function public.save_interests(p_dirs text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_student() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not coalesce(p_dirs, '{}') <@ public.dirs() then raise exception 'bad data'; end if;
  update public.profiles set interests = array(select distinct x from unnest(coalesce(p_dirs, '{}')) x where x is not null order by x)
    where id = (select auth.uid());
end $$;

-- Опрос целиком: направления, цель, опыт, время. Ответ null значит «не выбрал».
create or replace function public.save_survey(p_dirs text[], p_goal text, p_level text, p_pace text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.save_interests(p_dirs);
  insert into private.prefs as p (user_id, goal, level, pace) values ((select auth.uid()), p_goal, p_level, p_pace)
  on conflict (user_id) do update set goal = excluded.goal, level = excluded.level, pace = excluded.pace, updated_at = now();
end $$;
create or replace function public.my_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('goal', p.goal, 'level', p.level, 'pace', p.pace) from private.prefs p where p.user_id = (select auth.uid())
$$;

-- Проверка задания с ИИ. Лимит: 10 в день на организацию и 90 на весь сайт (бесплатный план Groq).
create table if not exists private.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  n integer not null default 1,
  primary key (user_id, day)
);
alter table private.ai_usage enable row level security;
-- Вызывает скрипт писем от имени организации: без секрета лимит не потратить.
create or replace function public.ai_gate(p_secret text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); d date := public.today_kz();
begin
  if me is null or p_secret is null
     or p_secret is distinct from (select value from private.settings where key = 'notify_secret')
     or not public.is_approved_company() then
    raise exception 'not allowed';
  end if;
  if coalesce((select sum(n) from private.ai_usage where day = d), 0) >= 90
     or coalesce((select n from private.ai_usage where user_id = me and day = d), 0) >= 10 then return 'limit'; end if;
  insert into private.ai_usage as u (user_id, day) values (me, d) on conflict (user_id, day) do update set n = u.n + 1;
  return 'ok';
end $$;

revoke execute on function public.dirs(), public.save_survey(text[], text, text, text), public.my_prefs(), public.ai_gate(text) from public, anon;
grant execute on function public.dirs(), public.save_survey(text[], text, text, text), public.my_prefs(), public.ai_gate(text) to authenticated;

commit;
notify pgrst, 'reload schema';
