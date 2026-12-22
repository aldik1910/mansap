-- Только чтение: задания, у которых уже больше одного победителя.
-- Запустить перед supabase/migrations/2026-12-22-org-tools.sql. Пустой результат: можно запускать миграцию.
select t.id as task_id, t.title, t.co, count(*) as winners,
       string_agg(p.name || ' (решение ' || s.id || ')', '; ' order by s.evaluated_at) as students
from public.submissions s
join public.tasks t on t.id = s.task_id
left join public.profiles p on p.id = s.student_id
where s.winner
group by t.id, t.title, t.co
having count(*) > 1
order by t.title;
