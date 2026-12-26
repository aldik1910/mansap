// Работа в портфолио: направление, название, компания, дата, содержимое, оценка, отзыв, метки. Свою награду видит только владелец.
function pfWork(s,t,me){
  const T=tplOf(t),D=DIR[T.dir]||DIR['Другое'],team=t.team||t.proj,win=s.ev.win,v=score(s.ev),k=win&&me?Math.max(0,RWST.findIndex(x=>x[0]===s.ev.rwd)):0;
  const marks=(team?`<span class="pill tone-stu">${ic('users','s16')}${L('Команда')}</span>`:'')+(win?(team?`<span class="pill tone-stu">${ic('check','s16')}${L('Принято')}</span>`:`<span class="pill tone-biz">${ic('trophy','s16')}${L('Победитель')}</span>`):'');
  return `<article class="card pp-work tone-${D.c}">
    <div class="pp-top"><span class="pp-dir"><span class="tile">${ic(D.i)}</span>${L(T.dir)}</span>${marks?`<span class="pp-marks">${marks}</span>`:''}</div>
    <h3>${T.title}</h3>
    <p class="pp-meta mut"><span>${esc(t.co)}</span><span>${L`Сдано ${fdate(s.at)}`}</span></p>
    ${subContent(s)}
    <div class="pp-ev"><div class="pp-sc">${scoreHtml(v)}${stars(v)}</div><p class="quote">«${esc(s.ev.txt)}»</p><p class="pp-by mut">— ${esc(t.co)}</p></div>
    ${me&&win?`<p class="pp-rw">${ic('banknote','s16')}<span>${RWST[k][1]}</span>${k<2?`<a href="#cabinet/overview">${L('Награда и контакт')}</a>`:`<span data-wc="${esc(s.task)}"></span>`}</p>`:''}</article>`;
}
// Карточка студента и его оценённые работы. works: [{s, t}] где t = {tpl, co}. extra: me, pend, share (ссылка), act (кнопки в карточке), none (пусто).
function pfHtml(p,works,i,extra){
  const n=works.length;
  return `<section class="card pp-head"><span class="pp-ava" aria-hidden="true">${esc(ini(p.name))}</span>
    <div class="pp-who"><h2>${esc(p.name)}</h2>${p.study?`<p class="mut">${esc(p.study)}</p>`:''}
      <p class="pp-n">${L`${n} ${plural(n,L('работа'),L('работы'),L('работ'))} в портфолио${''}`}${extra.pend?`<span class="pill tone-biz">${ic('clock','s16')}${L`${extra.pend} на проверке`}</span>`:''}</p></div>${extra.act?`<div class="pp-act">${extra.act}</div>`:''}</section>${extra.share||''}
    <div class="pp-list">${n?works.map(({s,t})=>pfWork(s,t,extra.me)).join(''):extra.none}</div>`;
}
// Что происходит с решением, которое не победило.
function subState(s,t){
  if(t.proj&&!t.out)return late(t)?L('Компания не ответила вовремя. Пока она не ответит, новые задания ей недоступны'):s.ev?L('Оценено, компания решает, принять ли работу'):L('Ждёт оценки компании');
  if(t.out==='winner')return L('Компания выбрала другого победителя');
  if(t.out==='none')return L('Завершено без победителя. Ответ компании: «')+esc(t.outNote)+'»';
  if(!t.closed)return (s.ev?L('Оценено'):L('Ждёт оценки'))+L(', приём решений до ')+fdate(t.dl);
  if(late(t))return L('Компания не подвела итог вовремя. Пока она не ответит, новые задания ей недоступны');
  return t.by?L('Компания подводит итог до ')+fdate(t.by):s.ev?L('Оценено'):L('Ждёт оценки');
}
// Решения без победы одним списком (строки вкладки «Мои задания»).
function mySubs(){
  const a=S.subs.filter(s=>s.stId===S.user.id&&!s.ev?.win).slice().reverse().map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(x=>x.t);
  if(!loaded||!a.length)return '';
  return `<div class="table sc-table">${a.map(stRow).join('')}</div>`;
}
const pubUrl=id=>location.origin+location.pathname+'#p/'+id;
const pfSkel=()=>`<div class="load" aria-busy="true" role="status"><span class="sr">${L('Загружаем портфолио…')}</span><div class="card pp-head" aria-hidden="true"><span class="sk t"></span><span class="sk"></span></div><div class="card" aria-hidden="true"><span class="sk t"></span><span class="sk b"></span></div></div>`;
const pfMissing=()=>empty('search',L('Портфолио не найдено. Проверьте ссылку.'),'','<a class="btn sm ghost" href="#home">'+L('На главную')+'</a>');
function renderPortfolio(){
  const me=S.user.role==='student';
  if(me)$('pf').dataset.id='';
  const ids=Object.keys(S.students).sort((a,b)=>S.students[a].name.localeCompare(S.students[b].name,'ru'));
  if(me)pfId=S.user.id;
  else if(!pfId||!S.students[pfId])pfId=ids[0];
  $('pf-h').textContent=me?L('Моё портфолио'):L('Студенты');
  $('pf-sub').textContent=me?L('Ваши выполненные задания, оценки и отзывы организаций.'):L('Студенты, которые прислали решения на ваши задания: их работы и отзывы.');
  $('pf-list').hidden=me;$('pf-grid').classList.toggle('solo',me);
  $('rank').innerHTML=me?'':ids.map(id=>`<li><button type="button" class="${id===pfId?'on':''}" data-pf="${esc(id)}"><span>${esc(S.students[id].name)}</span></button></li>`).join('');
  if(me&&!loaded){put($('pf'),waiting());return}
  const p=S.students[pfId]||(me?{name:S.user.name,study:S.user.study}:null);
  if(!p){put($('pf'),loaded?empty('users',L('Студентов пока нет'),L('Здесь появятся студенты, которые пришлют решения на ваши задания.'),'<a class="btn sm biz" href="#create">'+ic('layout-template','s16')+L('Создать задание</a>')):pfSkel());return}
  const i=Math.max(0,ids.indexOf(pfId));
  // Организация видит все оценённые работы студента, как в его публичном портфолио.
  if(!me){const id=pfId;return loadPf(id,d=>{if(pfId!==id||route().view!=='cabinet'||route().tab!=='students')return;put($('pf'),d==='missing'?pfMissing():pfHtml(d.student,d.works.map(w=>({s:w,t:w.task})),i,{none:empty('clock',L('Работ пока нет'),L('Работы этого студента ещё не оценены.'))}))})}
  const works=S.subs.filter(s=>s.stId===pfId&&s.ev).slice().reverse().map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(w=>w.t);
  const pend=S.subs.filter(s=>s.stId===pfId&&!s.ev).length;
  const share=`<section class="card pp-share" aria-labelledby="pp-sh"><div><h2 id="pp-sh">${L('Публичная ссылка на портфолио')}</h2><p class="mut">${L('Её можно открыть без входа. Приложите её к резюме на hh.kz или отправьте работодателю.')}</p><code>${esc(pubUrl(pfId))}</code><p class="mut">${L('В ссылке видны имя, место учёбы и оценённые работы. Почты и контактов там нет.')}</p></div><div class="row"><button type="button" class="btn" data-copy="${esc(pubUrl(pfId))}">${ic('copy','s16')}${L('Скопировать')}</button><a class="btn ghost" href="#p/${esc(pfId)}">${ic('external-link','s16')}${L('Открыть')}</a></div></section>`;
  put($('pf'),pfHtml(p,works,i,{me,pend,share,none:empty('folder-open',L('Портфолио пока пустое'),L('Сдайте решение. Когда компания его оценит, работа появится здесь.'),stFind())}));
  fillContacts();
}
// Публичное портфолио по ссылке #p/<id>: доступно всем, без входа.
const pubCache={};
async function loadPf(id,draw){
  if(pubCache[id])return draw(pubCache[id]);
  if($('pf').dataset.id!==id||!$('pf').firstChild)put($('pf'),pfSkel()); // уже нарисованное портфолио при обновлении данных не мигает
  try{const d=isId(id)?await q(sb.rpc('public_portfolio',{p_id:id})):null;pubCache[id]=d||'missing'}
  catch(e){$('pf').dataset.id='';put($('pf'),empty('inbox',esc(errText(e)),'',L('<button type="button" class="btn sm ghost" data-act="reload">Повторить</button>')));return}
  $('pf').dataset.id=id;draw(pubCache[id]);
}
async function renderPublic(id){
  hostPf($('pf-pub'));
  $('pf-h').textContent=L('Портфолио');
  $('pf-sub').textContent=L('Работы, выполненные для организаций на Mansap, с их оценками и отзывами.');
  $('pf-list').hidden=true;$('pf-grid').classList.add('solo');
  const own=S.user?.id===id;
  const draw=d=>{
    if(d==='missing'){put($('pf'),pfMissing());return}
    const works=d.works.map(w=>({s:w,t:w.task}));
    put($('pf'),pfHtml(d.student,works,0,{act:own?`<button type="button" class="btn ghost" data-copy="${esc(pubUrl(id))}">${ic('copy','s16')}${L('Копировать ссылку')}</button>`:'',none:empty('folder-open',L('Оценённых работ пока нет'),L('Они появятся после первой оценки компании.'),own?stFind():'')})
      +(S.user?'':`<div class="notice stu pp-join"><div><b>${L('Тоже хотите портфолио из реальных задач?')}</b><p>${L('Регистрация бесплатная для школьников и студентов.')}</p></div><button type="button" class="btn sm" data-login="student">${L('Зарегистрироваться')}</button></div>`));
  };
  loadPf(id,d=>{if(route().view==='p'&&route().id===id)draw(d)});
}
