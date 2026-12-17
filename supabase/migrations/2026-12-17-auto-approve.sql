-- Организации могут размещать задания сразу после регистрации.
-- Выполнить один раз в Supabase: SQL Editor → вставить весь файл → Run.

alter table public.profiles alter column approved set default true;
update public.profiles set approved = true where role = 'company' and approved = false;
comment on column public.profiles.approved is 'Для организаций: true — может размещать задания (по умолчанию), false — заблокирована';

create or replace function public.notify_payload(p_secret text, p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  site text := 'https://aldik1910.github.io/mansap/';
  s public.submissions; t public.tasks; st public.profiles; p public.profiles;
  addr text;
begin
  if me is null or p_secret is null
     or p_secret is distinct from (select value from private.settings where key = 'notify_secret') then
    raise exception 'not allowed';
  end if;

  if p_kind = 'submitted' then
    update public.submissions set notified_org_at = now()
      where id = p_id and student_id = me and notified_org_at is null returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = t.org_id;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: новое решение по заданию «' || t.title || '»',
      'body', 'Здравствуйте!' || E'\n\n' || st.name || ' отправил(а) решение по заданию «' || t.title || '».' || E'\n\n'
        || 'Решение:' || E'\n' || s.content || E'\n\n' || 'Оценить решение: ' || site || '#cabinet' || E'\n\nMansap');

  elsif p_kind = 'evaluated' then
    update public.submissions x set notified_student_at = now()
      where x.id = p_id and x.evaluated_at is not null
        and (x.notified_student_at is null or x.notified_student_at < x.evaluated_at)
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» оценили вашу работу',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' оценили ваше решение по заданию «' || t.title || '»: '
        || s.score || ' из 5.' || case when s.winner then E'\nВаше решение выбрали победителем!' else '' end
        || E'\n\nОтзыв:\n' || s.feedback || E'\n\n' || 'Работа уже в вашем портфолио: ' || site || '#p/' || st.id
        || E'\nЭту ссылку можно приложить к резюме.\n\nMansap');

  elsif p_kind = 'new_org' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.profiles set notified_admin_at = now()
      where id = me and role = 'company' and notified_admin_at is null returning * into p;
    if p.id is null then return null; end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: зарегистрировалась организация «' || p.name || '»',
      'body', 'Зарегистрировалась организация «' || p.name || '» (' || (select email from auth.users where id = me) || ').'
        || E'\n\nОна уже может размещать задания. Если это фейк, откройте в Supabase таблицу profiles и поставьте approved = false.');
  end if;
  return null;
end $$;
