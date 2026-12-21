-- Задания «с чистого листа»: организация сама задаёт название, направление, результат и чек-лист.
-- Выполнить один раз в Supabase: SQL Editor → вставить весь файл → Run.
-- Данные не меняются и не удаляются, старые задания работают как раньше.
-- Файл можно запускать повторно: если что-то уже сделано, оно не сломается.
begin;

-- Чек-лист задания «с чистого листа»: 2–8 непустых пунктов до 200 символов.
create or replace function public.criteria_ok(c text[]) returns boolean
language sql immutable set search_path = '' as $$
  select c is not null and cardinality(c) between 2 and 8
     and not exists (select 1 from unnest(c) x where x is null or char_length(trim(x)) not between 1 and 200)
$$;

alter table public.tasks add column if not exists dir text,
  add column if not exists res text,
  add column if not exists criteria text[];
-- Старую проверку списка шаблонов удаляем, как бы она ни называлась.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.tasks'::regclass and contype = 'c'
             and (conname = 'tasks_own_check' or pg_get_constraintdef(oid) ~ '\mtpl\M.*smm')
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.tasks add constraint tasks_tpl_check check (tpl in ('smm', 'logo', 'site', 'table', 'text', 'photo', 'own'));
alter table public.tasks add constraint tasks_own_check check (
    case when tpl = 'own' then
      coalesce(dir in ('SMM', 'Дизайн', 'Сайт', 'Таблицы', 'Тексты', 'Фото', 'Другое'), false)
      and coalesce(char_length(trim(res)) between 1 and 500, false)
      and public.criteria_ok(criteria)
    else dir is null and res is null and criteria is null end);
grant insert (dir, res, criteria) on public.tasks to authenticated;
revoke execute on function public.criteria_ok(text[]) from public, anon, authenticated;
grant execute on function public.criteria_ok(text[]) to authenticated;

create or replace function public.score_submission() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.checks is null or cardinality(new.checks) = 0 or cardinality(new.checks) > 10
     or coalesce(trim(new.feedback), '') = '' then
    raise exception 'bad data';
  end if;
  -- Своё задание: отметок столько же, сколько пунктов в чек-листе.
  if exists (select 1 from public.tasks t where t.id = new.task_id and t.tpl = 'own'
             and cardinality(t.criteria) <> cardinality(new.checks)) then
    raise exception 'bad data';
  end if;
  new.checks := array(select case when x = 1 then 1 else 0 end from unnest(new.checks) x)::smallint[];
  new.score := round((select sum(x) from unnest(new.checks) x)::numeric / cardinality(new.checks) * 5, 1);
  new.evaluated_at := now();
  return new;
end $$;

create or replace function public.public_portfolio(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'student', jsonb_build_object('name', p.name, 'study', coalesce(p.study, '')),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'at', to_char(s.created_at at time zone 'Asia/Aqtobe', 'YYYY-MM-DD'), 'kind', s.kind, 'content', s.content,
        'ev', jsonb_build_object('c', s.checks, 'txt', s.feedback, 'win', s.winner),
        'task', jsonb_build_object('title', t.title, 'tpl', t.tpl, 'co', t.co, 'dir', t.dir)) order by s.evaluated_at desc)
      from public.submissions s join public.tasks t on t.id = s.task_id
      where s.student_id = p.id and s.evaluated_at is not null), '[]'::jsonb))
  from public.profiles p where p.id = p_id and p.role = 'student'
$$;

commit;
-- Чтобы сайт сразу увидел новые поля.
notify pgrst, 'reload schema';
