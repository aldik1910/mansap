// ---------- карточки и разделы ----------
const score=ev=>ev?Math.round(ev.c.reduce((a,b)=>a+b,0)/ev.c.length*50)/10:null;
const subsOf=tid=>S.subs.filter(s=>s.task===tid);
const stars=r=>L`<span class="stars" role="img" aria-label="${r??0} из 5">${[1,2,3,4,5].map(k=>`<svg class="i${k<=Math.round(r||0)?' on':''}" aria-hidden="true"><use href="img/icons.svg#star"/></svg>`).join('')}</span>`;
const scoreHtml=r=>`<span class="score">${r}<small>/ 5</small></span>`;
const shown=new Set();
const winPill=id=>{const f=!shown.has(id);shown.add(id);return L`<span class="pill solid tone-biz win${f&&window.MOTION?' shine':''}">${ic('trophy','s16')}Победитель</span>`};
const rwText=t=>t.rw==='money'?money(t.amt):RW[t.rw]||RW.review;
let loadErr=false;
const waiting=()=>loadErr?empty('inbox',L('Не удалось загрузить задания'),L('Проверьте интернет и попробуйте ещё раз.'),L('<button type="button" class="btn sm ghost" data-act="reload">Повторить</button>')):L`<div class="empty load" role="status" style="grid-column:1/-1">Загружаем задания…</div>`;

function tplCard(t,btn){
  const D=DIR[t.dir],sel=btn&&selTpl===t.id,n=t.checks.length;
  return L`<button type="button" class="tplc tone-${D.c}${sel?' sel':''}" data-tpl="${t.id}"${btn?` aria-pressed="${sel}"`:''}>
    <span class="top"><span><span class="ico">${ic(D.i)}</span>${dirPill(t.dir)}</span></span>
    <h3>${t.title}</h3><p>${t.res}</p>
    <span class="cl">${ic('check','s16')}${n} ${plural(n,L('пункт'),L('пункта'),L('пунктов'))} в чек-листе</span>
    <span class="go">${btn?(sel?L('Выбран'):L('Выбрать шаблон')):L('Использовать шаблон')}${ic(sel?'check':'arrow-right','s16')}</span></button>`;
}
// Пункты своего чек-листа: каждый с новой строки.
const critList=()=>$('c-crit').value.split('\n').map(x=>x.trim()).filter(Boolean);
const critHtml=a=>a.map(c=>`<li>${ic('check','s16')}<span>${c}</span></li>`).join('');
function ownCard(plain){
  const sel=!plain&&selTpl==='own';
  return L`<button type="button" class="tplc tone-stu${sel?' sel':''}" data-tpl="own" aria-pressed="${sel}">
    <span class="top"><span><span class="ico">${ic('pencil-line')}</span><span class="pill tone-stu">Своё</span></span></span>
    <h3>С чистого листа</h3><p>Сами придумаете название, результат и чек-лист оценки.</p>
    <span class="cl">${ic('check','s16')}От 2 до 8 своих пунктов</span>
    <span class="go">${sel?L('Выбрано'):L('Создать своё')}${ic(sel?'check':'arrow-right','s16')}</span></button>`;
}
function taskCard(t){
  const T=tplOf(t),D=DIR[T.dir],n=t.n??subsOf(t.id).length;
  return `<button type="button" class="task tone-${D.c}" data-task="${esc(t.id)}">
    <span class="top"><span><span class="ico">${ic(D.i)}</span>${dirPill(T.dir)}</span><span class="mut" style="font-size:15px">${t.ex?L('Пример'):t.closed?L('Завершено'):L('до ')+fdate(t.dl)}</span></span>
    <h3>${T.title}</h3><span class="co">${esc(t.co)}</span>${suits(t)?L`<span class="fit">${ic('star','s16')}Вам подходит</span>`:''}
    <p>${esc(t.about)}</p>
    <span class="meta"><span class="rew">${ic(RWI[t.rw]||RWI.review)}${rwText(t)}</span><span class="mut">${t.ex?L('для примера'):n+' '+plural(n,L('решение'),L('решения'),L('решений'))}</span></span></button>`;
}

