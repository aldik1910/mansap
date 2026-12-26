// Состояние: пользователь и последняя копия данных с сервера (для быстрого показа).
const blank=()=>({user:null,tasks:[],subs:[],students:{}});
let S;
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}
if(!S||!Array.isArray(S.tasks))S=blank();
try{localStorage.removeItem('mansap-v1');localStorage.removeItem('mansap-v2')}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
let loaded=false;

const $=id=>document.getElementById(id);
let filter=null,surveyed=false,selTpl='smm',pfId=null,toastT;

function toast(html){const t=$('toast');t.innerHTML=html;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(toastOff,5000)}
function toastOff(){clearTimeout(toastT);$('toast').classList.remove('on')}

// ---------- связь с сервером ----------
// Человек пришёл по ссылке из письма: запоминаем до createClient, он сам уберёт ключи из адреса.
const HASH0=location.hash,fromMail=/access_token=/.test(HASH0)&&/type=signup/.test(HASH0),badLink=/error_code=|error=access_denied/.test(HASH0);
const sb=window.supabase.createClient(SB_URL,SB_KEY);
// Ошибку Supabase превращаем в ключ из ERR. ctx: что делали (submit, task, eval).
function fail(e,ctx){
  const m=String(e?.message||e||''),c=String(e?.code||'');
  let k='error';
  if(Object.hasOwn(ERR,m))k=m; // база сама назвала причину
  else if(c==='user_already_exists'||/already (been )?registered/i.test(m))k='exists';
  else if(c==='invalid_credentials'||/invalid login/i.test(m))k='invalid login';
  else if(c==='weak_password'||/password/i.test(m))k='password';
  else if(c==='email_not_confirmed')k='not confirmed';
  else if(c==='email_address_invalid'||/email.*invalid|invalid.*email/i.test(m))k='email';
  else if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||/rate limit/i.test(m))k='rate';
  else if(c==='PGRST204'||c==='PGRST202'||c==='42703')k='not ready';
  else if(c==='23505')k='already sent';
  else if(c==='23514')k=ctx==='submit'?'bad link':'bad data';
  else if(c==='42501'||/row-level security/i.test(m))k=ctx==='submit'?'task closed':ctx==='task'?'not approved':'not allowed';
  else if(/bad data/.test(m))k='bad data';
  else if(/jwt|not authenticated/i.test(m))k='auth';
  else if(/fetch|network|load failed/i.test(m))k='network';
  const err=new Error(k);err.raw=m;return err;
}
async function q(req,ctx){const {data,error}=await req;if(error)throw fail(error,ctx);return data}
// Сервер отдаёт не больше 1000 строк. Берём самые новые, а порядок оставляем прежним: от старых к новым.
const last=req=>q(req.order('created_at',{ascending:false})).then(a=>(a||[]).reverse());
const ERR={
  exists:L('Эта почта уже зарегистрирована. Нажмите «Войти» ниже.'),
  'invalid login':L('Неверная почта или пароль'),
  password:L('Пароль слишком простой или короткий: нужно не меньше 8 символов'),
  email:L('Проверьте адрес почты'),
  'not confirmed':L('Подтвердите почту по ссылке из письма, затем войдите'),
  rate:L('Слишком много попыток. Подождите минуту и попробуйте снова'),
  consent:L('Нужно согласие на обработку персональных данных'),
  auth:L('Сессия устарела. Войдите снова'),
  'not allowed':L('Это действие недоступно для вашего аккаунта'),
  'task closed':L('Задание уже завершено'),
  'already sent':L('Вы уже отправили решение по этому заданию'),
  'bad link':L('Ссылка должна начинаться с https://'),
  'bad data':L('Заполните все поля'),
  'bad amount':L('Награда деньгами не может быть меньше 1 000 ₸'),
  'bad deadline':L('Срок не может быть в прошлом'),
  'not approved':L('Размещение заданий для вашей организации приостановлено. Напишите нам в Telegram @magnus1910'),
  'not ready':L('Эта функция ещё подключается. Попробуйте позже'),
  'has submissions':L('По заданию уже есть решения: условия менять нельзя, удалить его тоже нельзя'),
  'only extend':L('Когда есть решения, срок можно только продлить'),
  'only add materials':L('Когда есть решения, материалы можно только добавлять'),
  'no materials':L('Добавьте ссылку на материалы или отметьте «Материалов нет»'),
  'bad material':L('Ссылка на материал должна быть полной и начинаться с https://'),
  'not evaluated':L('Сначала оцените решение, затем выбирайте победителя'),
  'reward given':L('Награда уже отмечена выданной, сменить победителя нельзя'),
  overdue:L('Сначала подведите итог по прошлому заданию: выберите победителя или отметьте «Никто не подошёл»'),
  'evaluate all':L('Сначала оцените все решения: каждый участник должен получить отзыв'),
  'short reason':L('Напишите подробнее: от 10 символов'),
  'team task':L('Условия командного проекта менять нельзя: их уже видят студенты. После сборки можно только продлить срок'),
  'verify first':L('Сначала разместите обычное задание. Мы проверим его, и после этого откроются командные проекты'),
  'bad roles':L('В команде должно быть от 2 до 4 ролей'),
  'not in team':L('Эту часть сдаёт только участник команды, и только когда команда собрана'),
  'team closed':L('Набор в эту команду закрыт'),
  'left team':L('Компания освободила вашу роль в этом проекте, вернуться в него нельзя'),
  'in team':L('Вы уже в этой команде: один человек занимает одну роль'),
  'role taken':L('Эту роль только что заняли. Посмотрите другие'),
  'gather over':L('Срок набора закончился. Компания может его продлить, загляните позже'),
  'two teams':L('Вы уже в двух командах. Сдайте свою часть в одной из них, и можно будет вступить в новую'),
  'team ready':L('Команда уже собрана, выйти нельзя. Если не успеваете, напишите компании'),
  'work sent':L('Участник уже сдал работу. Оцените её вместо того, чтобы освобождать роль'),
  'pick one':L('Выберите хотя бы одно направление или нажмите «Пропустить»'),
  'bad status':L('Статус уже изменился. Обновите страницу'),
  'bad file':L('Подойдут PDF, Word, Excel, PowerPoint, PNG, JPG и WebP до 10 МБ'),
  'no file':L('Файл не загрузился. Попробуйте ещё раз'),
  'bad contact':L('Укажите Telegram, например @aruzhan, или телефон, например +7 701 123 45 67'),
  'not found':L('Не найдено'),
  network:L('Нет связи с сервером. Проверьте интернет и попробуйте снова'),
  error:L('Не получилось. Попробуйте ещё раз')
};
const errText=e=>{const m=e?.message||String(e);return ERR[m]||(/fetch|network|load/i.test(m)?ERR.network:ERR.error)};
// Сменился аккаунт: в форме и скрытых разделах не должно остаться данных прошлого человека.
function wipe(){if(S.user)draft.foreign(S.user.id);teams=null;team?.reset();filter=null;prefs=null;aiRes=null;surveyed=false;contact=null;claims={};stContacts={};for(const k in wcCache)delete wcCache[k];reeval=null;pfId=null;cabF='all';resetForm();
  // начатые формы прошлого человека не переносим на страницы нового
  document.querySelectorAll('form[data-dirty]').forEach(f=>f.removeAttribute('data-dirty'));$('task-page').dataset.id='';$('t-abar')?.remove();
  $('cab').innerHTML=$('pf').innerHTML=$('rank').innerHTML=$('win-note').innerHTML=$('t-body').innerHTML=$('t-note').innerHTML=$('t-act').innerHTML=$('t-side').innerHTML=$('t-rules').innerHTML=$('t-more').innerHTML=$('rv-head').innerHTML=$('rv-list').innerHTML=$('rv-main').innerHTML=$('rv-act').innerHTML='';rvTask=rvIn='';$('rv-abar')?.remove()}
