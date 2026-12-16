-- Mansap: таблица регистраций.
-- Выполнить один раз: Supabase → SQL Editor → вставить весь файл → Run.

-- Профиль каждого, кто зарегистрировался. Пароль сюда не попадает:
-- Supabase Auth хранит только его хеш в auth.users.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('student', 'company')),
  name text not null,
  email text not null,
  study text,
  consent_at timestamptz,
  consent_version text,
  created_at timestamptz not null default now()
);

-- Посетители сайта видят только свой профиль. Владелец видит всех в панели Supabase.
grant select on public.profiles to authenticated;
alter table public.profiles enable row level security;

create policy "Users read own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

-- При каждой регистрации копируем данные формы в profiles.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, role, name, email, study, consent_at, consent_version)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'role' = 'company' then 'company' else 'student' end,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    new.email,
    nullif(new.raw_user_meta_data ->> 'study', ''),
    (new.raw_user_meta_data ->> 'consent_at')::timestamptz,
    new.raw_user_meta_data ->> 'consent_version'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
