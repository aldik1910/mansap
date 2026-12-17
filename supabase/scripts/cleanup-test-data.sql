-- Mansap: убрать тестовые данные с живого сайта. Разовый скрипт, не миграция.
--
-- Что считается тестовым:
--   * аккаунты claude.test.org@mansap-test.kz и claude.test.student@mansap-test.kz;
--   * задания, в названии или имени компании которых есть «тест» (любой регистр);
--   * решения на эти задания и решения тестовых аккаунтов.
--
-- Как запускать (Supabase → SQL Editor):
--   Шаг 1. Выделите и запустите только блок «1. ПОКАЗАТЬ». Он ничего не меняет.
--          Просмотрите три таблицы результата. Если в списке есть что-то настоящее, остановитесь.
--   Шаг 2. Уберите «--» в начале строк блока «2. УДАЛИТЬ» (или скопируйте его в новый запрос без «--»)
--          и запустите. Удаление идёт в транзакции: если что-то пойдёт не так, не удалится ничего.
--   Шаг 3. Удалите сами аккаунты в Authentication → Users.
--          (Удаление аккаунта и так удаляет его профиль, задания и решения.)

-- ======================= 1. ПОКАЗАТЬ (ничего не меняет) =======================

-- 1.1 Задания, которые будут удалены
select t.id, t.created_at::date as created, t.co, t.title, u.email as org_email,
       (select count(*) from public.submissions s where s.task_id = t.id) as subs
from public.tasks t
left join auth.users u on u.id = t.org_id
where t.title ilike '%тест%' or t.co ilike '%тест%'
   or u.email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz')
order by t.created_at;

-- 1.2 Решения, которые будут удалены
select s.id, s.created_at::date as created, t.title as task, p.name as student, u.email as student_email, s.score
from public.submissions s
join public.tasks t on t.id = s.task_id
left join public.profiles p on p.id = s.student_id
left join auth.users u on u.id = s.student_id
left join auth.users o on o.id = t.org_id
where t.title ilike '%тест%' or t.co ilike '%тест%'
   or u.email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz')
   or o.email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz')
order by s.created_at;

-- 1.3 Профили тестовых аккаунтов (сами аккаунты удаляются в Authentication → Users)
select p.id, p.role, p.name, u.email, p.created_at::date as created
from public.profiles p
join auth.users u on u.id = p.id
where u.email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz');

-- ======================= 2. УДАЛИТЬ (сейчас закомментировано) =======================
-- begin;
--
-- delete from public.submissions s
-- using public.tasks t
-- where t.id = s.task_id
--   and (t.title ilike '%тест%' or t.co ilike '%тест%'
--        or t.org_id in (select id from auth.users where email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz'))
--        or s.student_id in (select id from auth.users where email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz')));
--
-- delete from public.tasks t
-- where t.title ilike '%тест%' or t.co ilike '%тест%'
--    or t.org_id in (select id from auth.users where email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz'));
--
-- delete from public.profiles
-- where id in (select id from auth.users where email in ('claude.test.org@mansap-test.kz', 'claude.test.student@mansap-test.kz'));
--
-- commit;
