-- Письма «Подтвердите почту» и «Новый пароль» через Google Apps Script, без пароля Gmail.
-- Supabase вызывает функцию вместо своей отправки (Authentication → Auth Hooks → Send Email).
-- Можно запускать повторно. Подробности: docs/email-confirm.md
create extension if not exists pg_net;

create or replace function private.send_auth_email(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mail_url text := 'https://script.google.com/macros/s/AKfycby9cw3phPVXG9-vvK5PZXCBx2yEjvEH-FPD2HrOr_Nxx2xiTaQvZ_KgMIxhA3rsJkw/exec';
  kind text := event->'email_data'->>'email_action_type';
  secret text;
begin
  -- Сайт просит только эти два письма. Остальные (вход по ссылке, смена почты) не отправляем.
  if kind is null or kind not in ('signup', 'recovery') then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'email type not supported'));
  end if;
  select value into secret from private.settings where key = 'notify_secret';
  if secret is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 500, 'message', 'mail not configured'));
  end if;
  perform net.http_post(
    url := mail_url,
    body := jsonb_build_object('action', 'auth_mail', 'secret', secret, 'kind', kind,
      'to', event->'user'->>'email',
      'token', event->'email_data'->>'token_hash',
      'redirect', event->'email_data'->>'redirect_to'),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000);
  return '{}'::jsonb;
end $$;

-- Вызывать может только служба входа Supabase.
revoke all on function private.send_auth_email(jsonb) from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.send_auth_email(jsonb) to supabase_auth_admin;
