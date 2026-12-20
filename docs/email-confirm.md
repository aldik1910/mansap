# Вход только с настоящей почтой

После настройки аккаунт заработает, только когда человек откроет ссылку из письма. Экраны на сайте уже готовы.

**Порядок важен.** Встроенная почта Supabase пишет только участникам команды проекта. Если включить подтверждение раньше своей почты (шаги 1–2), новые люди не смогут зарегистрироваться.

## 1. Пароль приложения в Google

1. Откройте https://myaccount.google.com/security и включите двухэтапную аутентификацию.
2. Откройте https://myaccount.google.com/apppasswords, создайте пароль с названием `Mansap`.
3. Скопируйте его. Никому не присылайте и не сохраняйте в проекте.

Этот адрес Gmail увидят получатели писем. Если не хотите показывать личный, заведите отдельный.

## 2. Почта в Supabase

**Authentication → Emails → SMTP Settings** → включить **Enable Custom SMTP**:

| Поле | Значение |
|---|---|
| Sender email | ваш адрес Gmail |
| Sender name | Mansap |
| Host | `smtp.gmail.com` |
| Port | `465` |
| Username | тот же адрес Gmail |
| Password | пароль приложения из шага 1 |

После сохранения лимит Supabase — 30 писем в час, его меняют в **Authentication → Rate Limits**. У Gmail есть и свой дневной лимит.

## 3. Текст письма

**Authentication → Emails → Templates → Confirm signup**:
- тема: `Подтвердите почту на Mansap`;
- текст: содержимое `supabase/email-templates/confirm-signup.html`.

## 4. Адреса, куда можно вернуть человека

**Authentication → URL Configuration → Redirect URLs**, должны быть оба:
- `https://aldik1910.github.io/mansap/**`
- `https://mansap-jade.vercel.app/**`

## 5. Включить подтверждение

**Authentication → Sign In / Providers → Email** → включить **Confirm email** → **Save**.

## 6. Проверить

Зарегистрируйтесь на сайте с другой своей почты. Должен появиться экран «Проверьте почту», прийти письмо, а после ссылки — открыться сайт с выполненным входом. Если письма нет, сразу выключите **Confirm email** и проверьте шаг 2.
