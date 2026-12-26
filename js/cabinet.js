// ---------- кабинет: вкладки (D3) и страница оценки #review/<id> ----------
// Вкладки это маршруты #cabinet/<вкладка>. Содержимое собрано из прежних блоков: награда, контакт, команды, решения, портфолио, карта профессии.
let cabF='all'; // фильтр вкладки «Мои задания» у студента: all, wait, rated, end
const stat=(k,v)=>`<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
const ph=(t,p)=>`<h2 class="ph">${t}</h2>${p?`<p class="mut">${p}</p>`:''}`;
const notice=(tone,icon,title,text,btn)=>`<div class="notice ${tone}" role="status">${ic(icon)}<div><b>${title}</b>${text?`<p>${text}</p>`:''}</div>${btn||''}</div>`;
const mineSubs=()=>S.subs.filter(s=>s.stId===S.user.id).slice().reverse().map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(x=>x.t);
const kindOf=({s,t})=>t.out?'end':s.ev?'rated':'wait';
// Карточка студента и список студентов живут в одном блоке #pf-grid: в кабинете и в публичном портфолио он переезжает на своё место.
const hostPf=el=>{const g=$('pf-grid');if(g.parentNode!==el)el.appendChild(g)};
const taskLine=(t,ss)=>(t.out==='none'?L('Завершено без победителя'):t.shut&&ss.some(x=>x.ev?.win)?L('Завершено, победитель выбран'):t.shut?L('Приём закрыт'):t.closed?L('Срок прошёл ')+fdate(t.dl):L('Срок до ')+fdate(t.dl))+' · '+rwText(t);

function renderCabinet(){
  const u=S.user,co=u.role==='company',tab=route().tab,n=need();
  $('cab-sub').textContent=co?L('Ваши задания, присланные решения и отзывы студентам.'):L('Ваши решения, награда, портфолио и отзывы компаний.');
  $('cab-tabs').innerHTML=TABS[u.role].map(k=>{
    const on=k===tab,c=co?(k==='inbox'?n.inbox:k==='tasks'?n.late:0):(k==='tasks'?n.tasks:0),nm=TAB_NAME[u.role][k];
    return `<a role="tab" id="tab-${k}" href="#cabinet/${k}" aria-selected="${on}"${on?' aria-current="page"':''}${needL(nm,c)}>${nm}${bdg(c)}</a>`;
  }).join('');
  const pf=co?tab==='students':tab==='portfolio';
  $('cab').hidden=pf;$('cab-pf').hidden=!pf;
  if(pf){hostPf($('cab-pf'));$('cab').dataset.tab='';renderPortfolio();return}
  $('cab').setAttribute('aria-labelledby','tab-'+tab);
  // начатая оценка командной роли в этой вкладке не должна пропасть
  if($('cab').dataset.tab===tab&&dirtyIn($('cab')))return;
  $('cab').innerHTML=(co?CO:ST)[tab]();$('cab').dataset.tab=tab;
  fillContacts();
}

// ---------- студент ----------
const ST={
  // Награда и контакт, команды, просрочки, числа, «Для вас». Письма winner, reward и team ведут сюда.
  overview(){
    if(!loaded)return waiting();
    const all=mineSubs(),my=ints();
    let h=all.filter(x=>x.s.ev?.win&&x.s.ev.rwd!=='received').map(({s,t})=>L`<section class="panel won tone-biz"><h2 class="ph">${t.proj?L('Вашу работу приняли'):L('Вы победили в задании')}: «${tplOf(t).title}»</h2>${awardBox(s,t)}</section>`).join('');
    h+=contactPanel()+(team?.mine()||'');
    h+=all.filter(x=>!x.s.ev?.win&&late(x.t)).map(({s,t})=>{const c=claims[s.id],open=c&&!c.resolved_at;
      return notice('biz','triangle-alert',tplOf(t).title,subState(s,t),open||t.by===null?'':actBtn('used',s.id,L('Мою работу используют'),'flag'))}).join('');
    if(!all.length)h+=empty('folder-open',L('Решений пока нет'),L('Сдайте решение по заданию. Когда компания его оценит, работа появится в портфолио.'),'<a class="btn" href="#tasks">'+ic('search')+L('Найти задание')+'</a>');
    else h+=`<div class="stats">${stat(L('Сдано решений'),all.length)}${stat(L('Ждут оценки'),all.filter(x=>kindOf(x)==='wait').length)}${stat(L('Оценено'),all.filter(x=>x.s.ev).length)}${stat(L('Побед'),all.filter(x=>x.s.ev?.win).length)}</div>`;
    const done=new Set(all.map(x=>x.t.id)),open=S.tasks.filter(t=>live(t)&&!done.has(t.id)).reverse(),fitted=open.filter(t=>my.includes(tplOf(t).dir)).sort((a,b)=>fit(b)-fit(a)),rec=(fitted.length?fitted:open).slice(0,3);
    if(rec.length)h+=`<section><div class="head"><h2 class="ph">${fitted.length?L('Для вас'):L('Свежие задания')}</h2><a class="btn ghost" href="#tasks">${L('Все задания')}${ic('arrow-right')}</a></div><div class="tasks">${rec.map(taskCard).join('')}</div></section>`;
    return h;
  },
  // Все решения с фильтром. Награда и контакт победителя на обзоре.
  tasks(){
    if(!loaded)return waiting();
    const all=mineSubs(),F=[['all',L('Все')],['wait',L('Ждут оценки')],['rated',L('Оценены')],['end',L('Завершены')]],cnt=k=>k==='all'?all.length:all.filter(x=>kindOf(x)===k).length;
    const list=all.filter(x=>cabF==='all'||kindOf(x)===cabF),roles=teams?.people.filter(m=>m.st===S.user.id).length||0;
    return `<div class="filters" id="cab-f" role="group" aria-label="${L('Фильтр решений')}">${F.map(([k,l])=>`<button type="button" data-cf="${k}" class="${k===cabF?'on':''}" aria-pressed="${k===cabF}">${l}<b>${cnt(k)}</b></button>`).join('')}</div>`
      +(roles?`<p class="note tone-stu">${L('Вы участвуете в командных проектах: ')}${roles}. <a href="#cabinet/overview">${L('Открыть команды')}</a></p>`:'')
      +(list.length?`<div class="panel mysubs"><ul>${list.map(({s,t})=>{
        const c=claims[s.id],open=c&&!c.resolved_at;
        return L`<li><div><b>${tplOf(t).title}</b><span class="mut">${esc(t.co)} · сдано ${fdate(s.at)}</span>${s.ev?.win?`<p>${winPill(s.id)}</p>`:`<p${late(t)?' class="warn"':''}>${subState(s,t)}</p>`}${open?L('<p class="mut" style="font-size:15px">Обращение отправлено. Мы разберёмся и напишем вам на почту.</p>'):c?L('<p class="mut" style="font-size:15px">Обращение рассмотрено.</p>'):''}</div><div class="row"><a class="btn sm ghost" href="#task/${esc(t.id)}">${L('Открыть задание')}</a>${s.ev?.win||open||t.by===null?'':actBtn('used',s.id,L('Мою работу используют'),'flag')}</div></li>`}).join('')}</ul></div>`
        :all.length?empty('search',L('В этой группе пусто'),L('Выберите другую группу решений.'))
        :empty('folder-open',L('Решений пока нет'),L('Сдайте решение по заданию. Когда компания его оценит, работа появится в портфолио.'),'<a class="btn" href="#tasks">'+ic('search')+L('Найти задание')+'</a>'));
  },
  // Список в браузере (D4, вариант А): кнопка «Сохранить» на странице задания.
  saved(){
    if(!loaded)return waiting();
    const all=S.tasks.concat(EXAMPLES);fav.prune(all.map(t=>t.id));
    const list=fav.list().map(id=>all.find(t=>t.id===id)).filter(Boolean);
    return (list.length?`<div class="tasks">${list.map(t=>`<div class="saved">${taskCard(t)}<button type="button" class="btn ghost sm" data-fav="${esc(t.id)}" aria-pressed="true">${ic('bookmark','s16')}${L('Убрать из сохранённых')}</button></div>`).join('')}</div>`
      :empty('bookmark',L('Вы ещё ничего не сохраняли'),L('Нажмите «Сохранить» на странице задания.'),'<a class="btn" href="#tasks">'+ic('search')+L('Найти задание')+'</a>'))
      +`<p class="mut" style="font-size:15px;margin-top:16px">${L('Список хранится в этом браузере: на другом устройстве его не будет.')}</p>`;
  },
  // Отзывы компаний из оценок
  reviews(){
    if(!loaded)return waiting();
    const a=mineSubs().filter(x=>x.s.ev);
    return a.length?`<div class="works">${a.map(({s,t})=>L`<article class="work"><div class="row" style="justify-content:space-between"><b>${tplOf(t).title}</b>${scoreHtml(score(s.ev))}</div><span class="mut">${esc(t.co)} · ${fdate(s.at)}</span><div>${stars(score(s.ev))}</div><p class="quote">«${esc(s.ev.txt)}»</p></article>`).join('')}</div>`
      :empty('message-square-text',L('Отзывов пока нет'),L('Они появятся после первой оценки компании.'));
  },
  // Направления с оценкой от 4 и карта профессии
  skills(){
    if(!loaded)return waiting();
    const best={};mineSubs().forEach(({s,t})=>{if(!s.ev)return;const d=tplOf(t).dir,r=score(s.ev);if(r>=4&&!(best[d]>=r))best[d]=r});
    const d=Object.keys(best);
    return `<section class="panel"><h3>${L('Доказанные направления')}</h3>${d.length?`<div class="row" style="margin-top:12px">${d.map(k=>`<span class="pill tone-${DIR[k].c}">${ic(DIR[k].i,'s16')}${INTL[k]||L(k)} · ${best[k]}</span>`).join('')}</div>`:''}<p class="mut" style="font-size:15px;margin-top:12px">${d.length?L('Направление засчитано, когда компания оценила работу на 4 или выше.'):L('Пока таких нет: направление засчитывается, когда компания оценила работу на 4 или выше.')}</p></section>`+(career?.html()||'');
  },
  settings(){
    if(!loaded)return waiting();
    const my=ints();
    return contactPanel()+profileBox()
      +`<div class="panel share"><div><b>${L('Интересы')}</b><p class="mut" style="font-size:15px">${my.length?my.map(d=>esc(L(d))).join(', '):L('Не выбраны')}</p></div><button type="button" class="btn sm ghost" data-act="interests">${my.length?L('Изменить'):L('Выбрать')}</button></div>`
      +(prefs&&askChat?`<div class="panel share"><div><b>${L('Помощник')}</b><p class="mut" style="font-size:15px">${L('Расскажет о направлениях и подберёт задания под вас.')}</p></div><button type="button" class="btn sm ghost" data-act="chat">${ic('sparkles','s16')}${L('Спросить помощника')}</button></div>`:'');
  }
};
// Имя, почта и учёба только для чтения: база не даёт их менять (D6).
const profileBox=()=>{
  const u=S.user,co=u.role==='company';
  return `<section class="panel"><h3>${L('Профиль')}</h3><dl class="kv"><div><dt>${co?L('Название организации'):L('Имя и фамилия')}</dt><dd>${esc(u.name)}</dd></div>${u.email?`<div><dt>${L('Почта')}</dt><dd>${esc(u.email)}</dd></div>`:''}${!co&&u.study?`<div><dt>${L('Где учитесь')}</dt><dd>${esc(u.study)}</dd></div>`:''}</dl><p class="mut" style="font-size:15px">${L('Чтобы изменить, напишите в Telegram')} <a href="https://t.me/magnus1910" target="_blank" rel="noopener">@magnus1910<span class="sr">${L(' (откроется в новой вкладке)')}</span></a></p></section>`;
};

// ---------- компания ----------
// Карточка задания: шапка, итог, действия, ссылка на оценку.
function taskPanel(t,extra=''){
  const T=tplOf(t),ss=subsOf(t.id),ok=t.rev==='approved',un=ss.filter(s=>!s.ev).length;
  return `<div class="panel cabt tone-${DIR[T.dir].c}">
    <div class="row" style="justify-content:space-between"><div><span class="row" style="gap:10px"><span class="ico">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}</span><h3 style="margin-top:10px">${T.title}</h3><span class="mut">${taskLine(t,ss)}</span></div>${ok?'':`<span class="pill ${t.rev==='pending'?'tone-biz':''}">${ic(t.rev==='pending'?'clock':'x','s16')}${t.rev==='pending'?L('На проверке'):L('Отклонено')}</span>`}<span class="big"${ok?'':' hidden'}>${ss.length}<span class="mut" style="font-size:16px;font-weight:500;letter-spacing:0"> ${plural(ss.length,L('решение'),L('решения'),L('решений'))}</span></span></div>
    ${outcomeNote(t)}${t.rev==='rejected'?L`<div class="reject"><b>Почему отклонено</b><p>${esc(t.note)}</p><p class="mut" style="font-size:15px">Исправьте задание, и оно снова уйдёт на проверку.</p></div>`:''}
    ${t.mat?.length?L`<div><b>Материалы</b>${matList(t.mat)}</div>`:''}
    ${taskActs(t,ss.length)}${extra}
    ${ss.length?`<div class="row"><a class="btn sm${un?'':' ghost'}" href="#review/${esc(t.id)}">${ic('list-checks','s16')}${un?L`Оценить решения: ${un}`:L('Открыть решения')}</a></div>`:t.rev==='pending'?empty('clock',L('Проверяем задание'),L('Студенты его пока не видят. Когда проверим, пришлём письмо.')):t.rev==='rejected'?'':t.closed?empty('inbox',L('Решений нет'),L('Приём завершён. Задание можно повторить с новым сроком.')):empty('clock',L('Решений пока нет'),L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.','<a class="btn sm ghost" href="#create">'+ic('plus','s16')+L('Разместить ещё задание</a>'))}
  </div>`;
}
const coMine=()=>S.tasks.filter(t=>t.coId===S.user.id&&!t.proj).slice().reverse().sort((a,b)=>late(b)-late(a));
const coDone=t=>t.rev==='approved'&&(!!t.out||t.closed&&!subsOf(t.id).length);
const coSubs=()=>S.subs.map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(x=>x.t&&x.t.coId===S.user.id).reverse();
const noTasks=()=>empty('layout-template',L('Заданий пока нет'),L('Возьмите шаблон и поменяйте пару строк о бизнесе или создайте задание с чистого листа.'),'<a class="btn biz" href="#create">'+ic('layout-template')+L('Создать задание</a>'));
const CO={
  // «Требует действия»: письмо submitted ведёт сюда, кнопки идут на #review/<id>
  overview(){
    if(!loaded)return waiting();
    const mine=coMine(),ok=mine.filter(t=>t.rev==='approved'),un=t=>subsOf(t.id).filter(s=>!s.ev).length,tm=team?.cabinet()||'';
    if(!mine.length&&!tm)return contactPanel()+noTasks();
    const todo=[
      ...ok.filter(late).map(t=>notice('biz','triangle-alert',L`Подведите итог: срок был до ${fdate(t.by)}`,tplOf(t).title,`<a class="btn sm" href="#review/${esc(t.id)}">${L('Подвести итог')}</a>`)),
      ...ok.filter(t=>!t.out&&!late(t)&&un(t)).map(t=>notice('stu','list-checks',L`Ждут оценки: ${un(t)}`,tplOf(t).title,`<a class="btn sm" href="#review/${esc(t.id)}">${L('Оценить')}</a>`)),
      ...mine.filter(t=>t.rev==='rejected').map(t=>notice('err','x',L('Отклонено')+': '+tplOf(t).title,esc(t.note),actBtn('edit',t.id,L('Изменить'),'pencil-line'))),
      ...mine.filter(t=>t.rev==='pending').map(t=>notice('biz','clock',L('На проверке')+': '+tplOf(t).title,L('Студенты его пока не видят. Когда проверим, пришлём письмо.'))),
      ...ok.filter(t=>!t.out&&!t.closed&&!subsOf(t.id).length).slice(0,3).map(t=>notice('','clock',L('Решений пока нет')+': '+tplOf(t).title,L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.'))
    ];
    const n=ok.reduce((a,t)=>a+subsOf(t.id).length,0);
    return `<section><h2 class="ph">${L('Требует действия')}</h2><div class="cab">${todo.join('')||notice('stu','check',L('Сейчас ничего не ждёт вашего действия'),'')}<div><a class="btn biz" href="#create">${ic('plus')}${L('Разместить задание')}</a></div></div></section>`
      +`<div class="stats">${stat(L('Активных заданий'),ok.filter(t=>!t.out&&!t.shut&&!t.closed).length)}${stat(L('Решений всего'),n)}${stat(L('Ждут оценки'),ok.filter(t=>!t.out).reduce((a,t)=>a+un(t),0))}${stat(L('Завершено'),ok.filter(t=>t.out).length)}</div>`
      +contactPanel();
  },
  // Активные и на проверке, командные проекты
  tasks(){
    if(!loaded)return waiting();
    const tm=team?.cabinet()||'',a=coMine().filter(t=>!coDone(t));
    return tm||a.length?tm+a.map(t=>taskPanel(t)).join(''):noTasks();
  },
  // Полученные решения всех заданий: неоценённые сверху
  inbox(){
    if(!loaded)return waiting();
    const a=coSubs().sort((x,y)=>(!!x.s.ev-!!y.s.ev)||0);
    return a.length?`<div class="table">${a.map(({s,t})=>{const T=tplOf(t);
      return L`<div class="trow"><div class="who"><span class="ava" aria-hidden="true">${esc(ini(s.st))}</span><div><b>${esc(s.st)}</b><br><span class="mut">${T.title}</span></div></div><div class="mut">Сдано ${fdate(s.at)}</div><div>${s.ev?scoreHtml(score(s.ev)):L('<span class="pill tone-biz">Не оценено</span>')}</div><div class="act"><a class="btn sm${s.ev?' ghost':''}" href="#review/${esc(t.id)}">${s.ev?L('Открыть'):L('Оценить')}</a></div></div>`}).join('')}</div>`
      :empty('inbox',L('Решений пока нет'),L('Когда студенты сдадут решения, они появятся здесь. Неоценённые будут сверху.'),'<a class="btn sm ghost" href="#cabinet/tasks">'+L('К заданиям')+'</a>');
  },
  // Отзывы, которые написала компания
  reviews(){
    if(!loaded)return waiting();
    const a=coSubs().filter(x=>x.s.ev);
    return a.length?`<div class="works">${a.map(({s,t})=>L`<article class="work"><div class="row" style="justify-content:space-between"><b>${esc(s.st)}</b>${scoreHtml(score(s.ev))}</div><span class="mut">${tplOf(t).title} · ${fdate(s.at)}</span><div>${stars(score(s.ev))}</div><p class="quote">«${esc(s.ev.txt)}»</p><div class="row"><button class="btn sm ghost" data-pf="${esc(s.stId)}">Портфолио студента</button></div></article>`).join('')}</div>`
      :empty('message-square-text',L('Отзывов пока нет'),L('Здесь появятся отзывы, которые вы напишете студентам.'));
  },
  // Завершённые: победитель, «Повторить»
  history(){
    if(!loaded)return waiting();
    const a=coMine().filter(coDone);
    return a.length?a.map(t=>{const w=subsOf(t.id).find(s=>s.ev?.win);return taskPanel(t,w?`<p>${L`Победитель: ${esc(w.st)}`}</p>`:'')}).join('')
      :empty('clock',L('Завершённых заданий пока нет'),L('Когда вы выберете победителя или завершите задание, оно окажется здесь.'));
  },
  settings(){
    if(!loaded)return waiting();
    return contactPanel()+profileBox();
  }
};

// ---------- страница оценки #review/<id задания> ----------
// Блок одного задания из прежнего кабинета: решения, чек-лист, живая оценка, отзыв, победитель. Чужое или удалённое: «Не найдено».
function renderReview(){
  const u=S.user,t=S.tasks.find(x=>x.id===route().id&&x.coId===u.id),head=$('rv-head'),list=$('rv-list');
  if(!t){put(head,loaded?empty('search',L('Не найдено'),L('Такого задания среди ваших нет: оно удалено или ссылка неверна.'),'<a class="btn ghost sm" href="#cabinet/tasks">'+L('К заданиям')+'</a>'):waiting());patch(list,[]);return}
  const T=tplOf(t),ss=subsOf(t.id),ok=t.rev==='approved',un=ss.filter(s=>!s.ev).length;
  put(head,`<div class="panel cabt tone-${DIR[T.dir].c}">
    <div class="row" style="justify-content:space-between"><div><span class="row" style="gap:10px"><span class="ico">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}</span><h2 style="margin-top:10px">${T.title}</h2><span class="mut">${taskLine(t,ss)}</span></div>${ok?'':`<span class="pill ${t.rev==='pending'?'tone-biz':''}">${ic(t.rev==='pending'?'clock':'x','s16')}${t.rev==='pending'?L('На проверке'):L('Отклонено')}</span>`}</div>
    ${ss.length?`<p class="mut">${L`Оценено ${ss.length-un} из ${ss.length}`}</p>`:''}
    ${outcomeNote(t)}${t.rev==='rejected'?L`<div class="reject"><b>Почему отклонено</b><p>${esc(t.note)}</p><p class="mut" style="font-size:15px">Исправьте задание, и оно снова уйдёт на проверку.</p></div>`:''}
    ${t.mat?.length?L`<div><b>Материалы</b>${matList(t.mat)}</div>`:''}
    ${taskActs(t,ss.length)}</div>`);
  patch(list,ss.length?ss.map(s=>[s.id,subBlock(s,T,t)]):[['empty',t.rev==='pending'?empty('clock',L('Проверяем задание'),L('Студенты его пока не видят. Когда проверим, пришлём письмо.')):t.rev==='rejected'?'':t.closed?empty('inbox',L('Решений нет'),L('Приём завершён. Задание можно повторить с новым сроком.')):empty('clock',L('Решений пока нет'),L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.')]]);
  fillContacts();
}

// Что осталось сделать компании, чтобы подвести итог.
function outcomeNote(t){
  if(t.out==='none')return `<p class="quote" style="overflow-wrap:anywhere">${t.proj?L('Работа не подошла'):L('Никто не подошёл')}: ${esc(t.outNote)}</p>`;
  if(t.out||!t.by||!t.n||t.rev!=='approved')return '';
  if(late(t))return L`<div class="reject" role="status"><b>Подведите итог: срок был до ${fdate(t.by)}</b><p>${t.proj?L('Примите работу или нажмите «Работа не подошла».'):L('Выберите победителя или нажмите «Никто не подошёл».')} Пока итога нет, новые задания размещать нельзя.</p></div>`;
  if(t.proj)return L`<p class="note tone-biz">Оцените работу, затем примите её или объясните, что не подошло. Срок до ${fdate(t.by)}.</p>`;
  return t.closed?L`<p class="note tone-biz">Выберите победителя или отметьте «Никто не подошёл» до ${fdate(t.by)}. Студенты ждут ответа.</p>`:'';
}
const actBtn=(a,id,l,i,c)=>`<button type="button" class="btn sm ${c||'ghost'}" data-act="${a}" data-id="${esc(id)}">${i?ic(i,'s16'):''}${l}</button>`;
function taskActs(t,n){
  const ok=t.rev==='approved',a=[];
  if(!t.shut){
    a.push(n?actBtn('mats',t.id,L('Дополнить материалы'),'plus'):actBtn('edit',t.id,L('Изменить'),'pencil-line'));
    if(ok&&!late(t))a.push(actBtn('extend',t.id,L('Продлить срок'),'calendar'));
    if(ok)a.push(actBtn('close',t.id,L('Закрыть приём'),'x'));
  }
  if(ok&&n&&t.by&&!t.out)a.push(actBtn('nowin',t.id,L('Никто не подошёл'),'flag'));
  if(ok)a.push(actBtn('repeat',t.id,L('Повторить'),'copy'));
  if(!n)a.push(actBtn('del',t.id,L('Удалить')));
  return `<div class="row">${a.join('')}</div>${n&&!t.shut?L('<p class="mut" style="font-size:15px">Уже есть решения, поэтому условия, чек-лист и награду менять нельзя.</p>'):''}`;
}
// ---------- контакты и награда ----------
const contactLink=c=>c[0]==='@'?`<a href="https://t.me/${esc(c.slice(1))}" target="_blank" rel="noopener noreferrer">${esc(c)}</a>`:`<a href="tel:${esc(c)}">${esc(c)}</a>`;
function contactPanel(){
  if(!loaded)return '';
  const co=S.user.role==='company';
  return `<div class="panel share"><div><b>${co?L('Контакт для победителей'):L('Контакт для компаний')}</b><p class="mut" style="font-size:15px">${co?L('Его увидит победитель вашего задания и команда вашего проекта.'):contact&&!contact.share?L('Контакт сохранён, но компании его не увидят: вы не дали согласие.'):contact&&!contact.on_submit?L('Сейчас его увидит только компания, которая выберет вас победителем. Чтобы с вами могли связаться раньше, нажмите «Изменить».'):L('Его видят только компании, которым вы сдали решение. В портфолио контакта нет.')}${co||!teams?'':L(' Команде вы открываете его отдельно.')}</p>${contact?`<p style="overflow-wrap:anywhere"><b>${esc(contact.contact)}</b></p>`:''}</div><button type="button" class="btn sm${contact?' ghost':''}" data-act="contact">${contact?L('Изменить'):L('Указать контакт')}</button></div>`;
}
const wcCache={};
// Контакт второй стороны отдаёт только функция базы: владельцу задания и победителю.
function fillContacts(){
  document.querySelectorAll('[data-wc]').forEach(async el=>{
    const id=el.dataset.wc,co=S.user?.role==='company';
    try{
      const d=wcCache[id]||(wcCache[id]=await q(sb.rpc('winner_contact',{p_task:id})));
      el.innerHTML=d.contact?(co?(S.tasks.find(t=>t.id===id)?.proj?L('Контакт участника: '):L('Контакт победителя: ')):L('Контакт компании: '))+contactLink(d.contact):co?L('Студент ещё не открыл контакт'):L('Компания ещё не указала контакт');
    }catch(e){el.textContent=e.message==='not approved'?L('Контакт недоступен: ваша организация приостановлена'):L('Не удалось загрузить контакт. ')+(e.message==='network'?ERR.network:L('Обновите страницу'))}
  });
}
const RWST=[['waiting',L('Ожидает награды')],['given',L('Компания выдала')],['received',L('Студент подтвердил')]];
function awardBox(s,t){
  const co=S.user.role==='company',k=Math.max(0,RWST.findIndex(x=>x[0]===s.ev.rwd)),cl=claims[s.id],open=cl&&!cl.resolved_at;
  const acts=co?(k===0?actBtn('given',s.id,L('Отметить: награда выдана'),'check','biz'):''):(k===1?actBtn('got',s.id,L('Награду получил(а)'),'check',' '):'')+(k<2&&!open?actBtn('miss',s.id,L('Награду не получил(а)'),'flag'):'');
  return L`<div class="award"><b>Награда: ${esc(rwText(t))}</b>
    <ol class="steps3" aria-label="Статус награды">${RWST.map((x,i)=>`<li class="pill ${i<=k?'tone-stu':''}"${i===k?' aria-current="step"':''}>${i<=k?ic('check','s16'):''}${x[1]}</li>`).join('')}</ol>
    <p data-wc="${esc(s.task)}" style="overflow-wrap:anywhere">Загружаем контакт…</p>
    ${!co&&!contact?.share&&k<2?L`<p>Компания не видит ваш контакт. <button type="button" class="swap" data-act="contact">Открыть контакт</button></p>`:''}
    ${open?L('<p class="note tone-biz">Обращение отправлено. Мы разберёмся и напишем вам на почту.</p>'):cl&&k<2?L('<p class="mut" style="font-size:15px">Обращение рассмотрено. Если награды всё ещё нет, напишите снова.</p>'):''}
    ${acts?`<div class="row">${acts}</div>`:''}
    <p class="mut" style="font-size:15px">Награду выдаёт компания. Mansap деньги не принимает и не переводит.</p></div>`;
}
// Окно с вопросом: подтверждение или короткая форма. run получает форму, ошибка остаётся в окне.
let askNow=null;
function ask(o){
  askNow=o;
  $('dlg-body').innerHTML=`<h2 style="font-size:28px;padding-right:40px">${o.title}</h2><form class="form" id="ask-form">${o.body||''}<p class="err" id="a-err" role="alert" hidden></p>
    <div class="row"><button type="submit" class="btn${o.danger?' danger':''}">${o.ok}</button><button type="button" class="btn ghost" data-act="${o.no?'no-dlg':'cancel-dlg'}">${o.no||L('Отмена')}</button></div></form>`;
  $('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();
  ($('ask-form').querySelector('input,textarea')||$('ask-form').querySelector('[data-act]')).focus();
}
async function runAsk(f){
  const o=askNow;if(o.step?.(f))return;
  const go=f.querySelector('[type=submit]');$('a-err').hidden=true;busy(go,true,L('Сохраняем…'));
  try{await o.run(f)}catch(e){busy(go,false);if($('a-err')){$('a-err').textContent=errText(e);$('a-err').hidden=false}return}
  if(askNow===o)$('dlg').close();
  await sync(true);toast(o.done);o.after?.();
}
const one=async r=>{if(!(await q(r,'task')).length)throw new Error('not allowed')};
// Telegram или телефон в одном виде: @имя или +77011234567. Не похоже ни на что: null.
function normContact(v){
  v=v.trim();const tg=v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]+)\/?$/i)||v.match(/^@?([A-Za-z][A-Za-z0-9_]*)$/);
  if(tg)return tg[1].length>=4&&tg[1].length<=32?'@'+tg[1]:null;
  let d=v.replace(/[\s()-]/g,'');
  if(/^8\d{10}$/.test(d))d='+7'+d.slice(1);else if(/^7\d{10}$/.test(d))d='+'+d;else if(/^7\d{9}$/.test(d))d='+7'+d;
  return /^\+\d{10,15}$/.test(d)?d:null;
}
function askContact(after){
  const co=S.user.role==='company',c=contact||{};
  ask({title:co?L('Контакт для победителей'):L('Ваш контакт'),ok:L('Сохранить'),done:L('Контакт сохранён'),
    body:L`<label>Telegram или телефон<input id="a-con" maxlength="60" autocomplete="off" value="${esc(c.contact||'')}" placeholder="@name или +7 701 123 45 67"><span class="mut" style="font-weight:400">${co?L('Увидит победитель вашего задания и участники вашего командного проекта.'):L('Не показываем в ленте и портфолио.')} Чтобы удалить контакт, очистите поле.</span></label>
    ${co?'':L`<div class="checks"><label><input type="checkbox" id="a-share" ${c.on_submit||!c.contact?'checked':''}>Согласен(на) показать контакт компаниям, которым я сдаю решения</label><label><input type="checkbox" id="a-minor" ${c.minor?'checked':''}>Мне нет 18 лет</label></div>
    <p class="note tone-biz" id="a-parent" ${c.minor?'':'hidden'}>Вам нет 18: сначала покажите это родителям или законному представителю. Передавать контакт можно только с их согласия.</p>`}`,
    run:async f=>{
      const v=$('a-con').value.trim(),share=!!$('a-share')?.checked,n=v?normContact(v):'';
      if(n===null||!v&&share)throw new Error('bad contact');
      await q(sb.rpc('save_contact',{p_contact:n,p_share:share,p_minor:!!$('a-minor')?.checked,p_on_submit:!co&&share}));
    },after});
}
function askTask(a,t){
  const T=tplOf(t),up=x=>one(sb.from('tasks').update(x).eq('id',t.id).select('id'));
  if(a==='edit')return fillForm(t);
  if(a==='repeat')return fillForm(t,true);
  if(a==='del')return ask({title:L('Удалить задание?'),danger:true,ok:L('Удалить'),done:L('Задание удалено'),body:L`<p>«${T.title}» исчезнет навсегда. Вернуть его будет нельзя.</p>`,run:()=>one(sb.from('tasks').delete().eq('id',t.id).select('id'))});
  if(a==='close')return ask({title:L('Закрыть приём решений?'),ok:L('Закрыть приём'),done:L('Приём решений закрыт'),body:L`<p>Студенты больше не смогут сдать решение по заданию «${T.title}». Открыть приём снова нельзя.</p><p class="mut">Присланные решения останутся, их можно оценить.</p>`,run:()=>up({closed:true})});
  if(a==='extend'){
    const d=new Date(t.dl+'T12:00:00');d.setDate(d.getDate()+1);const min=[ymd(d),todayKZ()].sort()[1];
    return ask({title:L('Продлить срок'),ok:L('Продлить'),done:L('Срок продлён'),body:L`<label>Новый срок сдачи<input type="date" id="a-dl" required min="${min}" value="${min}"><span class="mut" style="font-weight:400">Сейчас: до ${fdate(t.dl)}</span></label>`,run:()=>{const v=$('a-dl').value;if(v<min)throw new Error('only extend');return up({dl:v})}});
  }
  if(a==='nowin'&&t.proj)return ask({title:L('Работа не подошла?'),ok:L('Завершить без награды'),done:L('Роль завершена, студент увидит ваш ответ'),
    body:L`<p>Роль «${T.title}» завершится без награды, но и использовать эту работу нельзя: она остаётся у автора.</p><label>Почему не подошла<textarea id="a-why" required minlength="10" maxlength="500" placeholder="Например, нет мобильной версии, как было в чек-листе"></textarea><span class="mut" style="font-weight:400">Причину увидит студент. Сначала поставьте оценку и напишите отзыв.</span></label>`,
    run:()=>q(sb.rpc('finish_without_winner',{p_task:t.id,p_reason:$('a-why').value}))});
  if(a==='nowin')return ask({title:L('Никто не подошёл?'),ok:L('Завершить без победителя'),done:L('Задание завершено, студенты увидят ваш ответ'),
    body:L`<p>Задание «${T.title}» завершится без победителя. Награду выдавать не нужно, но и использовать присланные работы нельзя: они остаются у авторов.</p><label>Почему никто не подошёл<textarea id="a-why" required minlength="10" maxlength="500" placeholder="Например, посты хорошие, но не в нашем стиле"></textarea><span class="mut" style="font-weight:400">Причину увидят студенты. Каждое решение должно быть уже оценено.</span></label>`,
    run:()=>q(sb.rpc('finish_without_winner',{p_task:t.id,p_reason:$('a-why').value}))});
  const old=t.mat||[];
  if(old.length>=5)return toast(L('В задании уже 5 ссылок, это максимум'));
  ask({title:L('Дополнить материалы'),ok:L('Добавить'),done:L('Материалы добавлены'),body:L`${old.length?L`<div><b>Уже есть</b>${matList(old)}</div>`:''}<div id="a-mrows" class="mats" data-max="${5-old.length}">${matRow()}</div><button type="button" class="btn sm ghost" data-madd="a-mrows" style="justify-self:start">Добавить ссылку</button><p class="mut" style="font-size:15px">Откройте доступ «всем, у кого есть ссылка». Ссылки видят все посетители сайта, не выкладывайте секретные документы.</p>`,
    run:()=>{const m=readMats($('a-mrows'));if(!m.length)throw new Error('bad material');return up({materials:[...old,...m]})}});
}
function askSub(a,s){
  const t=S.tasks.find(x=>x.id===s.task),T=tplOf(t),rpc=(f,x)=>q(sb.rpc(f,{p_sub:s.id,...x}));
  const cur=S.subs.find(x=>x.task===s.task&&x.ev?.win);
  if(a==='win'&&t.proj)return ask({title:L('Принять работу?'),ok:L('Принять'),done:L('Работа принята. Студент получит письмо'),after:()=>window.confetti?.(),
    body:L`<p>Участник: <b>${esc(s.st)}</b><br>Роль: «${T.title}»<br>Награда: <b>${esc(rwText(t))}</b></p><p class="mut">Роль завершится. Права на работу перейдут вам после выдачи награды. Награду выдаёте вы: Mansap деньги не принимает и не переводит.</p>`,
    run:async()=>{await rpc('choose_winner');notify('winner',s.id)}});
  if(a==='win')return ask({title:cur?L('Сменить победителя?'):L('Выбрать победителя?'),ok:cur?L('Сменить'):L('Выбрать'),done:cur?L('Победитель изменён. Студент получит письмо'):L('Победитель выбран, задание завершено. Студент получит письмо'),after:()=>window.confetti?.(),
    body:L`<p>Победитель: <b>${esc(s.st)}</b><br>Награда: <b>${esc(rwText(t))}</b><br>Задание: «${T.title}»</p>${cur?L`<p>Сейчас выбран(а) ${esc(cur.st)}. Этот студент перестанет быть победителем.</p>`:''}${t.shut?'':L('<p>Задание завершится: новые решения сдать будет нельзя. Уже присланные можно оценить.</p>')}<p class="mut">Сменить победителя можно, пока вы не отметите награду выданной. Награду выдаёте вы: Mansap деньги не принимает и не переводит.</p>`,
    run:async()=>{await rpc('choose_winner');notify('winner',s.id)}});
  if(a==='given')return ask({title:L('Награда выдана?'),ok:L('Да, выдана'),done:L('Отметили. Студент получит письмо и подтвердит'),body:L`<p><b>${esc(s.st)}</b> получит просьбу подтвердить: ${esc(rwText(t))}.</p><p class="mut">После этого сменить победителя нельзя.</p>`,run:async()=>{await rpc('reward_given');notify('reward',s.id)}});
  if(a==='got')return ask({title:L('Награду получили?'),ok:L('Да, получил(а)'),done:L('Спасибо, отметили'),body:L`<p>${esc(t.co)}: ${esc(rwText(t))}. Отменить подтверждение нельзя.</p>`,run:()=>rpc('reward_received')});
  if(a==='used')return ask({title:L('Вашу работу используют?'),ok:L('Отправить'),done:L('Обращение отправлено. Мы разберёмся'),body:L`<p>${t.proj?L('Компания не приняла вашу часть'):L('Вы не победили в задании')} «${T.title}», а компания всё равно взяла вашу работу? Так нельзя. У нас сохранены само решение и дата: ${fdate(s.at)}.</p><label>Где используют работу<textarea id="a-txt" required minlength="10" maxlength="1000" placeholder="Например, мой пост стоит в их Instagram. Ссылка: https://"></textarea><span class="mut" style="font-weight:400">Приложите ссылку, если она есть. Обращение увидит только администратор Mansap, компания его не увидит.</span></label>`,run:()=>rpc('use_claim',{p_comment:$('a-txt').value})});
  ask({title:L('Награду не получили?'),ok:L('Отправить'),done:L('Обращение отправлено. Мы разберёмся'),body:L`<label>Что случилось<textarea id="a-txt" maxlength="1000" placeholder="Например, компания не отвечает уже неделю"></textarea><span class="mut" style="font-weight:400">Обращение увидит только администратор Mansap, компания его не увидит.</span></label>`,run:()=>rpc('reward_missing',{p_comment:$('a-txt').value})});
}
function onAct(b){
  const a=b.dataset.act,id=b.dataset.id;
  if(a==='cancel-dlg')return $('dlg').close();
  if(a==='no-dlg'){$('dlg').close();return askNow.skip()}
  if(a==='interests')return ints().length||!prefs||!askChat?askInterests():askChat();
  if(a==='chat')return askChat();
  if(a==='career')return career.pick();
  if(a==='career-set')return career.set(id,b);
  if(a.startsWith('team-'))return team.act(a.slice(5),id,b);
  if(a==='sv-back')return askNow.back($('ask-form'));
  if(a==='own-ex')return ownExample();
  if(a==='lint-dir'){$('c-dir').value=lintDir;ownHints();return showLint()}
  if(a==='ai-check')return aiCheck();
  if(a==='ai-use')return aiUse();
  if(a==='reload'){loadErr=false;render();return sync(true)}
  if(a==='cancel'){resetForm();location.hash='cabinet/tasks';return}
  if(a==='contact')return askContact();
  const s=S.subs.find(x=>x.id===id),t=S.tasks.find(x=>x.id===id);
  if(s)askSub(a,s);else if(t)askTask(a,t);
}
function subContent(s){
  if(s.kind==='link'){const url=String(s.content).split(/\s/)[0];return `<div class="content"><a href="${/^https?:\/\//i.test(url)?esc(url):'#'}" target="_blank" rel="noopener noreferrer">${esc(s.content)}</a></div>`}
  if(s.kind==='file'){const ok=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z]{3,4}$/.test(s.file||'');return `<div class="content">${ok?`<a class="filel" href="${SB_URL}/storage/v1/object/public/works/${s.file}" target="_blank" rel="noopener noreferrer">${ic('file-text')}<span>${esc(s.content)}</span></a>`:esc(s.content)}</div>`}
  return `<div class="content">${esc(s.content)}</div>`;
}
let reeval=null;
function subBlock(s,T,t){
  // Участник команды открывает контакт отдельным согласием, оно действует и после сдачи.
  const con=t.proj&&teams?.people.find(m=>m.task===t.id&&m.st===s.stId)?.contact||stContacts[s.stId];
  const head=L`<div class="row" style="justify-content:space-between"><b>${esc(s.st)}</b><span class="mut" style="font-size:15px">сдано ${fdate(s.at)}</span></div>${s.ev?.win?'':`<p style="overflow-wrap:anywhere">${con?L('Связаться: ')+contactLink(con):`<span class="mut">${t.proj?L('Студент не открыл контакт'):L('Студент не указал контакт для связи')}</span>`}</p>`}`;
  if(s.ev&&reeval!==s.id)return L`<div class="sub">${head}${subContent(s)}
    <div class="row" style="justify-content:space-between"><span class="row">${scoreHtml(score(s.ev))}${stars(score(s.ev))}</span>${s.ev.win?(t.proj?L`<span class="pill solid tone-stu">${ic('check','s16')}Принято</span>`:winPill(s.id)):''}</div>
    <p class="quote">«${esc(s.ev.txt)}»</p>
    <div class="row"><button class="btn sm ghost" data-pf="${esc(s.stId)}">Портфолио студента</button><button class="btn sm ghost" data-reeval="${esc(s.id)}">Изменить оценку</button>${!s.ev.win&&!subsOf(t.id).some(x=>x.ev?.win&&x.ev.rwd!=='waiting')?actBtn('win',s.id,t.proj?L('Принять работу'):L('Выбрать победителем'),t.proj?'check':'trophy','biz'):''}</div>${s.ev.win?awardBox(s,t):''}</div>`;
  const ev=s.ev||{c:[],txt:''};
  return L`<form class="sub" data-eval="${esc(s.id)}">${head}${subContent(s)}
    <div class="checks">${T.checks.map((c,i)=>`<label><input type="checkbox" name="c${i}" ${ev.c[i]?'checked':''}>${c}</label>`).join('')}</div>
    <div class="live" aria-live="polite"><span class="mut" style="font-size:15px">Оценка сейчас</span><span class="score" data-live="${score({c:T.checks.map((_,i)=>ev.c[i]?1:0)})}">${score({c:T.checks.map((_,i)=>ev.c[i]?1:0)})}<small>/ 5</small></span>${stars(score({c:T.checks.map((_,i)=>ev.c[i]?1:0)}))}</div>
    <label class="form" style="gap:6px;font-size:15px;font-weight:500">Отзыв студенту<textarea name="txt" required placeholder="Что получилось хорошо, что улучшить">${esc(ev.txt)}</textarea></label>
    <button class="btn" type="submit" style="justify-self:start">Сохранить оценку</button></form>`;
}
