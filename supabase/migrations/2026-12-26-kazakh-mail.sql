-- Письма о решениях, победе и команде на казахском. Запускать после 2026-12-25-teams.sql, можно повторно.
begin;

-- Письма идут на языке получателя. Сайт запоминает его в данных входа (user_metadata.lang).
create or replace function private.mail_kk(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where email = p_email and raw_user_meta_data ->> 'lang' = 'kk')
$$;
revoke execute on function private.mail_kk(text) from public, anon, authenticated;

create or replace function public.notify_payload(p_secret text, p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  site text := 'https://aldik1910.github.io/mansap/';
  s public.submissions; t public.tasks; st public.profiles; p public.profiles; j public.projects;
  addr text; who uuid; why text;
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
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.title || '» тапсырмасына жаңа шешім келді',
      'body', 'Сәлеметсіз бе!' || E'\n\n' || st.name || ' «' || t.title || '» тапсырмасына шешім жіберді.' || E'\n\n' || 'Шешім:' || E'\n' || s.content || E'\n\n' || 'Шешімді бағалау: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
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
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» жұмысыңызды бағалады',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» «' || t.title || '» тапсырмасына берген шешіміңізді бағалады: ' || s.score || ' (5-тен).' || E'\n\nПікір:\n' || s.feedback || E'\n\n' || 'Жұмыс портфолиоңызға қосылды: ' || site || '#p/' || st.id || E'\nБұл сілтемені түйіндемеге тіркеуге болады.\n\nMansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» оценили вашу работу',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' оценили ваше решение по заданию «' || t.title || '»: '
        || s.score || ' из 5.'
        || E'\n\nОтзыв:\n' || s.feedback || E'\n\n' || 'Работа уже в вашем портфолио: ' || site || '#p/' || st.id
        || E'\nЭту ссылку можно приложить к резюме.\n\nMansap');

  -- Победитель выбран: одно письмо на решение, даже если выбор меняли туда и обратно.
  elsif p_kind = 'winner' then
    update public.submissions x set notified_win_at = now()
      where x.id = p_id and x.winner and x.notified_win_at is null
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', case when t.project_id is null then 'Mansap: сіз жеңдіңіз, «' else 'Mansap: жұмысыңыз қабылданды, «' end || t.title || '»',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» ' || case when t.project_id is null then 'сіздің шешіміңізді үздік деп таңдады' else 'командалық жобадағы сіздің бөлігіңізді қабылдады' end || '. Сыйақы: ' || case t.rw when 'money' then t.amt || ' теңге' when 'intern' then 'тағылымдама' else 'пікір және кейс' end || '.' || E'\n\n' || case when exists (select 1 from private.contacts c where c.user_id = st.id and c.share) then 'Компания сіздің байланысыңызды қазірдің өзінде көріп тұр.' else 'Компания сізбен хабарласа алуы үшін оған байланысыңызды ашыңыз.' end || E'\nКомпанияның байланысы және сыйақы мәртебесі: ' || site || '#portfolio' || E'\n\nСыйақыны компания береді. Mansap ақша қабылдамайды және аудармайды.\n\nMansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', case when t.project_id is null then 'Mansap: вы победили в задании «' else 'Mansap: вашу работу приняли, «' end || t.title || '»',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || case when t.project_id is null then ' выбрали ваше решение лучшим' else ' приняли вашу часть командного проекта' end || '. Награда: '
        || case t.rw when 'money' then t.amt || ' тенге' when 'intern' then 'стажировка' else 'отзыв и кейс' end || '.' || E'\n\n'
        || case when exists (select 1 from private.contacts c where c.user_id = st.id and c.share)
             then 'Компания уже видит ваш контакт.'
             else 'Откройте компании свой контакт, чтобы она могла с вами связаться.' end
        || E'\nКонтакт компании и статус награды: ' || site || '#portfolio'
        || E'\n\nНаграду выдаёт компания. Mansap деньги не принимает и не переводит.\n\nMansap');

  elsif p_kind = 'reward' then
    update public.submissions x set notified_reward_at = now()
      where x.id = p_id and x.winner and x.reward = 'given' and x.notified_reward_at is null
        and exists (select 1 from public.tasks y where y.id = x.task_id and y.org_id = me)
      returning * into s;
    if s.id is null then return null; end if;
    select * into t from public.tasks where id = s.task_id;
    select * into st from public.profiles where id = s.student_id;
    select email into addr from auth.users where id = s.student_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» сыйақы бергенін белгіледі',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» «' || t.title || '» тапсырмасы үшін сыйақы бергенін белгіледі.' || E'\n\n' || 'Алдыңыз ба? Растаңыз. Алмасаңыз, «Сыйақыны алмадым» түймесін басыңыз, біз анықтаймыз: ' || site || '#portfolio' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.co || '» отметили, что выдали награду',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' отметили, что выдали награду за задание «' || t.title || '».'
        || E'\n\nПолучили? Подтвердите. Не получили? Нажмите «Награду не получил», и мы разберёмся: ' || site || '#portfolio'
        || E'\n\nMansap');

  -- Команда собрана: письмо участнику (p_id роль). Просит компания или участник этой команды.
  elsif p_kind = 'team' then
    update private.members m set notified_ready_at = now()
      from public.projects pj
      where m.task_id = p_id and m.off_at is null and m.notified_ready_at is null and pj.id = m.project_id and pj.ready_at is not null
        and (pj.org_id = me or exists (select 1 from private.members y where y.project_id = pj.id and y.student_id = me and y.off_at is null))
      returning m.student_id into who;
    if who is null then return null; end if;
    select * into t from public.tasks where id = p_id;
    select * into j from public.projects where id = t.project_id;
    select * into st from public.profiles where id = who;
    select email into addr from auth.users where id = who;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда жиналды, «' || j.title || '»',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || j.title || '» жобасының (' || t.co || ') командасы жиналды, жұмысты бастауға болады.' || E'\n\n' || 'Сіздің рөліңіз: ' || t.title || E'\nТапсыру мерзімі: ' || to_char(t.dl, 'DD.MM.YYYY') || E'\n\n' || 'Қатысушылар және сіздің жұмыс бөлігіңіз: ' || site || '#portfolio' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда собрана, «' || j.title || '»',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || 'Команда проекта «' || j.title || '» (' || t.co || ') собрана, можно начинать.'
        || E'\n\nВаша роль: ' || t.title || E'\nСдать до: ' || to_char(t.dl, 'DD.MM.YYYY')
        || E'\n\nУчастники и ваша часть работы: ' || site || '#portfolio' || E'\n\nMansap');

  -- Команда собрана: письмо организации (p_id проект).
  elsif p_kind = 'team_org' then
    update public.projects pj set notified_ready_at = now()
      where pj.id = p_id and pj.ready_at is not null and pj.notified_ready_at is null
        and exists (select 1 from private.members y where y.project_id = pj.id and y.student_id = me and y.off_at is null)
      returning * into j;
    if j.id is null then return null; end if;
    select email into addr from auth.users where id = j.org_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда жиналды, «' || j.title || '»',
      'body', 'Сәлеметсіз бе!' || E'\n\n' || '«' || j.title || '» жобасының барлық рөлі алынды, команда жұмысқа кірісті. Жұмысқа берілген күн: ' || j.days || '.' || E'\n\n' || 'Қатысушылар және олардың жұмыстары: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: команда собрана, «' || j.title || '»',
      'body', 'Здравствуйте!' || E'\n\n' || 'Все роли в проекте «' || j.title || '» заняты, команда начинает работу. Дней на работу: ' || j.days || '.'
        || E'\n\nУчастники и их работы: ' || site || '#cabinet' || E'\n\nMansap');

  -- Организация освободила роль: письмо студенту (p_id роль).
  elsif p_kind = 'team_off' then
    update private.members m set notified_off_at = now()
      from public.projects pj
      where m.task_id = p_id and m.off_at is not null and m.notified_off_at is null and pj.id = m.project_id and pj.org_id = me
        and m.off_at = (select max(y.off_at) from private.members y where y.task_id = p_id)
      returning m.student_id, m.off_reason into who, why;
    if who is null then return null; end if;
    select * into t from public.tasks where id = p_id;
    select * into st from public.profiles where id = who;
    select email into addr from auth.users where id = who;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || t.title || '» рөліңіз босатылды',
      'body', 'Сәлеметсіз бе, ' || st.name || '!' || E'\n\n' || '«' || t.co || '» командалық жобадағы «' || t.title || '» рөліңізді босатты.' || E'\n\n' || 'Себебі: ' || why || E'\n\n' || 'Басқа тапсырмалар мен командалар: ' || site || '#tasks' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: ваша роль «' || t.title || '» освобождена',
      'body', 'Здравствуйте, ' || st.name || '!' || E'\n\n' || t.co || ' освободили вашу роль «' || t.title || '» в командном проекте.'
        || E'\n\nПричина: ' || why || E'\n\nДругие задания и команды: ' || site || '#tasks' || E'\n\nMansap');

  -- Задание одобрено или отклонено: письмо организации отправляет админ.
  elsif p_kind = 'review' then
    if not exists (select 1 from private.admins a where a.user_id = me) then return null; end if;
    update public.tasks x set notified_review_at = now()
      where x.id = p_id and x.review in ('approved', 'rejected') and x.reviewed_at is not null
        and (x.notified_review_at is null or x.notified_review_at < x.reviewed_at)
      returning * into t;
    if t.id is null then return null; end if;
    select email into addr from auth.users where id = t.org_id;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', case when t.review = 'approved' then 'Mansap: «' || t.title || '» тапсырмасы жарияланды' else 'Mansap: «' || t.title || '» тапсырмасын түзету керек' end,
      'body', 'Сәлеметсіз бе!' || E'\n\n' || case when t.review = 'approved' then 'Біз «' || t.title || '» тапсырмасын тексердік, студенттер оны таспада көріп тұр. Келесі тапсырмалар бірден жарияланады.' else 'Біз «' || t.title || '» тапсырмасын тексердік, әзірге оны жариялай алмаймыз.' || E'\n\n' || 'Себебі: ' || coalesce(t.review_note, '') || E'\n\n' || 'Тапсырманы түзетіп, қайта жіберіңіз.' end || E'\n\n' || 'Тапсырмаларыңыз: ' || site || '#cabinet' || E'\n\n' || 'Mansap'); end if;
    return jsonb_build_object('to', addr,
      'subject', case when t.review = 'approved' then 'Mansap: задание «' || t.title || '» опубликовано'
                      else 'Mansap: задание «' || t.title || '» нужно исправить' end,
      'body', 'Здравствуйте!' || E'\n\n' || case when t.review = 'approved'
          then 'Мы проверили задание «' || t.title || '», студенты уже видят его в ленте. Следующие задания будут публиковаться сразу.'
          else 'Мы проверили задание «' || t.title || '» и пока не можем его опубликовать.' || E'\n\nПричина: ' || coalesce(t.review_note, '')
            || E'\n\nИсправьте задание и отправьте его снова.' end
        || E'\n\nВаши задания: ' || site || '#cabinet' || E'\n\nMansap');

  -- Задание ждёт проверки: письмо админу.
  elsif p_kind = 'pending' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.tasks x set notified_pending_at = now()
      where x.id = p_id and x.org_id = me and x.review = 'pending'
        and (x.notified_pending_at is null or x.notified_pending_at < x.pending_at)
      returning * into t;
    if t.id is null then return null; end if;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: тапсырма тексеруде «' || t.title || '»',
      'body', '«' || t.co || '» ұйымы (' || (select email from auth.users where id = me) || ') тапсырманы тексеруге жіберді: «' || t.title || '».' || E'\n\n' || 'Мақұлдау немесе қабылдамау: ' || site || 'admin.html'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: задание на проверке «' || t.title || '»',
      'body', 'Организация «' || t.co || '» (' || (select email from auth.users where id = me) || ') отправила задание на проверку: «'
        || t.title || '».' || E'\n\nОдобрить или отклонить: ' || site || 'admin.html');

  elsif p_kind = 'new_org' then
    select value into addr from private.settings where key = 'admin_email';
    if addr is null then return null; end if;
    update public.profiles set notified_admin_at = now()
      where id = me and role = 'company' and notified_admin_at is null returning * into p;
    if p.id is null then return null; end if;
    if private.mail_kk(addr) then return jsonb_build_object('to', addr,
      'subject', 'Mansap: «' || p.name || '» ұйымы тіркелді',
      'body', '«' || p.name || '» ұйымы тіркелді (' || (select email from auth.users where id = me) || ').' || case when p.verified then E'\n\nОның тапсырмалары тексерусіз бірден жарияланады. Басқару беті: ' else E'\n\nОның алғашқы тапсырмасы сізге тексеруге келеді: ' end || site || 'admin.html'); end if;
    return jsonb_build_object('to', addr,
      'subject', 'Mansap: зарегистрировалась организация «' || p.name || '»',
      'body', 'Зарегистрировалась организация «' || p.name || '» (' || (select email from auth.users where id = me) || ').'
        || case when p.verified then E'\n\nЕё задания публикуются сразу, без проверки. Админка: ' else E'\n\nЕё первое задание придёт вам на проверку: ' end || site || 'admin.html');
  end if;
  return null;
end $$;

commit;