// ---------- главная #home (PAGE_STRUCTURE §1) ----------
// Все имена с префиксом home: файлы грузятся в одной области видимости, одинаковое имя в двух файлах ломает оба.
const HOME_MIN=10; // D9: числа площадки показываем, когда каждое не меньше 10
const homePts=n=>n+' '+plural(n,L('пункт'),L('пункта'),L('пунктов'));
// Лента проверки: k залитых сегментов из n. Для чек-листа задания и шаблона k=0 (контур: пункт есть).
const homeProof=(k,n,label)=>`<span class="proof" role="img" aria-label="${esc(label)}">${Array.from({length:n},(_,i)=>`<i${i<k?' class="on"':''}></i>`).join('')}</span>`;
// Выбор направления для ленты: как у кнопок фильтра (глобальная filter из core.js, её читает feed.js), затем переход на #tasks.
// Если лента перейдёт на market.js, менять нужно только эту функцию.
function homeOpenDir(d){filter=d;if(location.hash==='#tasks')renderFeed();else location.hash='tasks'}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-dir]');
  if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey)return;
  e.preventDefault();homeOpenDir(a.dataset.dir);
});

// Кнопки первого экрана по роли: гость выбирает сторону, студент продолжает, компания создаёт задание.
function homeCta(role){
  const a=(h,c,i,t)=>`<a class="btn${c}" href="${h}">${ic(i)}${t}</a>`;
  if(role==='student')return a('#cabinet/overview','','arrow-right',L('Продолжить'))+a('#tasks',' ghost','search',L('Найти задание'));
  if(role==='company')return a('#create',' biz','layout-template',L('Создать задание'))+a('#cabinet/tasks',' ghost','briefcase',L('Задания'));
  return a('#tasks','','search',L('Найти задание'))+a('#create',' ghost','layout-template',L('Разместить задание'));
}

// Числа площадки только из базы и только если каждое не меньше порога. Иначе null: на главной остаются факты с источниками.
function homeStats(){
  const ok=S.tasks.filter(t=>t.rev==='approved');
  const v={open:S.tasks.filter(live).length,orgs:new Set(ok.map(t=>t.coId)).size,subs:ok.reduce((a,t)=>a+(t.n||0),0),won:ok.filter(t=>t.out==='winner').length};
  return Object.values(v).every(x=>x>=HOME_MIN)?v:null;
}
const homeStatsHtml=v=>`<div class="stats">${[[L('Открытых заданий'),v.open],[L('Компаний с заданиями'),v.orgs],[L('Решений'),v.subs],[L('Завершено с победителем'),v.won]].map(([k,n])=>`<div class="stat"><div class="k">${k}</div><div class="v num">${n.toLocaleString('ru-RU')}</div></div>`).join('')}</div><p class="h-note">${L('Считаем по данным сайта сегодня')}</p>`;

// Карточка задания (task-card из COMPONENT_GUIDELINES): ссылка на #task/<id>, лента проверки с числом пунктов, сохранить.
function homeTask(t,role){
  const T=tplOf(t),D=DIR[T.dir]||DIR['Другое'],n=T.checks.length,c=t.n??subsOf(t.id).length,id=esc(t.id);
  const when=t.ex?`<span class="pill">${L('Пример')}</span>`:`<span class="when">${t.closed?L('Завершено'):L('до ')+fdate(t.dl)}</span>`;
  const save=role==='company'?'':`<button type="button" class="icon-btn fav" data-fav="${id}" aria-pressed="${fav.has(t.id)}" aria-label="${L('Сохранить')}" title="${L('Сохранить')}">${ic('bookmark')}</button>`;
  return `<article class="card link task tone-${D.c}"><div class="top"><span class="dir"><span class="tile">${ic(D.i)}</span>${L(T.dir)}</span>${when}</div>
    <h3><a href="#task/${id}">${T.title}</a></h3><p class="co">${esc(t.co)}</p><p>${esc(t.about)}</p>
    <div class="meta"><span>${ic(RWI[t.rw]||RWI.review,'s16')}${rwText(t)}</span><span>${t.ex?L('для примера'):c+' '+plural(c,L('решение'),L('решения'),L('решений'))}</span></div>
    <div class="foot"><span class="pf-n">${homeProof(0,n,homePts(n))}<span class="proof-cap">${homePts(n)}</span></span>${save}</div></article>`;
}
const homeSkel=()=>Array(3).fill('<div class="card task" aria-hidden="true"><span class="sk t"></span><span class="sk"></span><span class="sk"></span><span class="sk b"></span></div>').join('');
// Популярные: открытые задания по числу решений, затем свежие. Меньше трёх: добор примерами с меткой «Пример».
function homePopular(role){
  const real=S.tasks.map((t,i)=>[t,i]).filter(([t])=>live(t)).sort((a,b)=>b[0].n-a[0].n||b[1]-a[1]).map(x=>x[0]).slice(0,3);
  const list=loaded&&real.length<3?real.concat(EXAMPLES.filter(x=>!x.only).slice(0,3-real.length)):real;
  return list.length?list.map(t=>homeTask(t,role)).join(''):loadErr&&!loaded?waiting():homeSkel();
}

