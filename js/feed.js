// ---------- интересы студента ----------
// interests: undefined — база ещё без этой функции, null — не спрашивали, [] — пропустил, иначе список направлений.
const MINE='Для вас';
const ints=()=>S.user?.role==='student'&&S.user.interests||[];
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
// Опрос один раз: когда студент вошёл и ещё не отвечал. Другому открытому окну не мешаем.
function maybeSurvey(){
  if(surveyed||!loaded||S.user?.role!=='student'||S.user.interests!==null||backRoute||$('dlg').open||!(here.view==='tasks'||here.view==='cabinet'&&here.tab==='overview'))return;
  surveyed=true;prefs&&askChat?askChat(true):askInterests(true);
}
// Насколько задание подходит под ответы (награда важнее срока, срок важнее объёма): считает market.js, здесь только обёртки.
const daysTo=d=>mkDays(d);
const fit=t=>mkFit(t,feedCtx());
const suits=t=>mkSuits(t,feedCtx());
// ---------- лента заданий #tasks (PAGE_STRUCTURE §2) ----------
// Выбор, порядок и подписи считает market.js, здесь только экран. filter (core.js) хранит лишь то, что человек менял
// (null: ничего), остальное берётся из mkDefault при каждой отрисовке, поэтому «Для вас» включается, когда придут интересы.
const feedCtx=()=>({tplOf,ints:ints(),prefs,subs:S.user?.role==='student'?S.subs:[],fav,names:d=>[INTL[d]||'',L(d)]});
const feedF=()=>{const f={...mkDefault(feedCtx()),...(filter||{})};if(f.sort==='for-you'&&!(ints().length&&prefs))f.sort='new';return f};
function feedSet(p){filter={...(filter||{}),...p};renderFeed()}
const feedClear=()=>({...(filter||{}),...mkReset({})});
// Новый вход в ленту с главной: выбранное направление, поиск и метки сброшены, сортировка остаётся.
function feedOpen(p){filter={...feedClear(),...p}}
// Закладка: все кнопки этого задания на экране меняются вместе, кабинет и лента пересчитывают числа.
function favToggle(id){
  const on=fav.toggle(id),v=route().view;
  document.querySelectorAll('[data-fav]').forEach(b=>{if(b.dataset.fav===String(id))b.setAttribute('aria-pressed',on)});
  if(v==='cabinet')renderCabinet();else if(v==='tasks')renderFeed();
}
// Замена куска экрана без потери места: если фокус был на кнопке или ссылке внутри, он возвращается на такую же.
function paint(el,html){
  const a=document.activeElement,in_=a&&a!==el&&el.contains(a);let sel='';
  if(in_){const d=a.dataset,h=a.getAttribute('href');sel=d.f!==undefined?`[data-f="${d.f}"]`:d.chip!==undefined?`[data-chip="${d.chip}"][data-v="${d.v}"]`:d.fav!==undefined?`[data-fav="${d.fav}"]`:d.mk?`[data-mk="${d.mk}"]`:h?`a[href="${h}"]`:''}
  put(el,html);
  if(sel&&!el.contains(document.activeElement))try{el.querySelector(sel)?.focus({preventScroll:true})}catch(e){}
}
let feedSlow=false;
setTimeout(()=>{if(!loaded){feedSlow=true;if(here.view==='tasks'||here.view==='task')render()}},8000);
const slowBox=()=>loadErr||!feedSlow?'':L`<div class="notice biz" role="status">${ic('clock')}<div><b>Долго грузится. Проверьте интернет</b></div><button type="button" class="btn sm ghost" data-act="reload">Повторить</button></div>`;
const feedSkel=n=>`<div class="load" aria-busy="true"><span class="sr" role="status">${L('Загружаем задания…')}</span>${homeSkel(n)}</div>`;
// Пустая выдача: текст из market.js, кнопка по виду пустоты, при поиске подсказка, какой фильтр снять.
function feedEmpty(e,f,ctx){
  let btn='';
  if(e.btn==='all')btn=L('<button type="button" class="btn sm ghost" data-f="Все">Показать все направления</button>');
  else if(e.kind==='saved')btn=`<button type="button" class="btn sm ghost" data-mk="reset">${L('Показать все задания')}</button>`;
  else if(e.btn==='reset'){
    const sug=mkChips(f).map(c=>({c,n:mkFilter(S.tasks,{...f,...Object.fromEntries([[c.k,mkDrop(f,c)[c.k]]])},ctx).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,3);
    btn=(sug.length?`<div class="row" style="justify-content:center">${sug.map(x=>`<button type="button" class="btn sm ghost" data-chip="${x.c.k}" data-v="${esc(x.c.v)}">${esc(L`Убрать: ${x.c.label} (${x.n})`)}</button>`).join('')}</div>`:'')
      +`<button type="button" class="btn sm" data-mk="reset">${L('Сбросить всё')}</button>`;
  }
  return empty(e.icon,e.title,e.text,btn);
}
function renderFeed(){
  // Победитель без открытого контакта: просим открыть, иначе компания не сможет написать.
  const won=S.user?.role==='student'&&loaded&&!contact?.share&&S.subs.find(x=>x.ev?.win&&x.ev.rwd!=='received'),wt=won&&S.tasks.find(t=>t.id===won.task),wj=wt?.proj;
  $('win-note').hidden=!wt;
  $('win-note').innerHTML=wt?`<div class="notice biz" role="status">${ic('trophy')}<div><b>${wj?L('Вашу работу приняли'):L('Вы победили в задании')}: «${tplOf(wt).title}»</b><p>${L('Компания ещё не видит ваш контакт. Откройте его, чтобы получить награду.')}</p></div><button type="button" class="btn sm" data-act="contact">${L('Открыть контакт')}</button></div>`:'';
  const ctx=feedCtx(),f=feedF(),cur=mkCur(f,ctx),my=ints(),stu=S.user?.role==='student';
  $('ints').hidden=!stu||S.user.interests===undefined||!loaded;
  $('ints').innerHTML=`<span>${my.length?L('Ваши интересы: <b>')+my.slice(0,4).map(d=>esc(L(d))).join(', ')+(my.length>4?L(' и ещё ')+(my.length-4):'')+'</b>':L('Выберите интересы, и подходящие задания будут первыми')}</span><button type="button" class="swap" data-act="interests">${my.length?L('Изменить'):L('Выбрать')}</button>${my.length&&prefs&&askChat?L('<button type="button" class="swap" data-act="chat">Спросить помощника</button>'):''}`;
  const C=mkCounts(S.tasks,f,ctx),chips=mkChips(f);
  // направления: быстрый выбор вне панели, числа с учётом остальных фильтров
  paint($('filters'),(my.length?[MINE]:[]).concat(DIRS).filter(d=>d!=='Другое'||d===cur||C.dir[d]).map(d=>`<button type="button" class="${d===cur?'on':''}" data-f="${esc(d)}" aria-pressed="${d===cur}">${DIR[d]?ic(DIR[d].i,'s16'):d===MINE?ic('star','s16'):''}${L(d)}${C.dir[d]?L` <b aria-label="заданий: ${C.dir[d]}">${C.dir[d]}</b>`:''}</button>`).join(''));
  // выдача
  const all=mkFilter(S.tasks,f,ctx),list=mkSort(all,f.sort,ctx),okId=new Set(mkFilter(S.tasks,{...f,dir:'Все'},ctx).map(t=>t.id));
  const rest=mkRest(S.tasks,f,ctx).filter(t=>okId.has(t.id)),ex=loaded?mkExamples(EXAMPLES,f,ctx,list.length):[];
  const emp=mkEmpty(f,ctx,{loaded,total:S.tasks.filter(live).length,shown:list.length,rest:rest.length});
  let h=list.map(taskCard).join('');
  if(!list.length&&emp)h=emp.kind==='wait'?(loadErr?waiting():slowBox()+feedSkel(6)):feedEmpty(emp,f,ctx);
  if(!rest.length&&ex.length)h+=`<h3 class="feed-h">${L('Примеры заданий')}</h3>`+ex.map(taskCard).join('');
  if(loaded&&rest.length)h+=`<h3 class="feed-h">${L('Другие направления')}</h3>`+rest.map(taskCard).join('');
  paint($('feed'),h);
  // командные проекты: без поиска и фильтров награды и срока (PAGE_STRUCTURE §2)
  const plain=!f.q.trim()&&!f.rw.length&&!f.min&&!f.due&&!f.status&&!f.saved;
  paint($('teams'),plain?team?.feed(cur===MINE?'Все':cur)||'':'');$('teams').hidden=!$('teams').innerHTML;
  // строка результата, метки и панель
  $('f-count').textContent=loaded||list.length?L`Найдено ${list.length}`:'';
  paint($('f-active'),chips.length?`<span class="mk-al">${L('Активно:')}</span>`+chips.map(c=>`<button type="button" class="chip" data-chip="${c.k}" data-v="${esc(c.v)}" aria-label="${esc(L`Снять фильтр: ${c.label}`)}"><span>${esc(c.label)}</span>${ic('x','s16')}</button>`).join('')+`<button type="button" class="btn quiet sm" data-mk="reset">${L('Сбросить всё')}</button>`:'');
  $('f-active').hidden=!chips.length;
  const q=$('f-q');if(q.value!==f.q&&document.activeElement!==q)q.value=f.q;$('f-qx').hidden=!(q.value||f.q);
  const side=chips.filter(c=>c.k!=='q').length;
  $('f-open-t').textContent=side?L`Фильтры (${side})`:L('Фильтры');$('f-show').textContent=L`Показать ${list.length}`;
  $('f-st').hidden=!stu;
  const P=$('f-panel');
  P.querySelectorAll('[name=rw]').forEach(i=>i.checked=f.rw.includes(i.value));
  P.querySelectorAll('[name=due]').forEach(i=>i.checked=i.value===f.due);
  P.querySelectorAll('[name=status]').forEach(i=>i.checked=i.value===f.status);
  $('f-saved').checked=f.saved;
  P.querySelectorAll('[data-n]').forEach(b=>{const v=b.dataset.n.split('.').reduce((o,k)=>o?.[k],C);b.textContent=loaded&&v!=null?v:''});
  // выбор «минимальная сумма» и «сортировка» собираются один раз на состояние (интересы и опрос меняют список)
  const mins=[0,5000,10000,20000],so=[['new',L('Новые')],['soon',L('Срок сдачи')],['sum',L('Награда')],['popular',L('Популярные')]];
  if(ints().length&&prefs)so.unshift(['for-you',L('Для вас')]);
  const opt=(a,v)=>a.map(([k,t])=>`<option value="${k}"${String(k)===String(v)?' selected':''}>${t}</option>`).join('');
  const minH=opt(mins.map(m=>[m,m?L`От ${m.toLocaleString('ru-RU').replace(/,/g,' ')} ₸`:L('Любая')]),f.min),soH=opt(so,f.sort);
  if($('f-min').dataset.h!==minH){$('f-min').innerHTML=minH;$('f-min').dataset.h=minH}else $('f-min').value=String(f.min);
  for(const s of [$('f-sort'),$('f-sort2')]){if(s.dataset.h!==soH){s.innerHTML=soH;s.dataset.h=soH}else s.value=f.sort}
  if(loaded)window.reveal?.($('feed'));
}

// ---------- события ленты ----------
const fq=$('f-q');let fqT=0,ime=false;
fq.addEventListener('input',()=>{$('f-qx').hidden=!fq.value;clearTimeout(fqT);if(!ime)fqT=setTimeout(()=>feedSet({q:fq.value}),250)});
fq.addEventListener('compositionstart',()=>{ime=true});
fq.addEventListener('compositionend',()=>{ime=false;clearTimeout(fqT);fqT=setTimeout(()=>feedSet({q:fq.value}),250)});
fq.addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(fqT);feedSet({q:fq.value})}});
$('f-qx').addEventListener('click',()=>{clearTimeout(fqT);fq.value='';feedSet({q:''});fq.focus()});
$('f-sort').addEventListener('change',e=>feedSet({sort:e.target.value}));
$('f-panel').addEventListener('change',e=>{
  const t=e.target;
  if(t.name==='rw')feedSet({rw:[...$('f-panel').querySelectorAll('[name=rw]:checked')].map(x=>x.value)});
  else if(t.name==='due')feedSet({due:t.value});
  else if(t.name==='status')feedSet({status:t.value});
  else if(t.id==='f-saved')feedSet({saved:t.checked});
  else if(t.id==='f-min')feedSet({min:+t.value});
  else if(t.id==='f-sort2')feedSet({sort:t.value});
});
document.addEventListener('click',e=>{
  const c=e.target.closest('[data-chip]'),m=e.target.closest('[data-mk=reset]');
  if(m)return feedSet(mkReset({}));
  if(!c)return;
  const k=c.dataset.chip,chip=mkChips(feedF()).find(x=>x.k===k&&String(x.v)===c.dataset.v);
  if(chip)feedSet({[k]:mkDrop(feedF(),chip)[k]});
});
// Нижний лист фильтров (до 1024px): крестик, Esc, подложка, «Показать N», жест вниз и «Назад» закрывают его.
let sheetFrom=null;
const sheetOn=()=>$('f-panel').classList.contains('open');
function feedSheet(open){
  const p=$('f-panel');if(open===sheetOn())return;
  p.classList.toggle('open',open);$('f-scrim').hidden=!open;$('f-open').setAttribute('aria-expanded',open);document.body.classList.toggle('mk-lock',open);
  if(open){p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');sheetFrom=document.activeElement;history.pushState({mkSheet:1},'');$('f-close').focus()}
  else{p.removeAttribute('role');p.removeAttribute('aria-modal');p.style.transform='';const b=sheetFrom&&sheetFrom.isConnected&&sheetFrom!==document.body?sheetFrom:$('f-open');if(b.offsetParent)b.focus({preventScroll:true})}
}
const feedClose=()=>{if(!sheetOn())return;if(history.state?.mkSheet)history.back();else feedSheet(false)};
addEventListener('popstate',()=>{if(sheetOn()&&!history.state?.mkSheet)feedSheet(false)});
matchMedia('(max-width:1024px)').addEventListener('change',e=>{if(!e.matches)feedSheet(false)});
$('f-open').addEventListener('click',()=>feedSheet(true));
for(const id of ['f-close','f-show','f-scrim'])$(id).addEventListener('click',feedClose);
$('f-reset2').addEventListener('click',()=>feedSet(mkReset({})));
$('f-panel').addEventListener('keydown',e=>{
  if(!sheetOn())return;
  if(e.key==='Escape'){e.preventDefault();return feedClose()}
  if(e.key!=='Tab')return;
  const a=[...$('f-panel').querySelectorAll('button,input,select')].filter(x=>x.offsetParent&&!x.disabled);
  if(!a.length)return;const i=a.indexOf(document.activeElement);
  if(e.shiftKey&&i<=0){e.preventDefault();a.at(-1).focus()}else if(!e.shiftKey&&i===a.length-1){e.preventDefault();a[0].focus()}
});
{
  const ph=$('f-panel').querySelector('.mk-ph');let y0=null;
  ph.addEventListener('touchstart',e=>{y0=e.touches[0].clientY},{passive:true});
  ph.addEventListener('touchmove',e=>{if(y0==null)return;const d=e.touches[0].clientY-y0;if(d>0)$('f-panel').style.transform=`translateY(${d}px)`},{passive:true});
  ph.addEventListener('touchend',e=>{if(y0==null)return;const d=e.changedTouches[0].clientY-y0;y0=null;$('f-panel').style.transform='';if(d>80)feedClose()});
}
