-- Режим демо: задания организаций публикуются сразу, без проверки администратором.
-- Вернуть проверку: supabase/scripts/review-on.sql. Можно запускать повторно.
begin;
alter table public.profiles alter column verified set default true;
update public.profiles set verified = true where role = 'company' and not verified;

-- Письмо админу о новой организации говорит правду в обоих режимах.
do $do$
declare
  f text := replace(pg_get_functiondef('public.notify_payload(text,text,uuid)'::regprocedure), chr(13), '');
  a text := $q$|| E'\n\nЕё первое задание придёт вам на проверку: ' || site$q$;
  b text := $q$|| case when p.verified then E'\n\nЕё задания публикуются сразу, без проверки. Админка: ' else E'\n\nЕё первое задание придёт вам на проверку: ' end || site$q$;
begin
  if strpos(f, 'case when p.verified then') > 0 then return; end if;
  if strpos(f, a) = 0 then raise exception 'не найден текст письма в notify_payload'; end if;
  execute replace(f, a, b);
end $do$;
commit;