// Шаблон в списке: вся строка ведёт на #create/<шаблон> (data-tpl: гость после регистрации возвращается в мастер).
function homeTplRow(t){
  const D=DIR[t.dir],n=t.checks.length;
  return `<article class="tpl-row tone-${D.c}"><span class="tile">${ic(D.i)}</span><div><h3><a href="#create/${t.id}" data-tpl="${t.id}">${t.title}</a></h3><p>${t.res}</p>
    <div class="proof-wrap">${dirPill(t.dir)}${homeProof(0,n,homePts(n))}<span class="proof-cap">${homePts(n)}</span></div></div>${ic('arrow-right')}</article>`;
}

// Каталог: три группы направлений из DG, число открытых заданий только если оно больше 0.
function homeDirs(){
  const cnt={};S.tasks.filter(live).forEach(t=>{const d=tplOf(t).dir;cnt[d]=(cnt[d]||0)+1});
  return DG.map(([g,o])=>`<div class="dg"><h3>${g}</h3><div class="dgl">${Object.keys(o).map(d=>`<a class="chip tone-${DIR[d].c}" href="#tasks" data-dir="${esc(d)}">${ic(DIR[d].i,'s16')}${L(d)}${cnt[d]?L` <b aria-label="заданий: ${cnt[d]}">${cnt[d]}</b>`:''}</a>`).join('')}</div></div>`).join('');
}

// Пример портфолио: придуманные данные с явной пометкой. Настоящие работы студентов не выводим (D9).
function homePortfolio(){
  const row=(id,k,win)=>{const T=tpl(id),n=T.checks.length,lab=L`${k} из ${n}`;
    return `<li${win?' class="tone-biz"':''}><div class="row">${dirPill(T.dir)}${win?`<span class="pill solid tone-biz">${ic('trophy','s16')}${L('Победитель')}</span>`:''}</div><b>${T.title}</b>
      <div class="pfx-m">${homeProof(k,n,lab)}<span class="proof-cap">${lab}</span></div>${win?`<q>${L('«Посты в нашем стиле, берём все три»')}</q>`:''}</li>`};
  return `<div class="pfx-who"><span class="pfx-av">${ic('user-round','s24')}</span><div><b>${L('Ваше имя')}</b><span class="mut">${L('Вуз и курс')}</span></div><span class="pill">${L('Пример')}</span></div>
    <ul class="pfx-list">${row('smm',4,true)}${row('logo',3)}${row('text',3)}</ul>
    <p class="pfx-note">${L('Это пример: настоящие работы студентов здесь не показываем.')}</p>`;
}

function renderHome(){
  const role=S.user?.role||'guest',st=loaded?homeStats():null;
  $('v-home').dataset.role=role;
  put($('h-cta'),homeCta(role));
  // цифры: числа площадки или факты с источниками
  $('h-facts').hidden=!!st;$('h-stats').hidden=!st;
  $('h-nums-t').textContent=st?L('Mansap в цифрах'):L('Первая работа в Казахстане: цифры');
  if(st)put($('h-stats'),homeStatsHtml(st));
  put($('home-tasks'),homePopular(role));
  $('home-tasks').setAttribute('aria-busy',String(!loaded&&!S.tasks.some(live)));
  const n=INTS.length;
  $('h-dirs-t').textContent=L`${n} ${plural(n,L('направление'),L('направления'),L('направлений'))}: от SMM до программирования`;
  put($('h-dirs'),homeDirs());
  put($('h-pf'),homePortfolio());
  put($('home-tpl'),TPL.map(homeTplRow).join(''));
  window.reveal?.($('home-tpl'));window.reveal?.($('home-tasks'));
}
