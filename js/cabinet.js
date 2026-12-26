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
  $('cab-sub').textContent=co?u.name+' · '+L('Организация'):L('Ваши решения, награда, портфолио и отзывы компаний.');
  const pf=co?tab==='students':tab==='portfolio',pan=pf?'cab-pf':'cab';
  $('cab-tabs').innerHTML=TABS[u.role].map(k=>{
    const on=k===tab,c=co?(k==='inbox'?n.inbox:k==='tasks'?n.late:0):(k==='tasks'?n.tasks:0),nm=TAB_NAME[u.role][k];
    const sv=!co&&k==='saved'&&fav.count()?`<span class="cnt">${fav.count()}</span>`:'';
    return `<a role="tab" id="tab-${k}" href="#cabinet/${k}" aria-selected="${on}" aria-controls="${pan}" tabindex="${on?0:-1}"${on?' aria-current="page"':''}${needL(nm,c)}>${nm}${bdg(c)}${sv}</a>`;
  }).join('');
  $('cab').hidden=pf;$('cab-pf').hidden=!pf;
  $('cab-pf').dataset.role=u.role;
  if(pf){hostPf($('cab-pf'));$('cab-pf').setAttribute('role','tabpanel');$('cab-pf').setAttribute('aria-labelledby','tab-'+tab);$('cab').dataset.tab='';renderPortfolio();return}
  $('cab-pf').removeAttribute('role');
  $('cab').setAttribute('aria-labelledby','tab-'+tab);$('cab').dataset.role=u.role;
  // начатая оценка командной роли в этой вкладке не должна пропасть
  if($('cab').dataset.tab===tab&&dirtyIn($('cab')))return;
  const fa=document.activeElement,fk=fa?.closest?.('#cab-f')&&(fa.dataset.cf||fa.dataset.cof); // чип фильтра в фокусе: после перерисовки фокус остаётся на нём
  const html=(co?CO:ST)[tab]();
  put($('cab'),html);
  $('cab').dataset.tab=tab;
  if(fk)$('cab').querySelector(`[data-cf="${fk}"],[data-cof="${fk}"]`)?.focus({preventScroll:true});
  fillContacts();
}