// Сессия кончилась: с личных экранов уходим на главную, на публичных остаёмся.
function dropSession(){if(!S.user)return;S=blank();wipe();save();if(PRIVATE.includes(route().view))location.hash='home';render();toast(ERR.auth)}
const typing=()=>{const a=document.activeElement;return !!(a&&a.closest&&a.closest('form'))};
// Правило form[data-dirty]: экран не трогает блок, где человек уже начал заполнять форму (оценка, решение с файлом).
// Метку ставит boot.js при первом вводе, снимает успешная отправка. put: один блок, patch: список блоков по ключу.
const dirtyIn=el=>!!el.querySelector('form[data-dirty]');
const lastHtml=new WeakMap();
function put(el,html){
  if(dirtyIn(el))return false;
  if(el.firstChild&&lastHtml.get(el)===html)return true;
  el.innerHTML=html;lastHtml.set(el,html);return true;
}
// items: [[ключ, html], …]. Блок с начатой формой остаётся как есть, новые добавляются, пропавшие убираются.
function patch(box,items){
  const keys=new Set(items.map(x=>x[0]));
  [...box.children].forEach(c=>{if(!keys.has(c.dataset.pk)&&!dirtyIn(c)){lastHtml.delete(c);c.remove()}});
  let prev=null;
  items.forEach(([k,h])=>{
    let c=[...box.children].find(x=>x.dataset.pk===k);
    if(!c){c=document.createElement('div');c.dataset.pk=k;box.insertBefore(c,prev?prev.nextSibling:box.firstChild)}
    put(c,h);prev=c;
  });
}
// ---------- уход с начатой формы (UX_FLOW §8) ----------
// Общая защита для всех экранов с формой, которую метит boot.js (form[data-dirty]): решение, оценка, роль команды.
// leaveGuard(go): формы нет, идём сразу; форма начата, спрашиваем «Не сохранено. Уйти или остаться?» и идём, только если человек ушёл.
// Адреса (hashchange), закрытие вкладки (beforeunload) и ссылки проходят здесь же. Следующие экраны вызывают то же самое.
const dirtyForm=()=>document.querySelector('.view.on form[data-dirty]')||document.querySelector('#dlg[open] form[data-dirty]');
function leaveGuard(go){
  if(!dirtyForm())return go();
  // Начатая форма может сидеть в самом окне (роль команды): её узлы откладываем целиком, чтобы «Остаться» вернул их с введённым.
  const box=$('dlg-body'),kept=$('dlg').open&&box.querySelector('form[data-dirty]')?[...box.childNodes]:null;
  box.replaceChildren();box.insertAdjacentHTML('beforeend',L`<h2 style="font-size:28px;padding-right:40px">Не сохранено</h2><p>Вы начали заполнять форму. Если уйти, написанное и выбранный файл пропадут.</p><p><b>Уйти или остаться?</b></p>
    <div class="row"><button type="button" class="btn" data-leave="stay">Остаться</button><button type="button" class="btn ghost" data-leave="go">Уйти без сохранения</button></div>`);
  leaveGo=go;leaveKept=kept;$('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();
  box.querySelector('[data-leave=stay]').focus();
}
let leaveGo=null,leaveKept=null;
// Вернуть отложенное окно: «Остаться», Esc, крестик и клик по подложке дают то же самое.
function leaveBack(){
  const k=leaveKept;leaveGo=leaveKept=null;
  if(k&&$('dlg').open&&$('dlg-body').querySelector('[data-leave]')){$('dlg-body').replaceChildren(...k)}
  else if(!k&&$('dlg-body').querySelector('[data-leave]')){$('dlg').close()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-leave]');if(!b)return;
  if(b.dataset.leave==='stay')return leaveBack();
  const go=leaveGo;leaveGo=leaveKept=null;$('dlg').close();
  if(go){document.querySelectorAll('form[data-dirty]').forEach(f=>{f.removeAttribute('data-dirty');f.reset()});$('task-page').dataset.id='';go()}
});
// Esc и крестик закрывают окно: это «Остаться». Если окно с формой уже закрыто, возвращать нечего.
$('dlg').addEventListener('cancel',e=>{if($('dlg-body').querySelector('[data-leave]')&&leaveKept){e.preventDefault();leaveBack()}});
// Крестик и подложка при отложенной форме тоже означают «Остаться» (слушаем раньше boot.js, в фазе перехвата).
$('dlg').addEventListener('click',e=>{if(leaveKept&&(e.target===$('dlg')||e.target.closest('#dlg-x'))){e.stopImmediatePropagation();leaveBack()}},true);
$('dlg').addEventListener('close',()=>{leaveGo=leaveKept=null});
// Закрытие вкладки (beforeunload) слушаем, только пока форма начата: постоянный обработчик отключает быстрый возврат страницы и тормозит переходы в автотестах.
const buStop=e=>{if(dirtyForm()){e.preventDefault();e.returnValue=''}};let buOn=false;
const buSync=()=>{const d=!!dirtyForm();if(d&&!buOn)addEventListener('beforeunload',buStop);else if(!d&&buOn)removeEventListener('beforeunload',buStop);buOn=d};
for(const t of ['input','change','submit','hashchange','close'])addEventListener(t,()=>setTimeout(buSync,0),true);
// Сегодня по времени Казахстана (UTC+5): после срока задание закрыто.
const todayKZ=()=>new Date(Date.now()+5*36e5).toISOString().slice(0,10);
const isId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id));
// До какого дня компания подводит итог: 7 дней после срока или досрочного закрытия (то же считает decide_by в базе).
const kz=d=>new Date(+new Date(d)+5*36e5).toISOString().slice(0,10);
const decideBy=t=>{let d=t.closed?[t.dl,kz(t.updated_at)].sort()[0]:t.dl;if(d<'2026-12-25')d='2026-12-25';return new Date(+new Date(d+'T00:00:00Z')+7*864e5).toISOString().slice(0,10)};
// Итог не подведён вовремя: решения есть, победителя и ответа нет.
const late=t=>!!t.by&&!t.out&&t.rev==='approved'&&t.n>0&&t.by<todayKZ();
const mapTask=(t,n)=>({id:t.id,at:t.created_at.slice(0,10),co:t.co,coId:t.org_id,title:t.title,tpl:t.tpl,dir:t.dir,res:t.res,criteria:t.criteria,about:t.about,dl:t.dl,rw:t.rw,amt:t.amt,mat:t.materials,rev:t.review||'approved',note:t.review_note,shut:t.closed,out:t.outcome,outNote:t.outcome_note,by:t.outcome===undefined?null:decideBy(t),closed:t.closed||t.dl<todayKZ(),n:n[t.id]||0,proj:t.project_id||null,n0:t.created_at});
const mapSub=s=>({id:s.id,at:s.created_at.slice(0,10),task:s.task_id,st:s.profiles?.name||'',stId:s.student_id,kind:s.kind,content:s.content,file:s.file,ev:s.evaluated_at?{c:s.checks||[],txt:s.feedback||'',win:!!s.winner,rwd:s.reward}:null});
// Студенты видят только одобренные задания с открытым приёмом.
// Роли командных проектов показывает team.js, в общей ленте их нет.
const live=t=>!t.closed&&!t.proj&&(t.rev||'approved')==='approved';
// Свой контакт и обращения не сохраняем в браузере: только на время открытой страницы.
let contact=null,claims={},stContacts={},teams=null;
async function loadUser(session){
  if(!session)return null;
  const p=await q(sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle());
  return p?{id:p.id,role:p.role,name:p.name,study:p.study||'',approved:p.approved,verified:p.verified!==false,interests:p.interests,email:session.user.email}:null;
}
const sid=async()=>(await sb.auth.getSession()).data.session?.user.id||'';
// again: повтор уже как гость после сброса сессии, не больше одного раза.
async function sync(force,again){
  try{
    const {data:{session}}=await sb.auth.getSession();
    const uid=session?.user.id||'';
    // Письма о решениях и командах база пишет на этом языке.
    if(uid&&session.user.user_metadata?.lang!==L.lang)sb.auth.updateUser({data:{lang:L.lang}}).catch(()=>{});
    // Сессия закончилась: выходим из аккаунта, но задания всё равно загружаем как гость.
    if(S.user&&!uid)dropSession();
    const [user,tasks,counts,subs,mine,cl,sc,pr,,pj,tk,mt]=await Promise.all([
      loadUser(session),
      last(sb.from('tasks').select('*')),
      q(sb.rpc('task_counts')),
      uid?last(sb.from('submissions').select('*, profiles(name, study)')):Promise.resolve([]),
      uid?q(sb.rpc('my_contact')).catch(()=>null):null,
      uid?q(sb.from('reward_claims').select('submission_id,resolved_at')).catch(()=>[]):[],
      uid&&S.user?.role!=='student'?q(sb.rpc('student_contacts')).catch(()=>({})):{},
      uid?q(sb.rpc('my_prefs')).then(p=>p||{}).catch(()=>null):null,
      uid&&!dirsOk?q(sb.rpc('dirs')).then(a=>{dbDirs=a;dirsOk=true}).catch(()=>{}):null,
      q(sb.from('projects').select('*').order('created_at')).catch(()=>null),
      q(sb.rpc('team_taken')).catch(()=>null),
      uid?q(sb.rpc('my_teams')).catch(()=>null):null
    ]);
    // Пока шёл запрос, человек мог войти или выйти: старый ответ не трогаем.
    if(await sid()!==uid)return;
    if(uid&&!user){await sb.auth.signOut();dropSession();return again?undefined:sync(true,true)}
    // Интересы лежат в закрытой таблице. В старой базе они ещё в профиле.
    if(user?.role==='student'&&pr?.interests)user.interests=pr.interests;
    const n={};(counts||[]).forEach(r=>{n[r.task_id]=Number(r.n)});
    S.user=user;S.tasks=tasks.map(t=>mapTask(t,n));S.subs=subs.map(mapSub);S.students={};
    if(user?.role==='company')subs.forEach(x=>{if(x.profiles)S.students[x.student_id]={name:x.profiles.name,study:x.profiles.study||''}});
    else if(user)S.students[user.id]={name:user.name,study:user.study};
    teams=pj&&tk?{list:pj,taken:new Set(tk),people:mt?.people||[],orgs:mt?.orgs||{},off:mt?.off||[]}:null;contact=mine;prefs=pr;stContacts=sc||{};claims={};(cl||[]).forEach(x=>{claims[x.submission_id]=x});
    loaded=true;loadErr=false;save();for(const k in pubCache)delete pubCache[k];for(const k in wcCache)delete wcCache[k];
    if(force||!typing())render();
  }catch(e){if(e.message==='auth'&&!again){await sb.auth.signOut();dropSession();return sync(true,true)}if(!loaded){loadErr=true;toast(errText(e));if(!typing())render()}}
}
// Письмо через скрипт Google: он сам спросит у базы, кому и что отправить.
async function notify(kind,id){
  try{
    const {data:{session}}=await sb.auth.getSession();if(!session)return;
    await fetch(MAIL_URL,{method:'POST',body:JSON.stringify({action:'notify',kind,id,jwt:session.access_token})});
  }catch(e){}
}
const busy=(btn,on,label)=>{if(!btn)return;if(on){btn.dataset.busy='1';btn.dataset.l=btn.textContent;btn.textContent=label||L('Отправляем…');btn.disabled=true}else{delete btn.dataset.busy;btn.textContent=btn.dataset.l||btn.textContent;btn.disabled=false}};
