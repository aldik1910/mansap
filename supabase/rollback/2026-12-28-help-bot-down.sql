-- Откат бота-помощника и выбора языка. Возвращает прежние tg_user и tg_due (язык как на сайте).
-- Удаляет вопросы, заданные помощнику, и выбранные языки. Запускать только с подтверждения.
begin;
create or replace function public.tg_user(p_chat bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', p.role, 'name', p.name, 'kk', private.tg_kk(p.id))
  from private.tg_links l join public.profiles p on p.id = l.user_id where l.chat_id = p_chat
$$;

create or replace function public.tg_due(p_secret text) returns table (chat bigint, msg text)
language plpgsql security definer set search_path = '' as $$
declare today date := public.today_kz();
begin
  if not public.tg_cron_ok(p_secret) then raise exception 'not allowed'; end if;
  return query
  with ev as (
    -- студенту: оценка
    select l.user_id u, l.chat_id c, 'eval' k, s.id ref,
      case when private.tg_kk(l.user_id)
        then format('Компания «%s» сіздің «%s» тапсырмасы бойынша шешіміңізді бағалады: %s / 5. Пікір сайттағы кабинетте.', t.co, t.title, s.score)
        else format('Компания «%s» оценила ваше решение по заданию «%s»: %s из 5. Отзыв в кабинете на сайте.', t.co, t.title, s.score) end m
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.evaluated_at > l.linked_at
    union all
    -- студенту: победа
    select l.user_id, l.chat_id, 'win', s.id,
      case when private.tg_kk(l.user_id)
        then format('Құттықтаймыз! «%s» тапсырмасында сіз жеңдіңіз. «%s» компаниясы марапат туралы хабарласады.', t.title, t.co)
        else format('Поздравляем! Вы победили в задании «%s». Компания «%s» свяжется с вами насчёт награды.', t.title, t.co) end
    from private.tg_links l join public.submissions s on s.student_id = l.user_id join public.tasks t on t.id = s.task_id
    where l.chat_id is not null and s.winner and s.won_at > l.linked_at
    union all
    -- студенту: команда собрана
    select l.user_id, l.chat_id, 'team', m.task_id,
      case when private.tg_kk(l.user_id)
        then format('«%s» жобасының командасы жиналды. Сіздің рөліңіз: «%s», мерзімі %s.', j.title, t.title, private.tg_date(t.dl, true))
        else format('Команда проекта «%s» собрана. Ваша роль: «%s», срок до %s.', j.title, t.title, private.tg_date(t.dl, false)) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at > l.linked_at
    union all
    -- студенту: завтра срок по роли, решение ещё не сдано
    select l.user_id, l.chat_id, 'role_dl', m.task_id,
      case when private.tg_kk(l.user_id)
        then format('Ертең «%s» рөлі бойынша мерзім аяқталады (%s жобасы). Шешімді сайтта тапсыруды ұмытпаңыз.', t.title, j.title)
        else format('Завтра заканчивается срок по роли «%s» (проект «%s»). Не забудьте сдать решение на сайте.', t.title, j.title) end
    from private.tg_links l join private.members m on m.student_id = l.user_id and m.off_at is null
      join public.projects j on j.id = m.project_id join public.tasks t on t.id = m.task_id
    where l.chat_id is not null and j.ready_at is not null and j.closed_at is null and t.dl = today + 1
      and not exists (select 1 from public.submissions s where s.task_id = t.id and s.student_id = l.user_id)
    union all
    -- студенту: новое задание по его интересам
    select l.user_id, l.chat_id, 'new', t.id,
      case when private.tg_kk(l.user_id)
        then format('Сізге сәйкес жаңа тапсырма: «%s» (%s), мерзімі %s.', t.title, t.co, private.tg_date(t.dl, true))
        else format('Новое задание по вашим интересам: «%s» (%s), срок до %s.', t.title, t.co, private.tg_date(t.dl, false)) end
    from private.tg_links l join public.profiles p on p.id = l.user_id and p.role = 'student'
      join private.prefs f on f.user_id = l.user_id and cardinality(f.interests) > 0
      join public.tasks t on private.tg_dir(t) = any (f.interests)
    where l.chat_id is not null and t.created_at > l.linked_at and not t.closed and t.review = 'approved'
      and t.project_id is null and t.dl >= today
    union all
    -- компании: новое решение
    select l.user_id, l.chat_id, 'sub', s.id,
      case when private.tg_kk(l.user_id)
        then format('«%s» тапсырмасы бойынша жаңа шешім келді. Оны сайттағы кабинетте бағалаңыз.', t.title)
        else format('Новое решение по заданию «%s». Оценить его можно в кабинете на сайте.', t.title) end
    from private.tg_links l join public.tasks t on t.org_id = l.user_id join public.submissions s on s.task_id = t.id
    where l.chat_id is not null and s.created_at > l.linked_at
    union all
    -- компании: срок вышел, пора подвести итог
    select l.user_id, l.chat_id, 'decide', t.id,
      case when private.tg_kk(l.user_id)
        then format('«%s» тапсырмасының мерзімі аяқталды. Шешімдерді бағалап, жеңімпазды %s дейін таңдаңыз.', t.title, private.tg_date(public.decide_by(t), true))
        else format('Срок задания «%s» закончился. Оцените решения и выберите победителя до %s.', t.title, private.tg_date(public.decide_by(t), false)) end
    from private.tg_links l join public.tasks t on t.org_id = l.user_id
    where l.chat_id is not null and t.outcome is null and t.dl < today and t.dl >= (l.linked_at at time zone 'Asia/Aqtobe')::date - 1
      and exists (select 1 from public.submissions s where s.task_id = t.id)
  ), fresh as (
    select ev.* from ev where not exists (select 1 from private.tg_sent x where x.user_id = ev.u and x.kind = ev.k and x.ref = ev.ref)
    limit 200
  ), mark as (
    insert into private.tg_sent (user_id, kind, ref) select u, k, ref from fresh on conflict do nothing
  )
  select fresh.c, fresh.m from fresh;
end $$;

drop function if exists public.tg_lang_get(text, bigint), public.tg_lang_set(text, bigint, text),
  public.help_ask(bigint, text, text), public.help_forward(bigint, bigint), public.help_mark(bigint, bigint),
  public.help_target(bigint, bigint), public.help_admin(), public.help_admin_claim(text, bigint), private.tg_is_kk(uuid, bigint);
drop table if exists private.help_msgs, private.tg_chats;
delete from private.settings where key in ('help_admin', 'help_admin_code', 'help_bot');
commit;
