// Команда под проект: компания делит проект на 2–4 роли, студенты сами их занимают.
// Роль это обычное задание (t.proj), поэтому сдача, оценка и награда идут кодом страницы.
// Скрипт страницы закрыт от остальных файлов, всё нужное он передаёт сюда сам: mansapTeam(api).
// st() отдаёт свежие S, contact, dbDirs, teams, loaded, form. teams=null: в базе ещё нет команд, раздел скрыт.
window.mansapTeam=({$,ic,esc,ask,q,sb,ints,plural,tplOf,rwText,fdate,todayKZ,dirPill,actBtn,subBlock,outcomeNote,contactLink,askContact,matRow,readMats,sync,toast,errText,notify,busy,aiPing,junk,late,RWI,DG,DIR,INTL,OWN,MAIL_URL,ERR,st})=>{
const MAX=4,MIN=2,DAYS=[[5,'5 дней'],[7,'Неделя'],[10,'10 дней'],[14,'2 недели'],[21,'3 недели'],[30,'Месяц']];
let mode=false,draft=null,warned='',aiOn;
const T=()=>st().teams;
const me=()=>st().S.user;
const byId=id=>T()?.list.find(p=>p.id===id);
const rolesOf=p=>st().S.tasks.filter(t=>t.proj===p.id).sort((a,b)=>a.n0<b.n0?-1:1);
const task=id=>st().S.tasks.find(t=>t.id===id);
const who=t=>T().people.find(m=>m.task===t.id);
const free=t=>!t.shut&&!T().taken.has(t.id);
const my=p=>T().people.find(m=>m.project===p.id&&m.st===me()?.id);
const ppl=n=>n+' '+plural(n,'роль','роли','ролей');
// Набор идёт: проект не закрыт, срок не вышел, есть место. До сборки закрытая роль останавливает набор целиком.
const seeking=p=>!p.closed_at&&p.gather_by>=todayKZ()&&(p.ready_at||!rolesOf(p).some(t=>t.shut))&&rolesOf(p).some(free);
const active=p=>!!p.ready_at&&rolesOf(p).some(t=>!t.shut);
// Свою роль можно сдавать, когда команда собрана.
const can=t=>{const p=T()&&byId(t.proj);return !!p?.ready_at&&!t.closed&&who(t)?.st===me()?.id};
const reward=p=>{const a=rolesOf(p),m=a.map(t=>t.amt),lo=Math.min(...m);return a[0]?.rw==='money'?(lo===Math.max(...m)?'':'от ')+rwText({rw:'money',amt:lo})+' за роль':rwText(a[0]||{})};

// ---------- лента ----------
function card(p){
  const a=rolesOf(p),n=a.filter(free).length;
  return `<button type="button" class="task tm-card tone-stu" data-act="team-open" data-id="${esc(p.id)}">
    <span class="top"><span><span class="ico">${ic('users')}</span><span class="pill tone-stu">Команда</span></span><span class="mut" style="font-size:15px">набор до ${fdate(p.gather_by)}</span></span>
    <h3>${esc(p.title)}</h3><span class="co">${esc(p.co)}</span>
    <span class="tm-dots">${a.map(t=>{const d=tplOf(t).dir,f=free(t);return `<span class="pill${f?' tone-'+DIR[d].c:''}">${ic(f?DIR[d].i:'check','s16')}${d}<span class="sr">: ${f?'свободно':'занято'}</span></span>`}).join('')}</span>
    <span class="meta"><span class="rew">${ic(RWI[a[0].rw]||RWI.review)}${reward(p)}</span><span class="mut">свободно ${n} из ${a.length}</span></span></button>`;
}
function feed(cur){
  if(!T()||!st().loaded)return '';
  const like=p=>rolesOf(p).some(t=>free(t)&&ints().includes(tplOf(t).dir));
  const a=T().list.filter(p=>seeking(p)&&!my(p)&&(cur==='Все'||rolesOf(p).some(t=>free(t)&&tplOf(t).dir===cur))).reverse().sort((x,y)=>like(y)-like(x));
  return a.length?`<h3 class="feed-h">Проекты ищут команду</h3><p class="mut tm-sub">Каждый берёт свою часть. Когда все роли заняты, команда начинает работу.</p><div class="tasks">${a.map(card).join('')}</div><h3 class="feed-h tm-next">Задания для одного</h3>`:'';
}

// ---------- окно проекта ----------
function roleItem(p,t){
  const R=tplOf(t),u=me(),f=free(t),m=u&&who(t),mine=m&&m.st===u.id,go=f&&seeking(p)&&(!u||u.role==='student'&&!my(p));
  return `<li class="sub"><div class="row"><span class="ico tone-${DIR[R.dir].c}">${ic(DIR[R.dir].i)}</span>${dirPill(R.dir)}<span class="pill${mine?' tone-stu':''}">${mine?'Ваша роль':t.shut?'Закрыта':f?'Свободна':'Занята'}</span></div>
    <div><h3>${R.title}</h3><p>${R.res}</p></div>
    <div class="ticks"><b>Как оценят</b><ul class="mut">${R.checks.map(c=>`<li>${ic('check','s16')}<span>${c}</span></li>`).join('')}</ul></div>
    <div class="row tm-end"><span class="rew">${ic(RWI[t.rw]||RWI.review)}${rwText(t)}</span>${go?u?`<button type="button" class="btn sm" data-act="team-join" data-id="${esc(t.id)}">Занять роль</button>`:`<button type="button" class="btn sm" data-login="student" data-back="${esc(t.id)}">Занять роль</button>`:''}</div></li>`;
}
function open(id){
  const p=T()&&byId(id);if(!p)return;
  const a=rolesOf(p),n=a.filter(free).length,mats=a[0]?.mat||[];
  const state=p.closed_at?'Набор закрыт, команда не собралась.':p.ready_at?(n?'Команда уже работает и ищет человека на освободившуюся роль.':'Команда собрана.'):seeking(p)?`Свободно ${n} из ${a.length}. Набор до ${fdate(p.gather_by)}.`:'Набор сейчас остановлен.';
  $('dlg-body').innerHTML=`<div class="row"><span class="ico tone-stu">${ic('users')}</span><span class="pill tone-stu">Команда</span><span class="pill">${ppl(a.length)}</span></div>
    <div><h2 style="font-size:32px;padding-right:40px;overflow-wrap:anywhere">${esc(p.title)}</h2><p class="mut" style="margin-top:6px">${esc(p.co)}</p></div>
    <p style="overflow-wrap:anywhere">${esc(p.about)}</p>
    <p class="note tone-stu">${state} На работу ${p.days} ${plural(p.days,'день','дня','дней')} со дня, когда соберётся команда.</p>
    <ul class="tm-roles">${a.map(t=>roleItem(p,t)).join('')}</ul>
    ${mats.length?`<div><b>Материалы</b><ul class="matl">${mats.map(m=>`<li><a href="${/^https:\/\//i.test(m.url)?esc(m.url):'#'}" target="_blank" rel="noopener noreferrer nofollow">${ic('external-link','s16')}<span>${esc(m.label)}</span></a></li>`).join('')}</ul></div>`:''}
    ${me()?'':'<p class="mut">Чтобы занять роль, нужен бесплатный аккаунт студента.</p>'}`;
  $('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;
}
const shareBox=c=>c?`<div class="checks"><label><input type="checkbox" id="tm-share"><span>Показать мой контакт ${esc(c.contact)} команде и компании, когда команда соберётся</span></label></div><p class="mut" style="font-size:15px">Можно не открывать или закрыть потом. ${c.minor?'Вам нет 18: открывайте контакт только с согласия родителей или законного представителя.':'Если вам нет 18, открывайте контакт только с согласия родителей.'}</p>`
  :`<p class="note tone-biz">У вас не указан контакт. Без него команде будет трудно договориться. <button type="button" class="swap" data-act="team-contact">Указать контакт</button></p>`;
let joining='';
function join(id){
  const t=task(id),p=t&&byId(t.proj);if(!p)return;joining=id;
  const o={title:'Занять роль?',ok:'Занять роль',done:'',
    body:`<p><b>${tplOf(t).title}</b><br>${esc(p.title)}, ${esc(p.co)}<br>Награда: ${esc(rwText(t))}</p>
      <p>${p.ready_at?`Команда уже работает. Сдать свою часть нужно за ${p.days} ${plural(p.days,'день','дня','дней')}.`:'До сборки команды можно выйти. После сборки остальные рассчитывают на вас, и выйти уже нельзя.'}</p>
      <p class="mut">Компания сразу увидит ваше имя и место учёбы, участники увидят имя после сборки.</p>${shareBox(st().contact)}`,
    run:async()=>{
      const ready=await q(sb.rpc('join_role',{p_task:id,p_share:!!$('tm-share')?.checked}));
      if(ready){rolesOf(p).forEach(x=>notify('team',x.id));notify('team_org',p.id)}
      o.done=ready?'Команда собрана, можно начинать работу':'Роль ваша. Когда команда соберётся, пришлём письмо';
    },
    after:()=>{location.hash='portfolio';setTimeout(show,60)}};
  ask(o);
}
const show=()=>$('my-teams')?.scrollIntoView({block:'start'});

// ---------- портфолио студента ----------
const line=(p,t,m)=>{const R=tplOf(t),self=m?.st===me().id;return `<li><span class="ico tone-${DIR[R.dir].c}">${ic(DIR[R.dir].i)}</span><div><b>${self?'Вы':m?esc(m.name):t.shut?'Роль закрыта':p.ready_at?'Ищем человека':T().taken.has(t.id)?'Место занято':'Место свободно'}</b><small>${R.title}</small>${!self&&m&&p.ready_at?`<small>${m.contact?contactLink(m.contact):'Контакт не открыт'}</small>`:''}</div></li>`};
function mine(){
  if(!T()||!st().loaded)return '';
  const S=st().S,old=p=>new Date(p.closed_at)<Date.now()-14*864e5;
  const a=T().list.filter(p=>my(p)&&(p.closed_at?!old(p):!p.ready_at||active(p))).reverse(),off=T().off.filter(o=>byId(o.project)&&!byId(o.project).closed_at);
  if(!a.length&&!off.length)return '';
  return `<section class="tm-mine" id="my-teams" aria-label="Мои команды">${a.map(p=>{
    const m=my(p),t=task(m.task),r=rolesOf(p),sent=S.subs.some(s=>s.task===t.id&&s.stId===me().id),n=r.filter(x=>T().taken.has(x.id)).length,oc=T().orgs[p.id];
    const say=p.closed_at?'Компания закрыла проект: команда не собралась. Вы можете занять роль в другой.':!p.ready_at?(p.gather_by<todayKZ()?`Набор закончился ${fdate(p.gather_by)}. Компания решает, продлить ли его.`:`Собрано ${n} из ${r.length}. Набор до ${fdate(p.gather_by)}, напишем вам на почту.`)
      :t.out==='winner'?'Вашу часть приняли, команда заканчивает остальное.':t.out==='none'?'Вашу часть не приняли. Ответ компании ниже, в разделе «Мои решения».':sent?'Ваша часть сдана, ждём ответ компании.':t.closed?`Срок прошёл ${fdate(t.dl)}. Напишите компании: она может его продлить.`:`Команда работает. Сдайте свою часть до ${fdate(t.dl)}.`;
    return `<div class="panel tm-p"><div class="tm-top"><span class="ico tone-stu">${ic('users')}</span><div><h3>${esc(p.title)}</h3><p class="mut">${esc(p.co)}${oc?' · '+contactLink(oc):''}</p></div></div>
      <p class="note ${p.closed_at||p.ready_at&&t.closed&&!t.out&&!sent?'tone-biz':'tone-stu'}">${say}</p>
      <ul class="tm-list">${r.map(x=>line(p,x,who(x))).join('')}</ul>
      <div class="row">${can(t)&&!sent?`<button type="button" class="btn sm" data-task="${esc(t.id)}">Сдать свою часть</button>`:''}<button type="button" class="btn sm ghost" data-act="team-open" data-id="${esc(p.id)}">О проекте</button>${p.closed_at?'':actBtn('team-share',t.id,m.share?'Скрыть мой контакт':'Открыть контакт команде')}${!p.ready_at?actBtn('team-leave',t.id,p.closed_at?'Убрать из списка':'Выйти из команды'):''}</div></div>`}).join('')}
    ${off.map(o=>{const p=byId(o.project),t=task(o.task);return `<div class="panel tm-p"><div class="tm-top"><span class="ico">${ic('users')}</span><div><h3>${esc(p.title)}</h3><p class="mut">${esc(p.co)}</p></div></div><p class="reject"><b>Компания освободила вашу роль${t?' «'+tplOf(t).title+'»':''}</b><br>${esc(o.reason)}</p></div>`}).join('')}</section>`;
}

// ---------- кабинет компании ----------
function roleRow(p,t){
  const R=tplOf(t),m=who(t),s=st().S.subs.find(x=>x.task===t.id&&(!m||x.stId===m.st));
  const [lab,tone]=t.out==='winner'?['Принято','tone-stu']:t.out==='none'?['Не подошла','']:t.shut?['Закрыта','']:!m?[p.closed_at?'Закрыта':'Ищем человека','tone-biz']:!p.ready_at?['Занята','tone-stu']:s?['Работа сдана','tone-biz']:t.closed?['Срок прошёл '+fdate(t.dl),'tone-biz']:['Работает до '+fdate(t.dl),'tone-stu'];
  const on=p.ready_at&&m&&!t.shut,a=on?[s?'':actBtn('team-free',t.id,'Освободить роль','x'),late(t)?'':actBtn('extend',t.id,'Продлить срок','calendar'),s&&s.ev?actBtn('nowin',t.id,'Работа не подошла','flag'):''].join(''):'';
  return `<li class="tm-r"><div class="tm-top"><span class="ico tone-${DIR[R.dir].c}">${ic(DIR[R.dir].i)}</span><div><b>${R.title}</b><small>${INTL[R.dir]||R.dir} · ${rwText(t)}</small></div><span class="pill ${tone}">${lab}</span></div>
    ${m&&!s?`<p>${esc(m.name)}${m.study?', '+esc(m.study):''}<br><span class="mut">${m.contact?contactLink(m.contact):p.ready_at?'Студент не открыл контакт':'Контакт появится после сборки, если студент разрешит'}</span></p>`:''}
    ${outcomeNote(t)}${s?subBlock(s,R,t):''}${a?`<div class="row">${a}</div>`:''}</li>`;
}
function cabinet(){
  const u=me();if(!T()||!st().loaded||u?.role!=='company')return '';
  const l=p=>rolesOf(p).some(late)?1:0;
  return T().list.filter(p=>p.org_id===u.id).reverse().sort((a,b)=>l(b)-l(a)).map(p=>{
    const r=rolesOf(p),n=r.filter(t=>T().taken.has(t.id)).length,empty=r.some(free),over=p.gather_by<todayKZ(),shut=!p.ready_at&&!p.closed_at&&r.some(t=>t.shut);
    const say=p.closed_at?'Проект закрыт: команда не собралась':!p.ready_at?`Собрано ${n} из ${r.length}, ${over?'набор закончился '+fdate(p.gather_by):'набор до '+fdate(p.gather_by)}`:active(p)?(empty?'Команда работает, ищем замену '+(over?'(набор закончился)':'до '+fdate(p.gather_by)):'Команда работает'):'Проект завершён';
    const a=p.closed_at||p.ready_at&&!empty?'':[empty&&!shut?actBtn('team-extend',p.id,over?'Искать ещё 7 дней':'Продлить набор','calendar',over?'biz':''):'',actBtn('team-close',p.id,p.ready_at?'Больше не искать':'Закрыть проект','x')].join('');
    return `<div class="panel cabt tone-stu tm-p"><div class="tm-top"><span class="ico">${ic('users')}</span><div><h3>${esc(p.title)}</h3><p class="mut">${say}</p></div><span class="pill tone-stu">Команда</span></div>
      ${shut?`<p class="reject">Администратор скрыл одну из ролей, поэтому набор остановлен. Напишите нам в Telegram @magnus1910.</p>`:!p.ready_at&&!p.closed_at&&over?'<p class="note tone-biz">За это время нашлись не все. Продлите набор или закройте проект.</p>':''}
      <ul class="tm-list tm-cab">${r.map(t=>roleRow(p,t)).join('')}</ul>${a?`<div class="row">${a}</div>`:''}</div>`}).join('');
}

// ---------- новый проект ----------
const dirOpts=v=>{const {dbDirs}=st(),o=d=>`<option value="${d}"${d===v?' selected':''}>${INTL[d]||d}</option>`;return DG.map(([g,x])=>{const l=Object.keys(x).filter(d=>dbDirs.includes(d));return l.length?`<optgroup label="${g}">${l.map(o).join('')}</optgroup>`:''}).join('')+o('Другое')};
const roleForm=(r={})=>`<fieldset class="tm-role"><legend>Роль</legend>
  <label>Направление<select name="dir">${dirOpts(r.dir||'Дизайн')}</select></label>
  <label>Что делает этот человек<input name="title" required maxlength="120" value="${esc(r.title||'')}" placeholder="Например, логотип и вывеска"></label>
  <label>Что он сдаёт<textarea name="res" required maxlength="500" placeholder="Например, логотип в PNG и макет вывески в PDF">${esc(r.res||'')}</textarea></label>
  <label>Чек-лист оценки<textarea name="crit" required placeholder="Каждый пункт с новой строки, от 2 до 8">${esc((r.criteria||[]).join('\n'))}</textarea></label>
  <label class="tm-amt">Награда за роль, ₸<input type="number" name="amt" min="1000" max="10000000" step="500" value="${r.amt||10000}"></label>
  <div class="row"><button type="button" class="swap" data-act="team-ex">Показать пример</button><button type="button" class="swap" data-act="team-del">Убрать роль</button></div></fieldset>`;
function number(){
  const a=[...$('t-roles').children];
  a.forEach((x,i)=>{x.querySelector('legend').textContent='Роль '+(i+1);x.querySelector('[data-act=team-del]').hidden=a.length<=MIN;x.querySelector('[data-act=team-del]').setAttribute('aria-label','Убрать роль '+(i+1))});
  $('t-add').hidden=a.length>=MAX;pay();
}
const pay=()=>{const m=$('t-rw').value==='money';$('t-roles').querySelectorAll('.tm-amt').forEach(x=>{x.hidden=!m;x.querySelector('input').disabled=!m})};
function form(){
  const u=me();
  if(!u.verified||u.approved===false)return `<p class="note tone-biz">${ERR[u.approved===false?'not approved':'verify first']}</p>`;
  return `<form class="panel form" id="t-form"><h3>Команда на проект</h3><p class="mut">Разделите проект на роли, от 2 до 4. Студенты сами займут места. На сбор даём 7 дней, его можно продлить.</p>
    <label>Название проекта<input id="t-title" required maxlength="120" placeholder="Например, открытие второй кофейни"></label>
    <label>Название бизнеса<input id="t-co" required maxlength="120" value="${esc(u.name)}"></label>
    <label>О проекте<textarea id="t-about" required maxlength="2000" placeholder="Что должно получиться в итоге, кто ваши клиенты, что уже есть"></textarea></label>
    <div class="two"><label>Дней на работу<select id="t-days">${DAYS.map(([v,l])=>`<option value="${v}"${v===10?' selected':''}>${l}</option>`).join('')}</select></label>
    <label>Награда<select id="t-rw"><option value="money">Оплата</option><option value="intern">Стажировка</option><option value="review">Отзыв и кейс</option></select></label></div>
    <div id="t-ai" class="lint" hidden><button type="button" class="btn sm ghost" id="t-ai-go" data-act="team-ai">${ic('sparkles','s16')}Разделить на роли с ИИ</button><span class="mut">Описание уйдёт в ИИ-сервис Groq. Не пишите в нём телефоны и личные данные.</span><div id="t-ai-out" role="status"></div></div>
    <div id="t-roles" class="tm-forms">${roleForm()+roleForm({dir:'SMM'})}</div>
    <button type="button" class="btn sm ghost" id="t-add" data-act="team-add" style="justify-self:start">${ic('plus','s16')}Добавить роль</button>
    <fieldset class="mats"><legend>Материалы для команды</legend><div id="t-mats" class="mats"><div id="t-mrows" class="mats">${matRow()}</div><button type="button" class="btn sm ghost" data-madd="t-mrows" style="justify-self:start">Добавить ссылку</button></div>
      <div class="checks"><label><input type="checkbox" id="t-nomat">Материалов нет</label></div><span class="mut" style="font-size:15px">Ссылки на https:// видят все посетители сайта, не выкладывайте секретные документы.</span></fieldset>
    <p id="t-late" class="note tone-biz" role="status" hidden>${ERR.overdue}. <a href="#cabinet">Мои задания</a></p>
    <p class="mut" style="font-size:15px;margin:0">Публикуя проект, вы соглашаетесь: каждую сданную часть вы оцените в течение 7 дней после срока, а права на неё получите после выдачи награды. Когда команда соберётся, участники увидят ваш контакт. Условия после публикации менять нельзя.</p>
    <button class="btn" id="t-go" type="submit">Опубликовать проект</button></form>`;
}
function create(){
  const on=!!T()&&me()?.role==='company'&&!st().form.id&&!st().form.rep,team=on&&mode;
  $('c-mode').hidden=!on;$('t-new').hidden=!team;$('c-solo').hidden=team;
  $('c-mode').querySelectorAll('[data-act]').forEach(b=>{const x=(b.dataset.act==='team-mode')===team;b.classList.toggle('on',x);b.setAttribute('aria-pressed',x)});
  if(!team)return;
  if(!$('t-form')){
    $('t-new').innerHTML=form();if(!$('t-form'))return;number();
    $('t-rw').addEventListener('change',pay);
    $('t-nomat').addEventListener('change',()=>{$('t-mats').hidden=$('t-nomat').checked});
  }
  const od=st().S.tasks.some(t=>t.coId===me().id&&late(t));$('t-late').hidden=!od;if(!$('t-go').dataset.busy)$('t-go').disabled=od;
  if(aiOn===undefined){aiOn=false;aiPing().then(r=>{aiOn=r.team===true;if($('t-ai'))$('t-ai').hidden=!aiOn})}
  $('t-ai').hidden=!aiOn;
}
const val=(f,n)=>f.querySelector(`[name=${n}]`).value.trim();
const readRoles=()=>[...$('t-roles').children].map(f=>({title:val(f,'title'),dir:val(f,'dir'),res:val(f,'res'),criteria:val(f,'crit').split('\n').map(x=>x.trim()).filter(Boolean),amt:Math.max(0,Math.round(Number(val(f,'amt'))||0))}));
async function publish(){
  const go=$('t-go'),roles=readRoles(),title=$('t-title').value.trim(),about=$('t-about').value.trim(),co=$('t-co').value.trim();
  const say=(i,m,n)=>{$('t-roles').children[i].querySelector(`[name=${n}]`).focus();toast(m)};
  if(!title||!about||!co)return toast(ERR['bad data']);
  for(const [i,r] of roles.entries()){
    if(!r.title||!r.res)return say(i,ERR['bad data'],r.title?'res':'title');
    if(r.criteria.length<2||r.criteria.length>8)return say(i,`Роль ${i+1}: в чек-листе должно быть от 2 до 8 пунктов, каждый с новой строки`,'crit');
    if(r.criteria.some(c=>c.length>200))return say(i,`Роль ${i+1}: пункт чек-листа длиннее 200 символов`,'crit');
  }
  // Замечание не запрещает публикацию: второе нажатие проходит.
  const odd=[title,about,...roles.flatMap(r=>[r.title,r.res])].find(junk);
  if(odd&&odd!==warned){warned=odd;return toast(`«${esc(odd.slice(0,60))}» похоже на случайный набор букв. Если всё верно, нажмите кнопку ещё раз`)}
  busy(go,true,'Публикуем…');
  try{
    const none=$('t-nomat').checked,materials=none?[]:readMats($('t-mrows'));
    if(!none&&!materials.length)throw new Error('no materials');
    await q(sb.rpc('create_project',{p:{co,title,about,days:+$('t-days').value,rw:$('t-rw').value,materials,roles}}),'task');
    busy(go,false);reset();await sync(true);location.hash='cabinet';toast('Проект «'+esc(title)+'» опубликован. Студенты уже могут занимать роли');
  }catch(e){toast(errText(e));busy(go,false)}
}
document.addEventListener('submit',e=>{if(e.target.id==='t-form')publish()});
async function ai(){
  const go=$('t-ai-go'),out=$('t-ai-out'),u=me().id,about=$('t-about').value.trim();
  if(about.length<20){out.innerHTML='<p>Сначала расскажите о проекте хотя бы в двух предложениях.</p>';return $('t-about').focus()}
  busy(go,true,'Делим на роли…');out.innerHTML='';draft=null;
  try{
    const {data:{session}}=await sb.auth.getSession();
    const r=await(await fetch(MAIL_URL,{method:'POST',body:JSON.stringify({action:'ai_team',jwt:session?.access_token,project:{title:$('t-title').value.trim(),about,days:+$('t-days').value,dirs:[...st().dbDirs,'Другое']}})})).json();
    if(me()?.id!==u||!$('t-ai-out'))return;
    if(!r.ok)throw new Error(r.error);
    draft=r.ai.roles.slice(0,MAX);
    $('t-ai-out').innerHTML=`<p>${esc(r.ai.summary)}</p><div class="ai-new"><b>Вариант ИИ: ${ppl(draft.length)}</b><ul>${draft.map(x=>`<li>${ic(DIR[x.dir]?.i||'check','s16')}<span><b>${esc(x.title)}</b><br>${esc(x.res)}</span></li>`).join('')}</ul><button type="button" class="btn sm" data-act="team-use">Подставить в форму</button></div><p class="mut">Заменит роли, которые вы уже заполнили. ИИ может ошибаться, решаете вы.</p>`;
  }catch(e){if($('t-ai-out'))$('t-ai-out').innerHTML=`<p class="err">${{'ai limit':'На сегодня запросы к ИИ закончились. Роли можно заполнить самим.','not allowed':'Войдите как организация и попробуйте ещё раз.'}[e.message]||'ИИ сейчас не отвечает. Роли можно заполнить самим.'}</p>`}
  finally{if($('t-ai-go')){busy($('t-ai-go'),false);$('t-ai-go').innerHTML=ic('sparkles','s16')+'Разделить на роли с ИИ'}}
}
function use(){
  if(!draft)return;const {dbDirs}=st(),amts=readRoles().map(r=>r.amt);
  $('t-roles').innerHTML=draft.map((r,i)=>roleForm({...r,amt:amts[i],dir:dbDirs.includes(r.dir)?r.dir:'Другое',criteria:r.criteria.slice(0,8).map(c=>c.slice(0,200))})).join('');
  draft=null;$('t-ai-out').innerHTML='<p>Подставили. Проверьте роли и награду.</p>';number();$('t-roles').querySelector('[name=title]').focus();
}
function reset(){mode=false;draft=null;warned='';joining='';$('t-new').innerHTML=''}

// ---------- действия ----------
const rpc=(f,x)=>q(sb.rpc(f,x));
function act(a,id,b){
  if(!T())return toast(ERR['not ready']);
  if(a==='solo'||a==='mode'){mode=a==='mode';return create()}
  if(a==='open')return open(id);
  if(a==='join')return join(id);
  if(a==='contact'){const t=joining;return askContact(()=>join(t))}
  if(a==='ai')return ai();
  if(a==='use')return use();
  if(a==='add'){$('t-roles').insertAdjacentHTML('beforeend',roleForm({dir:'Сайт'}));number();return $('t-roles').lastElementChild.querySelector('select').focus()}
  if(a==='del'){const f=b.closest('fieldset'),to=f.previousElementSibling||f.nextElementSibling;f.remove();number();return to.querySelector('select').focus()}
  if(a==='ex'){
    const f=b.closest('fieldset'),e=OWN[val(f,'dir')];if(!e)return toast('Для этого направления примера нет');let n=0;
    [['title',e.n],['res',e.r],['crit',e.c.join('\n')]].forEach(([k,v])=>{const x=f.querySelector(`[name=${k}]`);if(!x.value.trim()){x.value=v;n++}});
    return toast(n?'Подставили пример. Измените его под свой проект':'Поля уже заполнены, пример их не меняет');
  }
  const t=task(id),p=byId(id)||t&&byId(t.proj);if(!p)return;
  if(a==='leave')return p.closed_at?rpc('leave_role',{p_task:id}).then(()=>sync(true)).catch(e=>toast(errText(e)))
    :ask({title:'Выйти из команды?',ok:'Выйти',done:'Вы вышли из команды',body:`<p>Роль «${tplOf(t).title}» снова станет свободной. Вернуться можно, пока её никто не занял.</p>`,run:()=>rpc('leave_role',{p_task:id})});
  if(a==='share'){
    const m=who(t),c=st().contact;
    if(!m.share&&!c)return askContact(()=>act('share',id));
    return ask({title:m.share?'Скрыть контакт?':'Открыть контакт команде?',ok:m.share?'Скрыть':'Открыть',done:m.share?'Контакт скрыт':'Контакт открыт',
      body:m.share?'<p>Команда и компания больше не увидят ваш контакт в этом проекте.</p>':`<p>Участники проекта «${esc(p.title)}» и компания увидят ${esc(c.contact)}, пока команда работает. Согласие можно отозвать здесь же.</p><p class="mut">Если вам нет 18, открывайте контакт только с согласия родителей или законного представителя.</p>`,
      run:()=>rpc('team_share',{p_task:id,p_share:!m.share})});
  }
  if(a==='free')return ask({title:'Освободить роль?',ok:'Освободить',danger:true,done:'Роль свободна, ищем замену',
    body:`<p>${esc(who(t)?.name||'Участник')} больше не сможет сдать работу и вернуться в этот проект. Роль «${tplOf(t).title}» снова появится в ленте на 7 дней.</p><label>Почему<textarea id="tm-why" required minlength="10" maxlength="300" placeholder="Например, не отвечает на сообщения четыре дня"></textarea><span class="mut" style="font-weight:400">Причину увидит студент. Сначала попробуйте с ним связаться.</span></label>`,
    run:async()=>{await rpc('free_role',{p_task:id,p_reason:$('tm-why').value});notify('team_off',id)}});
  if(a==='extend'){b.disabled=true;return rpc('extend_project',{p_project:id}).then(async()=>{await sync(true);toast('Ищем людей ещё 7 дней')}).catch(e=>{b.disabled=false;toast(errText(e))})}
  if(a==='close')return ask({title:p.ready_at?'Больше не искать?':'Закрыть проект?',ok:p.ready_at?'Не искать':'Закрыть проект',danger:true,done:p.ready_at?'Набор закрыт':'Проект закрыт',
    body:p.ready_at?'<p>Свободные роли закроются, остальная команда продолжит работу. Открыть их снова нельзя.</p>':'<p>Проект исчезнет из ленты, а студенты, которые уже заняли роли, увидят, что команда не собралась. Открыть проект снова нельзя.</p>',
    run:()=>rpc('close_project',{p_project:id})});
}
return {feed,open,can,mine,cabinet,create,act,reset};
};