// ---------- студент ----------
// Статус решения глазами студента: словарь PAGE_STRUCTURE §0, всегда значок и слово.
function stStatus(s,t){
  const P=(l,i,c)=>({l,i,c:c||''});
  if(s.ev?.win)return t.proj?P(L('Принято'),'check','tone-stu'):P(L('Победитель'),'trophy','tone-biz');
  if(t.out==='winner')return P(L('Выбран другой победитель'),'flag');
  if(t.out==='none')return P(L('Завершено без победителя'),'flag');
  if(s.ev)return P(L('Оценено'),'check','tone-stu');
  return P(L('Ждёт оценки'),'clock','tone-biz');
}
const srS=k=>`<h2 class="sr">${TAB_NAME.student[k]}</h2>`;
const stFind=()=>'<a class="btn sm ghost" href="#tasks">'+ic('search','s16')+L('Найти задание')+'</a>';
const stNone=()=>empty('folder-open',L('Вы пока ничего не сдавали'),L('Выберите задание, сдайте решение, и компания оценит его по чек-листу.'),stFind());
// Строка вкладки «Мои задания»: задание, компания, дата, статус со строкой subState, действия (в том числе «Мою работу используют» и «Награду не получил(а)»).
function stRow({s,t}){
  const c=claims[s.id],open=c&&!c.resolved_at,win=s.ev?.win,st=stStatus(s,t),k=win?Math.max(0,RWST.findIndex(x=>x[0]===s.ev.rwd)):0,lt=!win&&late(t);
  const note=open?L('Обращение отправлено. Мы разберёмся и напишем вам на почту.'):c?L('Обращение рассмотрено.'):'';
  const acts=win?(k===1?actBtn('got',s.id,L('Награду получил(а)'),'check',' '):'')+(k<2&&!open?actBtn('miss',s.id,L('Награду не получил(а)'),'flag'):'')
    :open||t.by===null?'':actBtn('used',s.id,L('Мою работу используют'),'flag');
  return L`<div class="trow sc-row" data-s="${esc(s.id)}"><div class="sc-t"><b>${tplOf(t).title}</b><p class="sc-mt mut"><span>${esc(t.co)}</span><span>Сдано ${fdate(s.at)}</span></p></div><div class="sc-s"><span class="sc-p">${taskPill(st)}${s.ev?scoreHtml(score(s.ev)):''}</span><p class="${lt?'sc-late':'mut'}">${lt?ic('triangle-alert','s16'):''}${win?RWST[k][1]:subState(s,t)}</p>${note?`<p class="mut">${note}</p>`:''}</div><div class="act sc-act"><a class="btn sm ghost" href="#task/${esc(t.id)}">${L('Открыть задание')}</a>${acts}</div></div>`;
}
const ST={
  // Порядок фиксирован (письма winner, reward и team ведут сюда): победа с контактом и наградой, команды, просрочки компаний, три числа, «Для вас».
  overview(){
    if(!loaded)return waiting();
    const all=mineSubs(),my=ints();
    let h=all.filter(x=>x.s.ev?.win&&x.s.ev.rwd!=='received').map(({s,t})=>L`<section class="card sc-win tone-biz" aria-labelledby="sc-w-${esc(s.id)}"><div class="sc-wh">${ic('trophy')}<div><h2 class="ph" id="sc-w-${esc(s.id)}">${t.proj?L('Вашу работу приняли'):L('Вы победили в задании')}: «${tplOf(t).title}»</h2><p class="mut">${esc(t.co)}</p></div></div>${awardBox(s,t)}</section>`).join('');
    h+=team?.mine()||'';
    h+=all.filter(x=>!x.s.ev?.win&&late(x.t)).map(({s,t})=>{const c=claims[s.id],open=c&&!c.resolved_at;
      return notice('biz','triangle-alert',tplOf(t).title,subState(s,t),open||t.by===null?'':actBtn('used',s.id,L('Мою работу используют'),'flag'))}).join('');
    if(!all.length)h+=stNone();
    else h+=`<div class="stats">${stat(L('Сдано решений'),all.length)}${stat(L('Оценено'),all.filter(x=>x.s.ev).length)}${stat(L('Побед'),all.filter(x=>x.s.ev?.win).length)}</div>`;
    if(!contact?.share)h+=contactPanel(); // контакт не открыт: компании не смогут связаться
    const done=new Set(all.map(x=>x.t.id)),rec=S.tasks.filter(t=>live(t)&&!done.has(t.id)&&my.includes(tplOf(t).dir)).reverse().sort((a,b)=>fit(b)-fit(a)).slice(0,3);
    if(rec.length)h+=`<section class="sc-sec" aria-labelledby="sc-rec"><div class="sc-hd"><h2 class="ph" id="sc-rec">${L('Для вас')}</h2><a class="btn sm ghost" href="#tasks">${L('Все задания')}${ic('arrow-right','s16')}</a></div><div class="tasks">${rec.map(t=>taskCard(t)).join('')}</div></section>`;
    return h;
  },
  // Все решения с фильтром. Награда и контакт победителя на обзоре, действия с наградой и «Мою работу используют» в строке.
  tasks(){
    if(!loaded)return waiting();
    const all=mineSubs(),tm=team?.mine()||'',tmN=(tm.match(/class="panel tm-p/g)||[]).length;
    if(!all.length&&!tm)return srS('tasks')+stNone();
    const F=[['all',L('Все')],['wait',L('Ждут оценки')],['rated',L('Оценены')],['end',L('Завершены')],['team',L('Команды')]],cnt=k=>k==='all'?all.length:k==='team'?tmN:all.filter(x=>kindOf(x)===k).length;
    const list=all.filter(x=>cabF==='team'?x.t.proj:cabF==='all'||kindOf(x)===cabF);
    return srS('tasks')+`<div class="filters" id="cab-f" role="group" aria-label="${L('Фильтр решений')}">${F.map(([k,l])=>`<button type="button" data-cf="${k}" class="${k===cabF?'on':''}" aria-pressed="${k===cabF}">${l}<b>${cnt(k)}</b></button>`).join('')}</div>`
      +(cabF==='team'?tm:'')
      +(list.length?`<div class="table sc-table">${list.map(stRow).join('')}</div>`
        :cabF==='team'&&tm?'':empty('search',L('В этой группе пусто'),L('Выберите другую группу решений.'),`<button type="button" class="btn sm ghost" data-cf="all">${L('Показать все')}</button>`));
  },
  // Список в браузере (D4, вариант А): кнопка «Сохранить» на странице задания.
  saved(){
    if(!loaded)return waiting();
    const all=S.tasks.concat(EXAMPLES);fav.prune(all.map(t=>t.id));
    const list=fav.list().map(id=>all.find(t=>t.id===id)).filter(Boolean);
    return srS('saved')+(list.length?`<div class="tasks">${list.map(t=>`<div class="sc-sv">${taskCard(t)}<button type="button" class="btn sm quiet" data-fav="${esc(t.id)}">${ic('x','s16')}${L('Убрать')}</button></div>`).join('')}</div>`
      :empty('bookmark',L('Здесь будут сохранённые задания'),L('Нажмите «Сохранить» на странице задания.'),stFind()))
      +`<p class="sc-note">${L('Список хранится в этом браузере: на другом устройстве его не будет.')}</p>`;
  },
  // Отзывы компаний из оценок
  reviews(){
    if(!loaded)return waiting();
    const a=mineSubs().filter(x=>x.s.ev);
    return srS('reviews')+(a.length?`<div class="sc-list">${a.map(({s,t})=>`<article class="card sc-rev"><div class="sc-rh"><h3>${tplOf(t).title}</h3>${taskPill(stStatus(s,t))}</div><p class="sc-mt mut"><span>${esc(t.co)}</span><span>${L`Сдано ${fdate(s.at)}`}</span></p><div class="sc-rs">${scoreHtml(score(s.ev))}${stars(score(s.ev))}</div><p class="quote">«${esc(s.ev.txt)}»</p></article>`).join('')}</div>`
      :empty('message-square-text',L('Отзывов пока нет'),L('Они появятся, когда компания оценит вашу работу.'),mineSubs().length?'<a class="btn sm ghost" href="#cabinet/tasks">'+L('К моим заданиям')+'</a>':stFind()));
  },
  // Направления с оценкой от 4 и карта профессии
  skills(){
    if(!loaded)return waiting();
    const best={};mineSubs().forEach(({s,t})=>{if(!s.ev)return;const d=tplOf(t).dir,r=score(s.ev);if(r>=4&&!(best[d]>=r))best[d]=r});
    const d=Object.keys(best);
    return srS('skills')+(d.length?`<section class="card sc-sk" aria-labelledby="sc-sk-h"><h2 class="ph" id="sc-sk-h">${L('Доказанные направления')}</h2><div class="row">${d.map(k=>`<span class="pill tone-${DIR[k].c}">${ic(DIR[k].i,'s16')}${INTL[k]||L(k)} · ${best[k]}</span>`).join('')}</div><p class="mut">${L('Направление засчитано, когда компания оценила работу на 4 или выше.')}</p></section>`
      :empty('graduation-cap',L('Навыки появятся после первой оценки от 4'),L('Направление засчитывается, когда компания оценила работу на 4 или выше.'),stFind()))+(career?.html()||'');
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
// Статус задания глазами компании: словарь PAGE_STRUCTURE §0, всегда значок и слово.
function coStatus(t){
  const P=(l,i,c)=>({l,i,c:c||''}),n=subsOf(t.id).length;
  if(t.rev==='pending')return P(L('На проверке'),'clock','tone-biz');
  if(t.rev==='rejected')return P(L('Отклонено'),'x','danger');
  if(t.out==='none')return P(t.proj?L('Работа не подошла'):L('Завершено без победителя'),'flag');
  if(t.out==='winner')return t.proj?P(L('Принято'),'check','tone-stu'):P(L('Завершено, победитель выбран'),'trophy');
  if(t.closed&&n&&t.by)return P(L('Подведите итог до ')+fdate(t.by),'triangle-alert',late(t)?'danger':'tone-biz');
  if(t.shut)return P(L('Приём закрыт'),'x');
  if(t.closed)return P(L('Срок прошёл ')+fdate(t.dl),'triangle-alert');
  return P(L('Приём до ')+fdate(t.dl),'clock','tone-stu');
}
const nb=(tone,icon,html)=>`<div class="notice ${tone}" role="status">${ic(icon)}<div>${html}</div></div>`;
const sr2=k=>`<h2 class="sr">${TAB_NAME.company[k]}</h2>`;
// Что компании осталось сделать с итогом: то же, что говорил outcomeNote, но в виде уведомления.
function rvNote(t){
  if(t.rev!=='approved')return '';
  if(t.out==='none')return nb('','flag',`<b>${t.proj?L('Работа не подошла'):L('Никто не подошёл')}</b><p>${esc(t.outNote)}</p>`);
  if(t.out||!t.by||!t.n)return '';
  if(late(t))return nb('biz','triangle-alert',`<b>${L`Подведите итог: срок был до ${fdate(t.by)}`}</b><p>${t.proj?L('Примите работу или нажмите «Работа не подошла».'):L('Выберите победителя или нажмите «Никто не подошёл».')} ${L('Пока итога нет, новые задания размещать нельзя.')}</p>`);
  if(t.proj)return nb('biz','clock',L`Оцените работу, затем примите её или объясните, что не подошло. Срок до ${fdate(t.by)}.`);
  return t.closed?nb('biz','clock',L`Выберите победителя или отметьте «Никто не подошёл» до ${fdate(t.by)}. Студенты ждут ответа.`):'';
}
// Задание без решений, на проверке или отклонено: что с ним происходит.
function coWait(t,n){
  if(t.rev==='pending')return nb('biz','clock',`<b>${L('Проверяем задание')}</b><p>${L('Студенты его пока не видят. Когда проверим, пришлём письмо.')}</p>`);
  if(t.rev==='rejected')return nb('err','x',`<b>${L('Почему отклонено')}</b><p>${esc(t.note)}</p><p>${L('Исправьте задание, и оно снова уйдёт на проверку.')}</p>`);
  if(n||t.out)return '';
  return `<p class="cb-hint">${t.closed?L('Приём завершён. Задание можно повторить с новым сроком.'):L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.'}</p>`;
}
const coMats=t=>t.mat?.length?`<details class="cb-mat"><summary>${L('Материалы')}: ${t.mat.length}${ic('chevron-down','s16')}</summary>${matList(t.mat)}</details>`:'';
// Меню «Ещё»: остальные действия с заданием (details: кнопка, Esc и клик снаружи закрывают).
function coMore(t,n,parts){
  if(!parts.length)return '';
  return `<details class="cb-more"><summary class="btn sm ghost">${L('Ещё')}${ic('chevron-down','s16')}<span class="sr">: ${esc(plainText(tplOf(t).title))}</span></summary><div class="cb-menu">${parts.map(x=>x[1]).join('')}${n&&!t.shut?`<p class="hint">${L('Уже есть решения, поэтому условия, чек-лист и награду менять нельзя.')}</p>`:''}</div></details>`;
}
// Карточка задания: название, статус, числа, что делать дальше; редкие действия в «Ещё».
function coCard(t,x=''){
  const T=tplOf(t),ss=subsOf(t.id),n=ss.length,un=ss.filter(s=>!s.ev).length,ok=t.rev==='approved',parts=taskParts(t,n);
  const rv=n?`<a class="btn sm${un?'':' ghost'}" href="#review/${esc(t.id)}">${ic('list-checks','s16')}${un?L`Оценить решения: ${un}`:L('Открыть решения')}</a>`:'';
  const first=!rv&&parts.length?parts[0][1]:'',rest=parts.slice(first?1:0);
  const meta=[ok?n+' '+plural(n,L('решение'),L('решения'),L('решений')):'',L`Награда: ${rwText(t)}`].filter(Boolean).join(' · ');
  return `<article class="card cb-task tone-${DIR[T.dir].c}" data-t="${esc(t.id)}">
    <div class="cb-th"><span class="tile">${ic(DIR[T.dir].i)}</span><div class="cb-tt"><h3>${T.title}</h3><p class="cb-meta">${meta}</p></div>${taskPill(coStatus(t))}</div>
    ${rvNote(t)}${coWait(t,n)}${x}${coMats(t)}
    <div class="cb-ta">${rv}${first}${coMore(t,n,rest)}</div></article>`;
}
function taskParts(t,n){
  const ok=t.rev==='approved',a=[];
  if(!t.shut){
    a.push([n?'mats':'edit',n?actBtn('mats',t.id,L('Дополнить материалы'),'plus'):actBtn('edit',t.id,L('Изменить'),'pencil-line')]);
    if(ok&&!late(t))a.push(['extend',actBtn('extend',t.id,L('Продлить срок'),'calendar')]);
    if(ok)a.push(['close',actBtn('close',t.id,L('Закрыть приём'),'x')]);
  }
  if(ok&&n&&t.by&&!t.out)a.push(['nowin',actBtn('nowin',t.id,t.proj?L('Работа не подошла'):L('Никто не подошёл'),'flag')]);
  if(ok)a.push(['repeat',actBtn('repeat',t.id,L('Повторить'),'copy')]);
  if(!n)a.push(['del',actBtn('del',t.id,L('Удалить'))]);
  return a;
}
const coMine=()=>S.tasks.filter(t=>t.coId===S.user.id&&!t.proj).slice().reverse().sort((a,b)=>late(b)-late(a));
const coDone=t=>t.rev==='approved'&&(!!t.out||t.closed&&!subsOf(t.id).length);
const coSubs=()=>S.subs.map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(x=>x.t&&x.t.coId===S.user.id).reverse();
const noTasks=()=>empty('layout-template',L('Заданий пока нет'),L('Возьмите шаблон и поменяйте пару строк о бизнесе или создайте задание с чистого листа.'),'<a class="btn biz" href="#create">'+ic('layout-template')+L('Создать задание</a>'));
// Значок решения глазами компании: «Не оценено», «Оценено», «Победитель» (у роли команды «Принято»).
const subPill=(s,t)=>!s.ev?`<span class="pill tone-biz">${ic('clock','s16')}${L('Не оценено')}</span>`
  :s.ev.win?(t.proj?`<span class="pill tone-stu">${ic('check','s16')}${L('Принято')}</span>`:`<span class="pill tone-biz">${ic('trophy','s16')}${L('Победитель')}</span>`)
  :`<span class="pill tone-stu">${ic('check','s16')}${L('Оценено')}</span>`;
let coF='all'; // фильтр вкладки «Решения»: all, new, done
const CO={
  // «Требует действия»: письмо submitted ведёт сюда, кнопки идут на #review/<id>
  overview(){
    if(!loaded)return waiting();
    const mine=coMine(),ok=mine.filter(t=>t.rev==='approved'),un=t=>subsOf(t.id).filter(s=>!s.ev).length,tm=team?.cabinet()||'';
    if(!mine.length&&!tm)return noTasks()+contactPanel();
    const go=id=>`<a class="btn sm" href="#review/${esc(id)}">`;
    const todo=[
      ...ok.filter(late).map(t=>notice('biz','triangle-alert',L`Подведите итог: срок был до ${fdate(t.by)}`,tplOf(t).title,`${go(t.id)}${L('Подвести итог')}</a>`)),
      ...ok.filter(t=>!t.out&&!late(t)&&un(t)).map(t=>notice('stu','list-checks',L`Ждут оценки: ${un(t)}`,tplOf(t).title,`${go(t.id)}${L('Оценить')}</a>`)),
      ...ok.flatMap(t=>subsOf(t.id).filter(s=>s.ev?.win&&s.ev.rwd==='waiting').map(s=>notice('biz','banknote',L`Награда к выдаче: ${esc(s.st)}`,tplOf(t).title,actBtn('given',s.id,L('Отметить: награда выдана'),'check','biz')))),
      ...mine.filter(t=>t.rev==='rejected').map(t=>notice('err','x',L('Отклонено')+': '+tplOf(t).title,esc(t.note),actBtn('edit',t.id,L('Изменить'),'pencil-line'))),
      ...mine.filter(t=>t.rev==='pending').map(t=>notice('biz','clock',L('На проверке')+': '+tplOf(t).title,L('Студенты его пока не видят. Когда проверим, пришлём письмо.')))
    ];
    const n=ok.reduce((a,t)=>a+subsOf(t.id).length,0);
    return `<section class="cb-sec" aria-labelledby="cb-h1"><h2 class="ph" id="cb-h1">${L('Требует действия')}</h2><div class="cb-todo">${todo.join('')||nb('stu','check',`<b>${L('Сейчас ничего не ждёт вашего действия')}</b>`)}</div><div><a class="btn biz" href="#create">${ic('plus')}${L('Разместить задание')}</a></div></section>`
      +`<div class="stats">${stat(L('Активных заданий'),ok.filter(t=>!t.out&&!t.shut&&!t.closed).length)}${stat(L('Решений получено'),n)}${stat(L('Не оценено'),ok.filter(t=>!t.out).reduce((a,t)=>a+un(t),0))}</div>`
      +contactPanel();
  },
  // Активные и на проверке, командные проекты
  tasks(){
    if(!loaded)return waiting();
    const tm=team?.cabinet()||'',a=coMine().filter(t=>!coDone(t));
    return sr2('tasks')+(tm||a.length?(tm?`<div class="cb-list">${tm}</div>`:'')+`<div class="cb-list">${a.map(t=>coCard(t)).join('')}</div>`:noTasks());
  },
  // Полученные решения всех заданий: неоценённые сверху
  inbox(){
    if(!loaded)return waiting();
    const all=coSubs(),F=[['all',L('Все')],['new',L('Не оценено')],['done',L('Оценено')]],cnt=k=>k==='all'?all.length:all.filter(x=>(k==='new')===!x.s.ev).length;
    const a=all.filter(x=>coF==='all'||(coF==='new')===!x.s.ev).sort((x,y)=>(!!x.s.ev-!!y.s.ev)||0);
    if(!all.length)return sr2('inbox')+empty('inbox',L('Решений пока нет'),L('Когда студенты пришлют работы, они появятся здесь.'),'<a class="btn sm ghost" href="#cabinet/tasks">'+L('К заданиям')+'</a>');
    return sr2('inbox')+`<div class="filters" id="cab-f" role="group" aria-label="${L('Фильтр решений')}">${F.map(([k,l])=>`<button type="button" data-cof="${k}" class="${k===coF?'on':''}" aria-pressed="${k===coF}">${l}<b>${cnt(k)}</b></button>`).join('')}</div>`
      +(a.length?`<div class="table">${a.map(({s,t})=>L`<a class="trow cb-sr" href="#review/${esc(t.id)}" data-rv="${esc(s.id)}"><div class="who"><span class="ava" aria-hidden="true">${esc(ini(s.st))}</span><div><b>${esc(s.st)}</b><br><span class="mut">${tplOf(t).title}</span></div></div><div class="mut">Сдано ${fdate(s.at)}</div><div class="cb-sc">${subPill(s,t)}${s.ev?scoreHtml(score(s.ev)):''}</div><div class="act"><span class="btn sm${s.ev?' ghost':''}">${s.ev?L('Открыть'):L('Оценить')}</span></div></a>`).join('')}</div>`
        :empty('search',L('В этой группе пусто'),L('Выберите другую группу решений.')));
  },
  // Отзывы, которые написала компания
  reviews(){
    if(!loaded)return waiting();
    const a=coSubs().filter(x=>x.s.ev);
    return sr2('reviews')+(a.length?`<div class="cb-list">${a.map(({s,t})=>L`<article class="card cb-rev"><div class="cb-rh"><b>${esc(s.st)}</b>${scoreHtml(score(s.ev))}</div><p class="mut">${tplOf(t).title} · ${fdate(s.at)}</p>${stars(score(s.ev))}<p class="quote">«${esc(s.ev.txt)}»</p><div class="row"><button type="button" class="btn sm ghost" data-pf="${esc(s.stId)}">Портфолио студента</button></div></article>`).join('')}</div>`
      :empty('message-square-text',L('Вы пока не писали отзывов'),L('Здесь появятся отзывы, которые вы напишете студентам.'),'<a class="btn sm ghost" href="#cabinet/inbox">'+L('К решениям')+'</a>'));
  },
  // Завершённые: победитель, награда, «Повторить»
  history(){
    if(!loaded)return waiting();
    const a=coMine().filter(coDone);
    return sr2('history')+(a.length?`<div class="cb-list">${a.map(t=>{const w=subsOf(t.id).find(s=>s.ev?.win),k=w?Math.max(0,RWST.findIndex(x=>x[0]===w.ev.rwd)):0;
      return coCard(t,w?`<p class="cb-win">${ic('trophy','s16')}<span>${L`Победитель: ${esc(w.st)}`}</span><span class="pill tone-stu">${RWST[k][1]}</span></p>`:'')}).join('')}</div>`
      :empty('clock',L('Завершённых заданий пока нет'),L('Когда вы выберете победителя или завершите задание, оно окажется здесь.'),'<a class="btn sm ghost" href="#cabinet/tasks">'+L('К заданиям')+'</a>'));
  },
  settings(){
    if(!loaded)return waiting();
    return contactPanel()+profileBox();
  }
};
// Меню «Ещё» закрывают клик снаружи, выбранное действие и Esc
document.addEventListener('click',e=>{document.querySelectorAll('details.cb-more[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('[data-act]'))d.open=false})});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const d=document.querySelector('details.cb-more[open]');if(d&&!$('dlg').open){d.open=false;d.querySelector('summary').focus()}});

// ---------- страница оценки #review/<id задания> (PAGE_STRUCTURE §7) ----------
// Слева решения (неоценённые сверху), справа выбранное: содержимое, чек-лист, живая оценка, отзыв. До 1100px список и решение идут отдельными экранами.
let rvTask='',rvSel='',rvScr='list',rvIn='',rvPend=null;
const rvMq=matchMedia('(max-width:1100px)'),rvMob=()=>rvMq.matches;
const rvOrder=ss=>[...ss.filter(s=>!s.ev),...ss.filter(s=>s.ev).reverse()];
const rvSkel=()=>`<div aria-busy="true"><span class="sr" role="status">${L('Загружаем задания…')}</span><span class="sk t"></span><div class="card task" aria-hidden="true"><span class="sk"></span><span class="sk"></span><span class="sk b"></span></div></div>`;
const canWin=(s,t)=>s.ev&&!s.ev.win&&!subsOf(t.id).some(x=>x.ev?.win&&x.ev.rwd!=='waiting');
const winLabel=t=>t.proj?L('Принять работу'):L('Выбрать победителем');
const evVal=(T,s)=>score({c:T.checks.map((_,i)=>s.ev?.c[i]?1:0)});
function renderReview(){
  const u=S.user,id=route().id,t=S.tasks.find(x=>x.id===id&&x.coId===u?.id),V=$('v-review'),H=$('rv-h');
  const setH=h=>{if(H.dataset.k!==h){H.innerHTML=h;H.dataset.k=h}};
  if(!t){
    setH(L('Оценка решений'));put($('rv-act'),'');put($('rv-list'),'');V.dataset.scr='item';
    put($('rv-head'),loaded||loadErr?'':slowBox());
    put($('rv-main'),loaded?empty('search',L('Не найдено'),L('Такого задания среди ваших нет: оно удалено или ссылка неверна.'),'<a class="btn ghost sm" href="#cabinet/tasks">'+L('К заданиям')+'</a>'):loadErr?waiting():rvSkel());
    abarSet('rv-abar','',null);return;
  }
  const T=tplOf(t),ss=subsOf(t.id),n=ss.length,un=ss.filter(s=>!s.ev).length,order=rvOrder(ss),mob=rvMob();
  if(rvTask!==t.id){rvTask=t.id;const w=rvIn&&ss.find(x=>x.id===rvIn);rvSel=w?w.id:order[0]?.id||'';rvScr=w&&mob?'item':'list';rvIn=''}
  else if(!ss.some(x=>x.id===rvSel))rvSel=order[0]?.id||'';
  const s=ss.find(x=>x.id===rvSel);
  V.dataset.scr=rvScr;
  setH(L`Оценка: «${T.title}»`);
  // шапка: статус, число оценённых, итог, награда, замечания
  const sum=[n?L`Оценено ${n-un} из ${n}`:L('Решений пока нет'),t.by&&!t.out&&t.rev==='approved'?L`Итог до ${fdate(t.by)}`:'',L`Награда: ${rwText(t)}`].filter(Boolean).join(' · ');
  put($('rv-head'),`<div class="rv-sum">${taskPill(coStatus(t))}<span>${sum}</span></div><div class="rv-notes">${rvNote(t)}${t.rev!=='approved'?coWait(t,n):''}${coMats(t)}</div>`);
  // действия с заданием: «Никто не подошёл» рядом (на телефоне в меню «Ещё»), остальное в «Ещё»
  const parts=taskParts(t,n),nw=parts.find(x=>x[0]==='nowin'),rest=parts.filter(x=>x[0]!=='nowin'||mob);
  const nwBtn=nw&&!mob?nw[1].replace('<button type="button"',un?'<button type="button" disabled aria-describedby="rv-nwh"':'<button type="button"'):'';
  put($('rv-act'),`${nwBtn}${coMore(t,n,rest)}${nw&&!mob&&un?`<span class="hint" id="rv-nwh">${ERR['evaluate all']}</span>`:''}`);
  // список решений
  put($('rv-list'),n?`<h2 class="rv-lh">${L('Решения')}<span class="cnt">${n}</span></h2><ul class="rv-ul">${order.map(x=>`<li><button type="button" class="rv-it" data-rv="${esc(x.id)}"${x.id===rvSel&&(!mob||rvScr==='item')?' aria-current="true"':''}><span class="ava" aria-hidden="true">${esc(ini(x.st))}</span><span class="rv-in"><b>${esc(x.st)}</b><small>${L`Сдано ${fdate(x.at)}`}</small></span><span class="rv-is">${subPill(x,t)}${x.ev?`<span class="rv-sc">${score(x.ev)} / 5</span>`:''}</span></button></li>`).join('')}</ul>`:'');
  // выбранное решение или состояние «решений нет»
  put($('rv-main'),n?rvDetail(s,T,t,order,mob):t.rev!=='approved'?'':empty(t.closed?'inbox':'clock',t.closed?L('Решений нет'):L('Решений пока нет'),t.closed?L('Приём завершён. Задание можно повторить с новым сроком.'):L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.'));
  abarSet('rv-abar',L('Действия с оценкой'),mob?rvAbar(t,s,T,order):'');
  fillContacts();
}
// Награда после выбора победителя: степпер, контакт, «Отметить: награда выдана»
function rvAward(s,t,mob){
  const k=Math.max(0,RWST.findIndex(x=>x[0]===s.ev.rwd)),cl=claims[s.id],open=cl&&!cl.resolved_at;
  return `<section class="rv-aw tone-biz" aria-label="${esc(L('Награда'))}"><h3>${L`Награда: ${esc(rwText(t))}`}</h3>
    <ol class="stepper rv-steps" aria-label="${esc(L('Статус награды'))}">${RWST.map((x,i)=>`<li${i<k?' class="done"':''}${i===k?' aria-current="step"':''}><span>${i<=k?ic('check','s16'):''}${x[1]}</span></li>`).join('')}</ol>
    <p data-wc="${esc(s.task)}">${L('Загружаем контакт…')}</p>
    ${open?`<p class="hint">${L('Обращение отправлено. Мы разберёмся и напишем вам на почту.')}</p>`:''}
    ${k===0&&!mob?`<div><button type="button" class="btn" data-act="given" data-id="${esc(s.id)}">${ic('check','s16')}${L('Отметить: награда выдана')}</button></div>`:''}
    <p class="hint">${L('Награду выдаёт компания. Mansap деньги не принимает и не переводит.')}</p></section>`;
}
function rvDetail(s,T,t,order,mob){
  const con=t.proj&&teams?.people.find(m=>m.task===t.id&&m.st===s.stId)?.contact||stContacts[s.stId];
  const editing=!s.ev||reeval===s.id,nxt=order.find(x=>!x.ev&&x.id!==s.id);
  let h=`<div class="rv-sh">${mob?`<button type="button" class="btn quiet sm rv-tolist" data-rv="list">${ic('arrow-left','s16')}${L('К списку')}</button>`:''}
    <div class="rv-who"><span class="ava" aria-hidden="true">${esc(ini(s.st))}</span><div><h2 id="rv-sh">${esc(s.st)}</h2><p class="mut">${L`Сдано ${fdate(s.at)}`}</p></div>${subPill(s,t)}</div>
    ${s.ev?.win?'':`<p class="rv-con">${con?L('Связаться: ')+contactLink(con):`<span class="mut">${t.proj?L('Студент не открыл контакт'):L('Студент не указал контакт для связи')}</span>`}</p>`}</div>
    <section class="rv-sec"><h3>${L('Решение')}</h3>${subContent(s)}</section>`;
  if(editing){
    const ev=s.ev||{c:[],txt:''},v=evVal(T,s),tid='rv-t-'+s.id;
    h+=`<form class="rv-form" data-eval="${esc(s.id)}" novalidate>
      <fieldset class="rv-fs"><legend>${L('Чек-лист: отметьте, что выполнено')}</legend><div class="rv-ck">${T.checks.map((c,i)=>`<label class="check"><input type="checkbox" name="c${i}"${ev.c[i]?' checked':''}><span>${c}</span></label>`).join('')}</div></fieldset>
      ${L`<div class="live" aria-live="polite"><span class="mut">Оценка сейчас</span><span class="score" data-live="${v}">${v}<small>/ 5</small></span>${stars(v)}</div>`}
      <div class="field"><label for="${tid}">${L('Отзыв студенту')}</label><textarea class="input" id="${tid}" name="txt" rows="4" required aria-describedby="${tid}-h ${tid}-e" placeholder="${esc(L('Что получилось хорошо, что улучшить'))}">${esc(ev.txt)}</textarea><span class="hint" id="${tid}-h">${L('Отзыв увидит студент, он останется в его портфолио.')}</span><span class="err" id="${tid}-e" role="alert">${ic('triangle-alert','s16')}<span></span></span></div>
      <div class="notice err" data-ev-err role="alert" hidden></div>
      <div class="rv-fa"><button class="btn rv-go" type="submit">${L('Сохранить оценку')}</button>${s.ev?`<button type="button" class="btn ghost" data-reeval-off>${L('Отмена')}</button>`:''}</div></form>`;
  }else{
    const v=score(s.ev);
    h+=`<section class="rv-sec"><h3>${L('Оценка')}</h3><div class="rv-res"><span class="score">${v}<small>/ 5</small></span>${stars(v)}</div>
      <ul class="rv-ckr">${T.checks.map((c,i)=>`<li class="${s.ev.c[i]?'met':''}">${ic(s.ev.c[i]?'check':'x','s16')}<span>${c}<span class="sr"> (${s.ev.c[i]?L('выполнено'):L('не выполнено')})</span></span></li>`).join('')}</ul></section>
      <section class="rv-sec"><h3>${L('Отзыв студенту')}</h3><p class="quote">«${esc(s.ev.txt)}»</p></section>
      ${s.ev.win?rvAward(s,t,mob):''}
      ${mob?'':`<div class="rv-fa"><button type="button" class="btn ghost" data-reeval="${esc(s.id)}">${L('Изменить оценку')}</button>${canWin(s,t)?`<button type="button" class="btn" data-act="win" data-id="${esc(s.id)}">${ic(t.proj?'check':'trophy','s16')}${winLabel(t)}</button>`:''}${nxt?`<button type="button" class="btn quiet" data-rv="${esc(nxt.id)}">${L('Следующее решение')}${ic('arrow-right','s16')}</button>`:''}</div>`}`;
  }
  return `<section class="card rv-card" aria-labelledby="rv-sh">${h}</section>`;
}
// Нижняя полоса телефона: на списке «Оценить следующее», на решении живая оценка и главное действие
function rvAbar(t,s,T,order){
  if(rvScr==='list'){const f=order.find(x=>!x.ev);return f?`<button type="button" class="btn" data-rv="${esc(f.id)}">${L('Оценить следующее решение')}</button>`:''}
  if(!s)return '';
  if(!s.ev||reeval===s.id){const v=evVal(T,s);return `<span class="rv-ab" aria-hidden="true"><b data-abv>${v}</b><small>/ 5</small>${stars(v)}</span><button type="button" class="btn" data-rvgo="save">${L('Сохранить оценку')}</button>`}
  const ch=`<button type="button" class="btn ghost" data-reeval="${esc(s.id)}">${L('Изменить оценку')}</button>`;
  if(canWin(s,t))return ch+`<button type="button" class="btn" data-act="win" data-id="${esc(s.id)}">${winLabel(t)}</button>`;
  if(s.ev.win&&s.ev.rwd==='waiting')return ch+`<button type="button" class="btn" data-act="given" data-id="${esc(s.id)}">${L('Отметить: награда выдана')}</button>`;
  return ch;
}
// Переход к другому решению или к списку: начатая оценка спрашивает «Сохранить и перейти», «Перейти без сохранения», «Остаться»
function rvGo(to){
  const f=$('rv-main').querySelector('form[data-dirty]'),same=to===rvSel&&rvScr==='item';
  const run=()=>{
    if(to==='list')rvScr='list';else{rvSel=to;rvScr='item'}
    reeval=null;render();
    if(rvMob()){window.scrollTo({top:0});const e=to==='list'?$('rv-list').querySelector(`[data-rv="${rvSel}"]`)||$('rv-list').querySelector('h2'):$('rv-sh');if(e){e.tabIndex=e.matches('button')?0:-1;e.focus({preventScroll:true})}}
    else $('rv-list').querySelector(`[data-rv="${to}"]`)?.focus({preventScroll:true});
  };
  if(f&&!same&&(to==='list'||to!==rvSel))return rvAsk(f,run);
  run();
}
function rvAsk(f,run){
  rvPend={f,run};
  $('dlg-body').innerHTML=`<h2 style="font-size:28px;padding-right:40px">${L('Оценка не сохранена')}</h2><p>${L('Вы отметили пункты или написали отзыв, но не сохранили. Если уйти, написанное пропадёт.')}</p>
    <div class="row rv-dlg"><button type="button" class="btn" data-rvd="save">${L('Сохранить и перейти')}</button><button type="button" class="btn ghost" data-rvd="drop">${L('Перейти без сохранения')}</button><button type="button" class="btn ghost" data-rvd="stay">${L('Остаться')}</button></div>`;
  $('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();
  $('dlg-body').querySelector('[data-rvd=stay]').focus();
}
$('dlg').addEventListener('close',()=>{rvPend=null});
// Оценку отправляет только saveEval: повторное нажатие, пока идёт запрос, ничего не делает (кнопка занята).
function evErr(f,msg,fld){
  const b=f.querySelector('[data-ev-err]');
  if(b){b.hidden=!msg||!!fld;b.innerHTML=msg&&!fld?ic('triangle-alert')+`<div>${esc(msg)}</div>`:''}
  f.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));
  if(fld){const e=fld.closest('.field')?.querySelector('.err span');fld.setAttribute('aria-invalid','true');if(e)e.textContent=msg;else toast(esc(msg));fld.focus()}
}
async function saveEval(f){
  const go=f.querySelector('[type=submit]');if(!go||go.dataset.busy)return false;
  const s=S.subs.find(x=>x.id===f.dataset.eval),t=s&&S.tasks.find(x=>x.id===s.task);if(!t)return false;
  const T=tplOf(t),c=T.checks.map((_,i)=>f.elements['c'+i].checked?1:0),ta=f.elements.txt,txt=ta.value.trim();
  evErr(f,'');
  if(!txt){evErr(f,L('Напишите отзыв студенту: он останется в его портфолио'),ta);return false}
  busy(go,true,L('Сохраняем…'));
  try{
    const r=await q(sb.from('submissions').update({checks:c,feedback:txt}).eq('id',s.id).select('id'),'eval');
    if(!r.length)throw new Error('not allowed');
    notify('evaluated',s.id);
    reeval=null;f.removeAttribute('data-dirty');await sync(true);
    if(go.isConnected)busy(go,false);
    toast(L`Оценка ${score({c})} / 5 сохранена. Студент получит письмо, работа уже в портфолио <a href="#cabinet/students" data-pf="${esc(s.stId)}">Открыть</a>`);
    return true;
  }catch(err){busy(go,false);evErr(f,errText(err));toast(errText(err));return false}
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-rv],[data-rvgo],[data-reeval-off],[data-rvd],[data-cof]');if(!b)return;
  if(b.dataset.cof){coF=b.dataset.cof;return renderCabinet()}
  if(b.dataset.rv!==undefined){
    if(b.tagName==='A'){rvIn=b.dataset.rv;return} // строка вкладки «Решения»: ссылка сама откроет страницу оценки
    return rvGo(b.dataset.rv);
  }
  if(b.dataset.rvgo){const f=$('rv-main').querySelector('form[data-eval]');return f?.requestSubmit()}
  if(b.dataset.reevalOff!==undefined){const f=b.closest('form');f.removeAttribute('data-dirty');reeval=null;return render()}
  const p=rvPend;if(!p)return;
  if(b.dataset.rvd==='stay')return $('dlg').close();
  if(b.dataset.rvd==='drop'){p.f.removeAttribute('data-dirty');$('dlg').close();return p.run()}
  if(b.dataset.rvd==='save'){$('dlg').close();if(await saveEval(p.f))p.run()}
});
// Живая оценка в нижней полосе: тот же расчёт, что у формы (motion.js ведёт само число и звёзды в форме)
document.addEventListener('change',e=>{
  const f=e.target.closest?.('form[data-eval]'),ab=$('rv-abar');if(!f||!ab||!/^c\d+$/.test(e.target.name))return;
  const bx=[...f.querySelectorAll('input[name^=c]')],v=Math.round(bx.filter(x=>x.checked).length/bx.length*50)/10;
  ab.querySelector('[data-abv]')?.replaceChildren(String(v));ab.querySelectorAll('.stars .i').forEach((x,k)=>x.classList.toggle('on',k<Math.round(v)));
});
document.addEventListener('input',e=>{const x=e.target;if(x.matches?.('form[data-eval] textarea[aria-invalid]'))x.removeAttribute('aria-invalid')});
rvMq.addEventListener('change',()=>{if(route().view==='review')render()});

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
  const a=taskParts(t,n);
  return `<div class="row">${a.map(x=>x[1]).join('')}</div>${n&&!t.shut?L('<p class="mut" style="font-size:15px">Уже есть решения, поэтому условия, чек-лист и награду менять нельзя.</p>'):''}`;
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
  return L`<div class="aw"><b class="aw-t">Награда: ${esc(rwText(t))}</b>
    <ol class="stepper aw-steps" aria-label="Статус награды">${RWST.map((x,i)=>`<li${i<k?' class="done"':''}${i===k?' aria-current="step"':''}><span>${i<=k?ic('check','s16'):''}${x[1]}</span></li>`).join('')}</ol>
    <p class="aw-c" data-wc="${esc(s.task)}">Загружаем контакт…</p>
    ${!co&&!contact?.share&&k<2?L`<p class="aw-n">Компания не видит ваш контакт. <button type="button" class="swap" data-act="contact">Открыть контакт</button></p>`:''}
    ${open?L('<p class="aw-n">Обращение отправлено. Мы разберёмся и напишем вам на почту.</p>'):cl&&k<2?L('<p class="aw-n">Обращение рассмотрено. Если награды всё ещё нет, напишите снова.</p>'):''}
    ${acts?`<div class="aw-a">${acts}</div>`:''}
    <p class="aw-h">Награду выдаёт компания. Mansap деньги не принимает и не переводит.</p></div>`;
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
