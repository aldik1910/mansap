-- Вернуть проверку: первое задание новой организации снова ждёт одобрения администратора.
-- Организации, у которых уже есть опубликованное задание, остаются проверенными.
begin;
alter table public.profiles alter column verified set default false;
update public.profiles p set verified = false
  where p.role = 'company'
    and not exists (select 1 from public.tasks t where t.org_id = p.id and t.review = 'approved');
commit;
