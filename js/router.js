// ---------- маршруты (D2) ----------
// Адрес сайта это хеш. route() разбирает его в {view, id, tab}, guard() решает, что человеку с этой ролью положено видеть.
//   #home  #tasks  #templates  #task/<id>  #create[/<шаблон>]  #cabinet/<вкладка>  #review/<id задания>  #p/<id студента>
// Старые адреса из писем работают: #portfolio, #cabinet без вкладки.
const VIEWS=['home','tasks','templates','create','task','cabinet','review','portfolio','p'];
const PRIVATE=['cabinet','review','create','portfolio']; // после выхода отсюда уходим на главную
const TABS={student:['overview','tasks','portfolio','saved','reviews','skills','settings'],company:['overview','tasks','inbox','students','reviews','history','settings']};
const TAB_NAME={
  student:{overview:L('Обзор'),tasks:L('Мои задания'),portfolio:L('Портфолио'),saved:L('Сохранённые'),reviews:L('Отзывы'),skills:L('Навыки'),settings:L('Настройки')},
  company:{overview:L('Обзор'),tasks:L('Задания'),inbox:L('Решения'),students:L('Студенты'),reviews:L('Отзывы студентам'),history:L('История'),settings:L('Настройки')}
};
const START={student:'#tasks',company:'#cabinet/overview'};
const TITLE0=document.title;

