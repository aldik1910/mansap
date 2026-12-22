-- Файлы в решениях и Telegram студента при регистрации.
-- Запуск: Supabase → SQL Editor → вставить весь файл → Run. Сразу после этого обновить сайт.
-- Данные не удаляются. Файл можно запускать повторно.
begin;

do $$ begin
  if to_regprocedure('public.winner_contact(uuid)') is null then
    raise exception 'Сначала выполните supabase/migrations/2026-12-22-org-tools.sql';
  end if;
end $$;

-- ---------- решение файлом ----------
-- У файла content — имя, которое видят люди, а file — путь в хранилище: студент/задание/случайное имя.
alter table public.submissions add column if not exists file text;
alter table public.submissions drop constraint if exists submissions_kind_check;
alter table public.submissions add constraint submissions_kind_check check (kind in ('link', 'text', 'file'));
alter table public.submissions drop constraint if exists submissions_file_check;
alter table public.submissions add constraint submissions_file_check check (
  case when kind = 'file' then coalesce(char_length(content) <= 200
    and file ~ ('^' || student_id || '/' || task_id || '/[0-9a-f-]{36}\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|webp)$'), false)
  else file is null end);
grant insert (file) on public.submissions to authenticated;

-- Хранилище: до 10 МБ, только документы и картинки. Файл открывается по ссылке со случайным именем,
-- списка файлов посторонним хранилище не отдаёт.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('works', 'works', true, 10485760, array[
  'application/pdf', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Загружать может только студент, в свою папку открытого задания, пока решение не сдано, не больше 5 попыток.
create or replace function public.can_upload_work(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_name ~ ('^' || (select auth.uid()) || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|webp)$')
    and public.is_student()
    and exists (select 1 from public.tasks t where t.id::text = split_part(p_name, '/', 2) and public.task_open(t.id))
    and not exists (select 1 from public.submissions s where s.student_id = (select auth.uid()) and s.task_id::text = split_part(p_name, '/', 2))
    and (select count(*) from storage.objects o where o.bucket_id = 'works'
         and o.name like (select auth.uid()) || '/' || split_part(p_name, '/', 2) || '/%') < 5, false)
$$;
drop policy if exists "студент загружает файл решения" on storage.objects;
create policy "студент загружает файл решения" on storage.objects for insert to authenticated
  with check (bucket_id = 'works' and public.can_upload_work(name));
drop policy if exists "студент видит свои файлы" on storage.objects;
create policy "студент видит свои файлы" on storage.objects for select to authenticated
  using (bucket_id = 'works' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Сданный файл удалить нельзя, несданный можно.
drop policy if exists "студент убирает несданный файл" on storage.objects;
create policy "студент убирает несданный файл" on storage.objects for delete to authenticated
  using (bucket_id = 'works' and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.submissions s where s.file = objects.name));

create or replace function public.guard_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  if (select auth.uid()) is null then return new; end if;
  select * into t from public.tasks where id = new.task_id for share;
  if t.id is null or t.review <> 'approved' or t.closed or t.dl < public.today_kz() then
    raise exception 'task closed';
  end if;
  if new.kind = 'file' and not exists (select 1 from storage.objects o where o.bucket_id = 'works' and o.name = new.file) then
    raise exception 'no file';
  end if;
  return new;
end $$;

create or replace function public.public_portfolio(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'student', jsonb_build_object('name', p.name, 'study', coalesce(p.study, '')),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'at', to_char(s.created_at at time zone 'Asia/Aqtobe', 'YYYY-MM-DD'), 'kind', s.kind, 'content', s.content, 'file', s.file,
        'ev', jsonb_build_object('c', s.checks, 'txt', s.feedback, 'win', s.winner),
        'task', jsonb_build_object('title', t.title, 'tpl', t.tpl, 'co', t.co, 'dir', t.dir)) order by s.evaluated_at desc)
      from public.submissions s join public.tasks t on t.id = s.task_id
      where s.student_id = p.id and s.evaluated_at is not null), '[]'::jsonb))
  from public.profiles p where p.id = p_id and p.role = 'student'
$$;

create or replace function public.admin_subs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select s.id, s.created_at, s.kind, s.content, s.file, s.score, s.feedback, s.winner, s.reward, s.evaluated_at,
      s.task_id, t.title, t.co, s.student_id, p.name as student, u.email as student_email
    from public.submissions s
    join public.tasks t on t.id = s.task_id
    left join public.profiles p on p.id = s.student_id
    left join auth.users u on u.id = s.student_id) x), '[]'::jsonb);
end $$;

-- ---------- Telegram студента ----------
-- on_submit: студент согласен, что контакт видит компания, которой он сдал решение.
-- У старых контактов согласие было только на случай победы, поэтому у них false.
alter table private.contacts add column if not exists on_submit boolean not null default false;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := case when m ->> 'role' = 'company' then 'company' else 'student' end;
begin
  insert into public.profiles (id, role, name, study, consent_at, consent_version)
  values (
    new.id, r,
    left(coalesce(nullif(trim(m ->> 'name'), ''), 'Без имени'), 120),
    case when r = 'student' then left(nullif(trim(m ->> 'study'), ''), 200) end,
    case when m ->> 'consent_at' ~ '^\d{4}-\d{2}-\d{2}T' then (m ->> 'consent_at')::timestamptz end,
    left(m ->> 'consent_version', 40)
  );
  if r = 'student' and m ->> 'contact' ~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$' then
    insert into private.contacts (user_id, contact, share, on_submit, shared_at) values (new.id, m ->> 'contact', true, true, now());
  end if;
  return new;
end $$;

create or replace function public.my_contact() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('contact', c.contact, 'share', c.share, 'on_submit', c.on_submit, 'minor', c.minor)
  from private.contacts c where c.user_id = (select auth.uid())
$$;

drop function if exists public.save_contact(text, boolean, boolean);
-- Пустой контакт удаляет запись: так студент отзывает и контакт, и согласие.
create or replace function public.save_contact(p_contact text, p_share boolean, p_minor boolean, p_on_submit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r text := (select role from public.profiles where id = me);
  c text := nullif(trim(p_contact), '');
  sh boolean := r = 'company' or coalesce(p_share, false);
begin
  if r is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if c is null then
    delete from private.contacts where user_id = me;
    return;
  end if;
  if c !~ '^(@[A-Za-z0-9_]{4,32}|\+[0-9]{10,15})$' then raise exception 'bad contact'; end if;
  insert into private.contacts as x (user_id, contact, share, minor, on_submit, shared_at)
  values (me, c, sh, r = 'student' and coalesce(p_minor, false), r = 'student' and sh and coalesce(p_on_submit, false), case when sh then now() end)
  on conflict (user_id) do update set contact = excluded.contact, share = excluded.share, minor = excluded.minor, on_submit = excluded.on_submit,
    shared_at = case when excluded.share then case when x.share then x.shared_at else now() end end, updated_at = now();
end $$;

-- Контакты студентов, которые сдали решения этой организации: {id студента: контакт}.
create or replace function public.student_contacts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.user_id, c.contact), '{}'::jsonb) from private.contacts c
  where c.share and c.on_submit and public.is_approved_company() and public.applied_to_me(c.user_id)
$$;

revoke execute on function public.can_upload_work(text), public.student_contacts(), public.save_contact(text, boolean, boolean, boolean) from public, anon;
grant execute on function public.can_upload_work(text), public.student_contacts(), public.save_contact(text, boolean, boolean, boolean) to authenticated;
commit;
notify pgrst, 'reload schema';
