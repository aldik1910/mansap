// ---------- интересы студента ----------
// interests: undefined — база ещё без этой функции, null — не спрашивали, [] — пропустил, иначе список направлений.
const MINE='Для вас';
const ints=()=>S.user?.role==='student'&&S.user.interests||[];
const curFilter=()=>filter===null||filter===MINE&&!ints().length?(ints().length?MINE:'Все'):filter;
// Шаги опроса после выбора направлений. Ответы только меняют порядок заданий в «Для вас».
const SURVEY=[
  ['goal',L('Что для вас важнее?'),L('Такие задания поднимем выше'),[['money','banknote',L('Заработать'),L('Задания с оплатой победителю')],['intern','briefcase',L('Попасть на стажировку'),L('Компании, которые зовут к себе')],['review','message-square-text',L('Собрать портфолио'),L('Отзывы и настоящие проекты')]]],
  ['level',L('Какой у вас опыт?'),L('Новичкам сначала покажем задания покороче'),[['new','sparkles',L('Только начинаю'),L('Работ для других ещё не было')],['some','pencil-line',L('Есть учебные работы'),L('Для себя, школы или вуза')],['pro','award',L('Уже были заказы'),L('Есть опыт с настоящими клиентами')]]],
  ['pace',L('Сколько времени есть в неделю?'),L('Подберём задания по сроку'),[['low','clock',L('До 3 часов'),L('Нужен запас по сроку')],['mid','calendar',L('От 3 до 7 часов'),L('Обычный темп')],['high','flag',L('Больше 7 часов'),L('Можно брать срочные')]]]
];
// Чат с помощником (chat.js). Нет файла: остаётся анкета.
let askChat=null;
// Карта профессии (career.js). Нет файла или функции в базе: её просто не видно.
let career=null;
// Команда под проект (team.js). Нет файла или таблицы в базе: раздела просто не видно.
let team=null;
const saveSurvey=async(a,g={})=>{await q(prefs?sb.rpc('save_survey',{p_dirs:a,p_goal:g.goal||null,p_level:g.level||null,p_pace:g.pace||null}):sb.rpc('save_interests',{p_dirs:a}));filter=null};
// Анкета по шагам. preset: ответы из чата с помощником, если студент решил их поправить.
function askInterests(first,preset){
  const have=preset?.dirs||ints(),full=!!prefs,p=preset||prefs||{},n=full?SURVEY.length+1:1;let at=0;
  const picked=f=>[...f.querySelectorAll('[name=int]:checked')].map(x=>x.value);
  const show=(f,to)=>{
    const back=to<at;at=to;
    f.querySelectorAll('.sv').forEach((x,i)=>{x.hidden=i!==at;x.classList.toggle('back',back)});
    f.querySelector('.sv-bar i').style.transform=`scaleX(${(at+1)/n})`;f.querySelector('.sv-n').textContent=L`Шаг ${at+1} из ${n}`;
    f.querySelector('.sv-back').hidden=!at;f.querySelector('[type=submit]').textContent=at===n-1?L('Готово'):L('Дальше');
    $('a-err').hidden=true;
  };
  const go=(f,to)=>{show(f,to);f.querySelectorAll('.sv')[at].querySelector('h3').focus();$('dlg').scrollTop=0};
  ask({title:L('Подберём задания под вас'),ok:full?L('Дальше'):L('Сохранить'),done:L('Готово. Подходящие задания теперь первые в ленте'),no:first?L('Пропустить'):'',
    skip:async()=>{try{await saveSurvey([]);await sync(true)}catch(e){toast(errText(e))}},
    body:L`<div class="sv-top"${full?'':' hidden'}><button type="button" class="btn sm ghost sv-back" data-act="sv-back" hidden>${ic('arrow-left','s16')}Назад</button><span class="sv-n mut" aria-live="polite"></span><span class="sv-bar" aria-hidden="true"><i></i></span></div>
      <section class="sv"><h3 tabindex="-1">Что вам интересно?</h3><p class="mut">Выберите одно или несколько направлений. Остальные задания тоже можно будет брать.</p>${DG.map(([g,o])=>{const l=Object.keys(o).filter(d=>dbDirs.includes(d)||have.includes(d));return l.length?`<fieldset class="chips"><legend>${g}</legend>${l.map(d=>`<label class="tone-${DIR[d].c}"><input type="checkbox" name="int" value="${d}" ${have.includes(d)?'checked':''}>${ic(DIR[d].i,'s16')}${INTL[d]}</label>`).join('')}</fieldset>`:''}).join('')}</section>
      ${full?SURVEY.map(([k,t,h,o])=>L`<section class="sv" hidden><h3 tabindex="-1" id="sv-${k}">${t}</h3><p class="mut">${h}. Можно не отвечать.</p><div class="checks pick" role="radiogroup" aria-labelledby="sv-${k}">${o.map(([v,i,a,b],x)=>`<label class="tone-${x%2?'biz':'stu'}"><input type="radio" name="${k}" value="${v}" ${p[k]===v?'checked':''}><span class="ico">${ic(i)}</span><span>${a}<small class="mut">${b}</small></span></label>`).join('')}</div></section>`).join(''):''}`,
    step:f=>{if(first&&!at&&!picked(f).length){$('a-err').textContent=ERR['pick one'];$('a-err').hidden=false;return true}if(at<n-1){go(f,at+1);return true}},
    back:f=>go(f,at-1),
    run:f=>saveSurvey(picked(f),Object.fromEntries(SURVEY.map(([k])=>[k,f.querySelector(`[name=${k}]:checked`)?.value])))});
  if(full)show($('ask-form'),0);
}
// Насколько задание подходит под ответы: награда важнее срока, срок важнее объёма.
const daysTo=d=>Math.round((new Date(d)-new Date(todayKZ()))/864e5);
const fit=t=>{if(!prefs||t.ex)return 0;const d=daysTo(t.dl);return (prefs.goal===t.rw?4:0)+(prefs.pace==='low'&&d>=7||prefs.pace==='high'&&d<7?2:0)+(prefs.level==='new'&&tplOf(t).checks.length<=4?1:0)};
const suits=t=>ints().includes(tplOf(t).dir)&&fit(t)>=4;
// Опрос один раз: когда студент вошёл и ещё не отвечал. Другому открытому окну не мешаем.
function maybeSurvey(){
  if(surveyed||!loaded||S.user?.role!=='student'||S.user.interests!==null||backRoute||$('dlg').open||!(here.view==='tasks'||here.view==='cabinet'&&here.tab==='overview'))return;
  surveyed=true;prefs&&askChat?askChat(true):askInterests(true);
}
function renderFeed(){
  // Победитель без открытого контакта: просим открыть, иначе компания не сможет написать.
  const won=S.user?.role==='student'&&loaded&&!contact?.share&&S.subs.find(x=>x.ev?.win&&x.ev.rwd!=='received'),wt=won&&S.tasks.find(t=>t.id===won.task),wj=wt?.proj;
  $('win-note').hidden=!wt;
  $('win-note').innerHTML=wt?L`<div class="panel share" style="margin-bottom:16px"><div><b>${wj?L('Вашу работу приняли'):L('Вы победили в задании')}: «${tplOf(wt).title}»</b><p class="mut" style="font-size:15px">Компания ещё не видит ваш контакт. Откройте его, чтобы получить награду.</p></div><button type="button" class="btn sm" data-act="contact">Открыть контакт</button></div>`:'';
  const cur=curFilter(),my=ints();
  $('ints').hidden=S.user?.role!=='student'||S.user.interests===undefined||!loaded;
  $('ints').innerHTML=`<span>${my.length?L('Ваши интересы: <b>')+my.slice(0,4).map(d=>esc(L(d))).join(', ')+(my.length>4?L(' и ещё ')+(my.length-4):'')+'</b>':L('Выберите интересы, и подходящие задания будут первыми')}</span><button type="button" class="swap" data-act="interests">${my.length?L('Изменить'):L('Выбрать')}</button>${my.length&&prefs&&askChat?L('<button type="button" class="swap" data-act="chat">Спросить помощника</button>'):''}`;
  const cnt={};S.tasks.filter(live).forEach(t=>{const d=tplOf(t).dir;cnt[d]=(cnt[d]||0)+1});
  $('filters').innerHTML=(my.length?[MINE]:[]).concat(DIRS).filter(d=>d!=='Другое'||d===cur||cnt[d]).map(d=>`<button type="button" class="${d===cur?'on':''}" data-f="${d}" aria-pressed="${d===cur}">${DIR[d]?ic(DIR[d].i,'s16'):d===MINE?ic('star','s16'):''}${L(d)}${cnt[d]?L` <b aria-label="заданий: ${cnt[d]}">${cnt[d]}</b>`:''}</button>`).join('');
  const forMe=t=>my.includes(tplOf(t).dir),byDir=t=>cur==='Все'||(cur===MINE?forMe(t):tplOf(t).dir===cur);
  const list=S.tasks.filter(t=>live(t)&&byDir(t)).slice().reverse();
  if(cur===MINE)list.sort((a,b)=>fit(b)-fit(a));
  const ex=EXAMPLES.filter(t=>byDir(t)&&(!t.only||cur===tplOf(t).dir));
  const rest=cur===MINE?S.tasks.filter(t=>live(t)&&!forMe(t)).slice().reverse():[];
  $('feed').innerHTML=(list.length?list.map(taskCard).join(''):loaded?(cur===MINE?empty('search',L('По вашим интересам пока нет заданий'),L('Как только появятся, они будут здесь первыми.')+(rest.length?L(' Ниже задания других направлений, их тоже можно брать.'):L(' Ниже примеры.'))):cur==='Все'?empty('inbox',L('Настоящих заданий пока нет'),L('Компании Казахстана скоро разместят первые. Ниже примеры: по ним видно, какими будут задания.')):empty('search',L('В направлении «')+L(cur)+L('» пока нет заданий'),L('Загляните в другие направления или посмотрите примеры ниже.'),L('<button type="button" class="btn sm ghost" data-f="Все">Показать все направления</button>')))+(rest.length?'':ex.map(taskCard).join('')):waiting())+(loaded&&rest.length?L('<h3 class="feed-h">Другие направления</h3>')+rest.map(taskCard).join(''):'');
  $('teams').innerHTML=team?.feed(cur===MINE?'Все':cur)||'';$('teams').hidden=!$('teams').innerHTML;
  if(loaded)window.reveal?.($('feed'));
}