// Адрес → {view,id,tab}. Неизвестное это главная. Без id задание и портфолио ведут в список.
function route(h){
  const a=String(h??location.hash).replace(/^#/,'').split('?')[0].split('/'),v=a[0],id=a[1]||'';
  if(!VIEWS.includes(v))return {view:'home',id:'',tab:''};
  if(v==='task')return id?{view:v,id,tab:''}:{view:'tasks',id:'',tab:''};
  if(v==='review')return id?{view:v,id,tab:''}:{view:'cabinet',id:'',tab:''};
  if(v==='p')return id?{view:v,id,tab:''}:{view:'home',id:'',tab:''};
  if(v==='create')return {view:v,id,tab:''};
  if(v==='cabinet')return {view:v,id:'',tab:id};
  return {view:v,id:'',tab:''};
}
const hashOf=r=>'#'+(r.view==='cabinet'?'cabinet'+(r.tab?'/'+r.tab:''):r.view+(r.id?'/'+r.id:''));
// Номер записи (state.i, boot.js) сохраняем: без него «Назад» с начатой формы уводит на лишнюю запись.
const goTo=v=>history.replaceState(history.state,'',location.pathname+location.search+'#'+v);
// Что положено этой роли (UX_FLOW §2). Возвращает экран для показа и, если нужно, переброс с сообщением или окно входа.
function guard(r,role){
  const to=h=>({r:route(h)}),g=role==='guest';
  switch(r.view){
    case 'tasks':if(role==='company')return {...to('#cabinet/overview'),say:L('Этот раздел для студентов')};break;
    case 'create':
      if(g)return {...to('#home'),login:['company','signup'],back:hashOf(r)};
      if(role==='student')return {...to('#tasks'),say:L('Этот раздел для организаций')};break;
    case 'review':
      if(g)return {...to('#home'),login:['company','signin'],back:hashOf(r)};
      if(role==='student')return {...to('#tasks'),say:L('Этот раздел для организаций')};break;
    case 'portfolio':
      if(g)return {...to('#home'),login:['student','signin'],back:'#portfolio'};
      return to(role==='company'?'#cabinet/students':'#cabinet/overview');
    case 'cabinet':
      if(g)return {...to('#home'),login:['student','signin'],back:hashOf(r)};
      if(!TABS[role].includes(r.tab))return to('#cabinet/overview');
  }
  return {r};
}
// Подходит ли адрес этой роли без переброса. Нужен, чтобы после входа вернуть человека туда, где он был.
const canSee=(role,h)=>{const g=guard(route(h),role);return !g.say&&!g.login};
const okBack=(h,role)=>h&&canSee(role,h)?h:'';
// data-back у кнопок: id задания (как раньше) или готовый адрес.
const backOf=v=>!v?'':v[0]==='#'?v:'#task/'+v;
let backRoute=''; // куда вернуть человека после входа или регистрации (полный адрес)
const curBack=()=>{const r=route();return r.view==='home'?'':hashOf(r)};

// ---------- что ждёт действия: счётчики в меню ----------
function need(){
  const z={tasks:0,inbox:0,late:0},u=S.user;
  if(!u||!loaded)return z;
  if(u.role==='student')S.subs.forEach(s=>{
    if(s.stId!==u.id)return;const t=S.tasks.find(x=>x.id===s.task);if(!t)return;
    if(s.ev?.win){if(s.ev.rwd==='given'||s.ev.rwd!=='received'&&!contact?.share)z.tasks++}
    else if(late(t)&&!claims[s.id])z.tasks++;
  });
  else{
    const mine=new Set(S.tasks.filter(t=>t.coId===u.id).map(t=>t.id));
    S.subs.forEach(s=>{const t=S.tasks.find(x=>x.id===s.task);if(mine.has(s.task)&&!s.ev&&!t?.out)z.inbox++});
    z.late=S.tasks.filter(t=>t.coId===u.id&&late(t)).length;
  }
  return z;
}
const ini=n=>(String(n).match(/[\p{L}\p{N}]+/gu)||['?']).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const bdg=n=>n?`<span class="bdg" aria-hidden="true">${n>99?'99+':n}</span>`:'';
const needL=(t,n)=>n?` aria-label="${esc(L`${t}, нужно действие: ${n}`)}"`:'';

// ---------- шапка и нижняя навигация по ролям (UX_FLOW §1, MOBILE_UX §1) ----------
function navItems(role,n){
  const T=r=>r.view==='tasks'||r.view==='task',C=k=>r=>r.view==='cabinet'&&r.tab===k;
  if(role==='student')return [{h:'#tasks',t:L('Задания'),on:T},{h:'#cabinet/tasks',t:L('Мои задания'),on:C('tasks'),n:n.tasks},{h:'#cabinet/saved',t:L('Сохранённые'),on:C('saved')},{h:'#cabinet/portfolio',t:L('Портфолио'),on:C('portfolio')}];
  if(role==='company')return [{h:'#create',t:L('Разместить задание'),on:r=>r.view==='create',c:'btn biz sm'},{h:'#cabinet/tasks',t:L('Задания'),on:r=>C('tasks')(r)||r.view==='review',n:n.late},{h:'#cabinet/inbox',t:L('Решения'),on:C('inbox'),n:n.inbox},{h:'#cabinet/students',t:L('Студенты'),on:C('students')},{h:'#templates',t:L('Шаблоны'),on:r=>r.view==='templates'}];
  return [{h:'#tasks',t:L('Задания'),on:T},{h:'#templates',t:L('Шаблоны'),on:r=>r.view==='templates'},{s:'how',t:L('Как это работает')},{s:'prices',t:L('Тарифы')},{s:'faq',t:L('Вопросы')}];
}
function bnavItems(role,n){
  const C=(...k)=>r=>r.view==='cabinet'&&k.includes(r.tab),X=(...k)=>r=>r.view==='cabinet'&&!k.includes(r.tab);
  if(role==='student')return [{h:'#tasks',i:'search',t:L('Задания'),on:r=>r.view==='tasks'||r.view==='task'},{h:'#cabinet/saved',i:'bookmark',t:L('Сохранённые'),on:C('saved')},{h:'#cabinet/tasks',i:'list-checks',t:L('Мои задания'),on:C('tasks'),n:n.tasks},{h:'#cabinet/overview',i:'user-round',t:L('Кабинет'),on:X('saved','tasks')}];
  return [{h:'#cabinet/tasks',i:'briefcase',t:L('Задания'),on:r=>C('tasks')(r)||r.view==='review',n:n.late},{h:'#cabinet/inbox',i:'inbox',t:L('Решения'),on:C('inbox'),n:n.inbox},{h:'#create',i:'plus',t:L('Создать'),on:r=>r.view==='create'},{h:'#cabinet/overview',i:'user-round',t:L('Кабинет'),on:X('tasks','inbox')}];
}
let bn=null;
function paintNav(r,role){
  const u=S.user,n=need();
  $('logo').setAttribute('href',u?START[role]:'#home');
  $('links').innerHTML=navItems(role,n).map(i=>{
    if(i.s)return `<button type="button" data-scroll="${i.s}">${i.t}</button>`;
    const on=i.on(r),btn=/\bbtn\b/.test(i.c||'');
    return `<a href="${i.h}" class="${i.c||''}${on&&!btn?' on':''}"${on?' aria-current="page"':''}${needL(i.t,i.n)}>${i.t}${bdg(i.n)}</a>`;
  }).join('');
  spy();
  const w=$('who');
  if(u){w.innerHTML=`<span class="av-s" aria-hidden="true">${esc(ini(u.name))}</span><span class="who-n">${esc(u.name)}</span>${ic('chevron-down','s16')}`;w.setAttribute('aria-label',L('Аккаунт')+': '+u.name);w.setAttribute('aria-haspopup','dialog')}
  else{w.innerHTML=ic('log-in')+L('<span>Войти</span>');w.removeAttribute('aria-label');w.removeAttribute('aria-haspopup')}
  $('reg').hidden=$('menu-btn').hidden=!!u;
  // нижняя навигация только у вошедших; элемента нет в странице, пока человек гость
  if(!u){bn?.remove();bn=null}
  else{
    if(!bn){bn=document.createElement('nav');bn.id='bnav';bn.className='bnav';bn.setAttribute('aria-label',L('Основные разделы'));document.body.insertBefore(bn,$('fab'))}
    bn.innerHTML=bnavItems(role,n).map(i=>{const on=i.on(r);return `<a href="${i.h}"${on?' aria-current="page"':''}${needL(i.t,i.n)}>${ic(i.i)}<span>${i.t}</span>${bdg(i.n)}</a>`}).join('');
  }
  $('fab').hidden=!(u?.role==='student'&&prefs&&askChat&&loaded);
}
// На главной в меню подсвечен раздел, который сейчас на экране.
function spy(){
  const home=$('v-home').classList.contains('on');let cur=null,top=-1e9;const all=document.querySelectorAll('#links [data-scroll]');
  if(home)all.forEach(b=>{const e=$(b.dataset.scroll),y=e?e.getBoundingClientRect().top:1e9;if(y<innerHeight*.4&&y>top&&b.offsetWidth){top=y;cur=b}});
  all.forEach(b=>{if(b.classList.contains('on')!==(b===cur)){b.classList.toggle('on',b===cur);b===cur?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current')}});
}
let spyT=0;addEventListener('scroll',()=>{if(!spyT)spyT=requestAnimationFrame(()=>{spyT=0;spy()})},{passive:true});

// Заголовок вкладки и фокус на h1 при смене экрана (но не при первой загрузке и не при обновлении данных).
function setTitle(r,role){
  const n={tasks:L('Задания'),templates:L('Шаблоны'),create:L('Новое задание'),task:taskName(r.id),review:L('Оценка решений'),p:L('Портфолио'),
    cabinet:r.tab==='overview'?L('Кабинет'):(TAB_NAME[role]?.[r.tab]||'')+' · '+L('Кабинет')}[r.view];
  document.title=n?n+' · Mansap':TITLE0;
}
let lastKey=null,here={view:'home',id:'',tab:''}; // here: экран, который показан сейчас
function focusHead(){const h=document.querySelector('.view.on h1');if(!h)return;h.tabIndex=-1;h.focus({preventScroll:true})}

function render(){
  const u=S.user,role=u?.role||'guest',onTab=!!document.activeElement?.closest?.('#cab-tabs'); // переключают вкладки с клавиатуры: фокус остаётся на вкладке
  let r=route();const g=guard(r,role);
  if(g.r!==r){r=g.r;goTo(hashOf(r).slice(1))}
  if(g.say)toast(g.say);
  if(g.login){backRoute=g.back||'';setTimeout(()=>login(...g.login),0)}
  if(r.view==='create'&&r.id&&(r.id==='own'||TPL.some(t=>t.id===r.id)))selTpl=r.id;
  if(r.view!=='create')cwLeave();
  here=r;
  if(r.view!=='task')$('t-abar')?.remove();
  if(r.view!=='review')$('rv-abar')?.remove();
  if(r.view!=='tasks'&&typeof sheetOn==='function'&&sheetOn())feedSheet(false);
  const sec=r.view==='p'?'portfolio':r.view;
  document.querySelectorAll('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+sec));
  document.documentElement.classList.remove('boot','pre-home','pre-tasks'); // ставит скрипт в <head> index.html
  paintNav(r,role);
  ({home:renderHome,tasks:renderFeed,templates:renderTemplates,create:renderCreate,task:renderTask,cabinet:renderCabinet,review:renderReview,p:()=>renderPublic(r.id)})[r.view]();
  const key=hashOf(r);
  if(lastKey!==null&&key!==lastKey){if(onTab&&r.view==='cabinet'&&$('tab-'+r.tab))$('tab-'+r.tab).focus({preventScroll:true});else focusHead()}
  lastKey=key;
  setTitle(r,role);
  setTimeout(maybeSurvey,0);
}

// Библиотека шаблонов (PAGE_STRUCTURE §4): шесть карточек и «С чистого листа». У каждой результат, чек-лист по кнопке и пример задания.
// Компания и гость идут на #create/<шаблон> (гость сначала регистрируется и возвращается на тот же адрес), студенту доступны только примеры.
const tplEx=id=>EXAMPLES.find(x=>x.tpl===id&&!x.only)?.id||'ex7';
function tplPage(t,stu){
  const own=!t,D=own?{c:'stu',i:'pencil-line'}:DIR[t.dir],id=own?'own':t.id,n=own?0:t.checks.length;
  const use=stu?'':`<a class="btn" href="#create/${id}" data-tpl="${id}">${own?L('Создать своё'):L('Использовать шаблон')}${ic('arrow-right','s16')}</a>`;
  const ex=`<a class="btn${stu?'':' ghost'}" href="#task/${tplEx(id)}">${L('Смотреть пример')}</a>`;
  return `<article class="tplc tone-${D.c}"><div class="top"><span><span class="ico">${ic(D.i)}</span>${own?L('<span class="pill tone-stu">Своё</span>'):dirPill(t.dir)}</span></div>
    <h3>${own?L('С чистого листа'):t.title}</h3><p>${own?L('Сами придумаете название, результат и чек-лист оценки.'):t.res}</p>
    ${own?L`<span class="cl">${ic('check','s16')}От 2 до 8 своих пунктов</span>`:`<details class="tp-det"><summary class="cl">${L`${ic('check','s16')}${n} ${plural(n,L('пункт'),L('пункта'),L('пунктов'))} в чек-листе`}</summary><ol class="tp-checks all">${t.checks.map((c,i)=>`<li><span class="num" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span>${c}</span></li>`).join('')}</ol></details>`}
    ${own?'':`<p class="tp-time">${L`Обычно ${t.time}`}</p>`}
    <div class="acts">${use}${ex}</div></article>`;
}
function renderTemplates(){
  const stu=S.user?.role==='student';
  $('tpl-note').hidden=!stu;
  $('tpl-grid').innerHTML=TPL.map(t=>tplPage(t,stu)).join('')+tplPage(null,stu);
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-task],[data-tpl],[data-f],[data-pf],[data-login],[data-reeval],[data-k],[data-r],[data-swap],[data-copy],[data-act],[data-madd],[data-mdel],[data-fav],[data-share],[data-tk],[data-cf],[data-reg],[data-out],#logout,#l-eye,#m-again');
  const sc=e.target.closest('[data-prices],[data-scroll]');
  // ссылки внутри окон «Меню» и «Аккаунт» закрывают окно и идут дальше сами
  if(e.target.closest('[data-close]')&&$('dlg').open)$('dlg').close();
  if(sc){e.preventDefault();const id=sc.dataset.scroll||'prices';if(route().view!=='home')location.hash='home';setTimeout(()=>$(id).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),60);return}
  if(!b)return;
  if(b.dataset.task){openTask(b.dataset.task)}
  else if(b.dataset.share){shareTask(b.dataset.share)}
  else if(b.dataset.tk){taskMain(b)}
  else if(b.dataset.act)onAct(b);
  else if(b.dataset.madd){const x=$(b.dataset.madd);if(x.children.length>=(+x.dataset.max||5))return toast(L('Больше ссылок добавить нельзя: всего до 5'));x.insertAdjacentHTML('beforeend',matRow());x.lastElementChild.querySelector('input').focus()}
  else if('mdel' in b.dataset){const w=b.closest('.mrow'),x=w.parentNode;w.remove();if(!x.children.length)x.innerHTML=matRow()}
  else if(b.dataset.tpl)tplGo(b.dataset.tpl);
  else if(b.dataset.f){feedSet({dir:b.dataset.f})}
  else if(b.dataset.pf){pfId=b.dataset.pf;if($('dlg').open)$('dlg').close();const r=route();if(r.view==='cabinet'&&r.tab==='students')renderPortfolio();else location.hash='cabinet/students';window.scrollTo({top:0})}
  else if(b.dataset.fav){favToggle(b.dataset.fav)}
  else if(b.dataset.cf){cabF=b.dataset.cf;renderCabinet()}
  else if(b.dataset.login){backRoute=backOf(b.dataset.back);login(b.dataset.login,'signup')}
  else if('reg' in b.dataset){backRoute=curBack();login('student','signup')}
  else if(b.dataset.swap){login($('login-form').dataset.role,b.dataset.swap)}
  else if(b.id==='m-again')mailAgain(b);
  else if(b.id==='logout'||b.dataset.out!==undefined){
    // с личных экранов уходим на главную, на публичных (задание, шаблоны, портфолио, лента) остаёмся
    const priv=PRIVATE.includes(route().view);
    await sb.auth.signOut().catch(()=>{});draft.clear();S=blank();wipe();loaded=false;save();$('dlg').close();
    if(priv&&location.hash!=='#home')location.hash='home';
    render();window.scrollTo({top:0});toast(L('Вы вышли из аккаунта'));sync(true);
  }
  else if(b.id==='l-eye'){const inp=$('l-pass'),show=inp.type==='password';inp.type=show?'text':'password';b.textContent=show?L('Скрыть'):L('Показать');b.setAttribute('aria-pressed',show);b.setAttribute('aria-label',show?L('Скрыть пароль'):L('Показать пароль'));inp.focus()}
  else if(b.dataset.copy){try{await navigator.clipboard.writeText(b.dataset.copy);toast(L('Ссылка скопирована'))}catch(err){toast(L('Не получилось скопировать. Выделите ссылку и скопируйте вручную'))}}
  else if(b.dataset.reeval){reeval=b.dataset.reeval;render()}
  else if(b.dataset.k){b.parentNode.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});['file','link','text'].forEach(k=>$('k-'+k).hidden=k!==b.dataset.k)}
  else if(b.dataset.r){
    const co=b.dataset.r==='company';
    b.parentNode.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});
    $('login-form').dataset.role=b.dataset.r;
    $('l-name').textContent=co?L('Название организации'):L('Имя и фамилия');
    $('l-n').placeholder=NAME_PH[b.dataset.r];$('l-n').autocomplete=co?'organization':'name';
    $('l-st1').hidden=co;$('l-study').required=!co;$('l-tg1').hidden=co;$('l-tg').required=!co;$('l-minor').hidden=co;$('l-err').hidden=true;
  }
});
// Вкладки кабинета: стрелки переключают соседние
document.addEventListener('keydown',e=>{
  const t=e.target.closest?.('#cab-tabs [role=tab]');if(!t||!/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key))return;
  const a=[...$('cab-tabs').querySelectorAll('[role=tab]')],i=a.indexOf(t),j=e.key==='Home'?0:e.key==='End'?a.length-1:(i+(e.key==='ArrowRight'?1:-1)+a.length)%a.length;
  e.preventDefault();a[j].focus();a[j].click();
});
// Повторное касание активного пункта нижней панели прокручивает вверх
document.addEventListener('click',e=>{const a=e.target.closest('.bnav a[aria-current=page]');if(a){e.preventDefault();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}});
