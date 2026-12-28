-- Откат Telegram-бота: убирает функции, таблицы привязок и настройки бота.
-- Перед этим отключите расписание: select cron.unschedule('mansap-tg');
begin;
drop function if exists public.tg_code(), public.tg_status(), public.tg_unlink_me(), public.tg_cron_ok(text),
  public.tg_set_bot(text, text), public.tg_user(bigint), public.tg_link(text, bigint), public.tg_unlink(bigint),
  public.tg_my(bigint), public.tg_todo(bigint), public.tg_match(bigint), public.tg_due(text),
  private.tg_kk(uuid), private.tg_dir(public.tasks), private.tg_date(date, boolean);
drop table if exists private.tg_sent, private.tg_links;
delete from private.settings where key in ('tg_cron', 'tg_bot');
commit;
