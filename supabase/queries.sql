-- Mansap: готовые запросы для администратора.
-- Все запросы только читают (select) и ничего не меняют.
-- Как пользоваться: Supabase → SQL Editor → вставить нужный запрос (или выделить его) → Run.
-- Supabase показывает результат последнего запроса, поэтому запускайте по одному.

-- 1. Новые пользователи за последние 7 дней (кто, роль, почта, когда пришёл)
select p.created_at::date as created, p.role, p.name, u.email, u.last_sign_in_at::date as last_login
from public.profiles p
join auth.users u on u.id = p.id
where p.created_at >= now() - interval '7 days'
order by p.created_at desc;

-- 2. Организации, которые зарегистрировались, но ещё не создали ни одного задания
--    (им стоит написать и помочь с первым заданием)
select p.created_at::date as created, p.name, u.email, u.last_sign_in_at::date as last_login
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'company'
  and not exists (select 1 from public.tasks t where t.org_id = p.id)
order by p.created_at desc;

-- 3. Открытые задания без единого решения (срок ещё не прошёл)
select t.created_at::date as created, t.co, t.title, t.dl as deadline, u.email as org_email
from public.tasks t
left join auth.users u on u.id = t.org_id
where not t.closed
  and t.dl >= public.today_kz()
  and not exists (select 1 from public.submissions s where s.task_id = t.id)
order by t.dl;

-- 4. Решения, которые организация не оценила дольше 7 дней (организации стоит напомнить)
select s.created_at::date as sent, now()::date - s.created_at::date as days_waiting,
       t.co, t.title, p.name as student, o.email as org_email
from public.submissions s
join public.tasks t on t.id = s.task_id
left join public.profiles p on p.id = s.student_id
left join auth.users o on o.id = t.org_id
where s.evaluated_at is null
  and s.created_at < now() - interval '7 days'
order by s.created_at;

-- 5. Топ-20 студентов по оценкам (только оценённые работы)
select p.name, p.study, u.email,
       count(*) as works, round(avg(s.score), 2) as avg_score,
       count(*) filter (where s.winner) as wins
from public.submissions s
join public.profiles p on p.id = s.student_id
join auth.users u on u.id = s.student_id
where s.score is not null
group by p.id, p.name, p.study, u.email
order by avg_score desc, works desc
limit 20;

-- 6. Жалобы на задания, сначала нерешённые.
--    Таблица public.reports появится после миграции с жалобами; до неё запрос выдаст ошибку.
select r.created_at::date as created, r.resolved, r.reason, r.comment,
       t.co, t.title, fu.email as from_email
from public.reports r
join public.tasks t on t.id = r.task_id
left join auth.users fu on fu.id = r.from_id
order by r.resolved, r.created_at desc;

-- 7. Заблокированные организации (approved = false)
select p.created_at::date as created, p.name, u.email,
       (select count(*) from public.tasks t where t.org_id = p.id) as tasks
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'company' and not p.approved
order by p.created_at desc;

-- 8. Найти пользователя по почте: замените текст в кавычках (можно часть адреса)
select p.id, p.role, p.name, p.study, p.approved, u.email,
       p.created_at::date as created, u.last_sign_in_at::date as last_login,
       (select count(*) from public.tasks t where t.org_id = p.id) as tasks,
       (select count(*) from public.submissions s where s.student_id = p.id) as subs
from auth.users u
left join public.profiles p on p.id = u.id
where u.email ilike '%' || 'ЧАСТЬ_ПОЧТЫ' || '%';
