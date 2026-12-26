// Карточка студента и его оценённые работы. works: [{s, t}] где t = {tpl, co}.
function pfHtml(p,works,i,extra){
  const n=works.length;
  return L`<div class="panel pcard">
      <div class="ava${i%2?' alt':''}">${esc(p.name.split(' ').map(w=>w[0]).join('').slice(0,2))}</div>
      <div><h3 style="font-size:26px">${esc(p.name)}</h3><p class="mut">${esc(p.study)}</p>
      <p class="mut" style="margin-top:8px;font-size:15px">${n} ${plural(n,L('работа'),L('работы'),L('работ'))} в портфолио${extra.pend?L` · ${extra.pend} на проверке`:''}</p></div>
    </div>${extra.share||''}
    <div class="works">${n?works.map(({s,t})=>{const T=tplOf(t);return `<article class="work">
      <div class="row" style="justify-content:space-between"><span class="row" style="gap:10px"><span class="ico tone-${DIR[T.dir].c}">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}${t.team||t.proj?L`<span class="pill">${ic('users','s16')}Команда</span>`:''}</span>${s.ev.win?(t.team||t.proj?L`<span class="pill solid tone-stu">${ic('check','s16')}Принято</span>`:winPill(s.id)):''}</div>
      <h3>${T.title}</h3><span class="mut">${esc(t.co)} · ${fdate(s.at)}</span>
      ${subContent(s)}
      <div class="row" style="justify-content:space-between">${scoreHtml(score(s.ev))}${stars(score(s.ev))}</div>
      <p class="quote">«${esc(s.ev.txt)}»</p><span class="mut" style="font-size:15px">— ${esc(t.co)}</span>${extra.me&&s.ev.win?awardBox(s,t):''}</article>`}).join(''):extra.none}</div>`;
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
function mySubs(){
  const a=S.subs.filter(s=>s.stId===S.user.id&&!s.ev?.win).slice().reverse().map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(x=>x.t);
  if(!loaded||!a.length)return '';
  return L`<div class="panel mysubs"><h3>Мои решения</h3><p class="mut" style="font-size:15px">Работы принадлежат вам. Компания может использовать только решение победителя и только после награды.</p><ul>${a.map(({s,t})=>{
    const c=claims[s.id],open=c&&!c.resolved_at;
    return L`<li><div><b>${tplOf(t).title}</b><span class="mut">${esc(t.co)} · сдано ${fdate(s.at)}</span><p${late(t)?' class="warn"':''}>${subState(s,t)}</p>${open?L('<p class="mut" style="font-size:15px">Обращение отправлено. Мы разберёмся и напишем вам на почту.</p>'):c?L('<p class="mut" style="font-size:15px">Обращение рассмотрено.</p>'):''}</div>${open||t.by===null?'':actBtn('used',s.id,L('Мою работу используют'),'flag')}</li>`}).join('')}</ul></div>`;
}
const pubUrl=id=>location.origin+location.pathname+'#p/'+id;
function renderPortfolio(){
  const me=S.user.role==='student';
  const ids=Object.keys(S.students).sort((a,b)=>S.students[a].name.localeCompare(S.students[b].name,'ru'));
  if(me)pfId=S.user.id;
  else if(!pfId||!S.students[pfId])pfId=ids[0];
  $('pf-h').textContent=me?L('Моё портфолио'):L('Студенты');
  $('pf-sub').textContent=me?L('Ваши выполненные задания, оценки и отзывы организаций.'):L('Студенты, которые прислали решения на ваши задания: их работы и отзывы.');
  $('pf-list').hidden=me;$('pf-grid').classList.toggle('solo',me);
  $('rank').innerHTML=me?'':ids.map(id=>`<li><button type="button" class="${id===pfId?'on':''}" data-pf="${esc(id)}"><span>${esc(S.students[id].name)}</span></button></li>`).join('');
  const p=S.students[pfId]||(me?{name:S.user.name,study:S.user.study}:null);
  if(!p){$('pf').innerHTML=loaded?empty('users',L('Студентов пока нет'),L('Здесь появятся студенты, которые пришлют решения на ваши задания.'),'<a class="btn biz" href="#create">'+ic('layout-template')+L('Создать задание</a>')):L('<div class="empty">Загружаем…</div>');return}
  const i=Math.max(0,ids.indexOf(pfId));
  // Организация видит все оценённые работы студента, как в его публичном портфолио.
  if(!me){const id=pfId;return loadPf(id,d=>{if(pfId!==id||location.hash!=='#portfolio')return;$('pf').innerHTML=d==='missing'?L('<div class="empty">Портфолио не найдено</div>'):pfHtml(d.student,d.works.map(w=>({s:w,t:w.task})),i,{none:empty('clock',L('Работ пока нет'),L('Работы этого студента ещё не оценены.'))})})}
  const works=S.subs.filter(s=>s.stId===pfId&&s.ev).slice().reverse().map(s=>({s,t:S.tasks.find(x=>x.id===s.task)})).filter(w=>w.t);
  const pend=me?S.subs.filter(s=>s.stId===pfId&&!s.ev).length:0;
  const share=L`<div class="panel share"><div><b>Публичная ссылка на портфолио</b><p class="mut" style="font-size:15px">Её можно открыть без входа. Приложите её к резюме на hh.kz или отправьте работодателю.</p><code>${esc(pubUrl(pfId))}</code></div><div class="row"><button type="button" class="btn sm" data-copy="${esc(pubUrl(pfId))}">${ic('copy','s16')}Скопировать</button><a class="btn sm ghost" href="#p/${esc(pfId)}">${ic('external-link','s16')}Открыть</a></div></div>`;
  $('pf').innerHTML=pfHtml(p,works,i,{me,pend,share:me?(team?.mine()||'')+(career?.html()||'')+contactPanel()+share+mySubs():'',none:me?empty('folder-open',L('Портфолио пока пустое'),L('Сдайте решение по заданию. Когда компания его оценит, работа появится здесь.'),'<a class="btn" href="#tasks">'+ic('search')+L('Найти задание</a>')):empty('clock',L('Работ пока нет'),L('Работы этого студента ещё не оценены.'))});
  fillContacts();
}
// Публичное портфолио по ссылке #p/<id>: доступно всем, без входа.
const pubCache={};
async function loadPf(id,draw){
  if(pubCache[id])return draw(pubCache[id]);
  $('pf').innerHTML=L('<div class="empty">Загружаем портфолио…</div>');
  try{const d=isId(id)?await q(sb.rpc('public_portfolio',{p_id:id})):null;pubCache[id]=d||'missing'}
  catch(e){$('pf').innerHTML=`<div class="empty">${esc(errText(e))}</div>`;return}
  draw(pubCache[id]);
}
async function renderPublic(id){
  $('pf-h').textContent=L('Портфолио');
  $('pf-sub').textContent=L('Работы, выполненные для организаций на Mansap, с их оценками и отзывами.');
  $('pf-list').hidden=true;$('pf-grid').classList.add('solo');
  const draw=d=>{
    if(d==='missing'){$('pf').innerHTML=L('<div class="empty">Портфолио не найдено. Проверьте ссылку.</div>');return}
    const works=d.works.map(w=>({s:w,t:w.task}));
    $('pf').innerHTML=pfHtml(d.student,works,0,{none:empty('folder-open',L('Оценённых работ пока нет'),L('Они появятся после первой оценки компании.'))})+(S.user?'':L('<div class="panel share"><div><b>Тоже хотите портфолио из реальных задач?</b><p class="mut" style="font-size:15px">Регистрация бесплатная для школьников и студентов.</p></div><button class="btn sm" data-login="student">Зарегистрироваться</button></div>'));
  };
  loadPf(id,d=>{if(location.hash==='#p/'+id)draw(d)});
}
