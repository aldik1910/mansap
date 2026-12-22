# Вход только с настоящей почтой

Аккаунт заработает, только когда человек откроет ссылку из письма. Настроено 22.12.2026. **Сейчас временно выключено на время демо**, включить: шаг 5 ниже.

## Как это устроено

Пароль Gmail не нужен. Supabase при регистрации вызывает функцию `private.send_auth_email` (`supabase/auth-mail.sql`), она передаёт адрес и код в Google Apps Script вместе с секретом `notify_secret`, а скрипт отправляет письмо с вашего Gmail. Так же уходят письма «Новый пароль».

- Тексты писем: `AUTH_MAIL` в `google/apps-script.gs`. Шаблоны и SMTP в Supabase не используются, пока включён хук.
- Лимит общий со всеми письмами сайта: около 100 получателей в день.
- Письма других видов (вход по ссылке, смена почты) функция не отправляет.

## Настройка с нуля

1. Настроить обычные письма: Apps Script и `notify_secret` (`docs/supabase.md`).
2. В `supabase/auth-mail.sql` проверить адрес скрипта и выполнить файл в SQL Editor.
3. **Authentication → Auth Hooks → Add hook → Send Email**: Postgres, схема `private`, функция `send_auth_email`.
4. **Authentication → URL Configuration → Redirect URLs**: `https://aldik1910.github.io/mansap/**` и `https://mansap-jade.vercel.app/**`.
5. **Authentication → Sign In / Providers** → включить **Confirm email** → **Save changes**. Делать последним.

## Если письма не приходят

1. Ответы скрипта за последние часы: `select status_code, error_msg, content, created from net._http_response order by id desc limit 10;`. Должно быть `"sent":true`.
2. Ошибки регистрации: **Logs → Auth**.
3. Пока ищете причину, выключите **Confirm email**, иначе новые люди не смогут войти.
