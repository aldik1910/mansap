function renderCreate(){
  team?.create();
  if(!CW.on)cwEnter();
  if(CW.fin)$('c-mode').hidden=true;$('c-lead').hidden=!!CW.fin;
  const u=S.user,rid=route().id;
  // адрес сильнее памяти: выбранный шаблон переживает регистрацию и смену аккаунта (E4)
  if(cwValid(rid)&&!cwEdit()){selTpl=rid;CW.picked=true}
  const own2=selTpl==='own',T2=tpl(selTpl);
  $('c-tpl').innerHTML=TPL.map(t=>tplCard(t,true)).join('')+ownCard();
  $('c-title').textContent=own2?L('Своё задание'):T2.title+' · '+L(T2.dir);
  $('c-chosen-i').innerHTML=ic(own2?'pencil-line':DIR[T2.dir].i);
  $('c-own').hidden=$('c-own').disabled=!own2;$('c-own2').hidden=$('c-own2').disabled=!own2;$('c-tplro').hidden=own2;$('c-tplres').textContent=own2?'':plainText(T2.res);
  $('c-checks').innerHTML=critHtml(own2?critList().map(c=>esc(c)):T2.checks);$('c-checks-w').hidden=own2&&!critList().length;
  fillDirs();ownHints();showLint();aiReady();
  if(u?.role==='company'&&!$('c-co').value)$('c-co').value=u.name;
  if(!$('c-dl').value&&!form.rep)$('c-dl').value=addDays(7);
  $('c-dl').min=ymd(new Date());
  $('c-amt-l').style.display=$('c-rw').value==='money'?'':'none';
  const n=u?.role==='company'?S.tasks.filter(t=>t.coId===u.id).length:0;
  const wait=u?.role==='company'&&u.approved===false,od=u?.role==='company'&&!form.id&&S.tasks.some(t=>t.coId===u.id&&late(t));
  $('c-wait').hidden=!wait;$('c-late').hidden=wait||!od;$('c-go').disabled=wait||od;
  $('c-cost').innerHTML=n?L('Сейчас размещение бесплатное'):L('Ваше первое задание — бесплатно');
  const ed=form.id&&S.tasks.find(t=>t.id===form.id),check=u?.role==='company'&&(ed?ed.rev!=='approved':!u.verified);
  $('c-head').innerHTML=CW.fin?(CW.fin.edit?L('Изменения сохранены'):CW.fin.pending?L('Задание отправлено на проверку'):L('Задание опубликовано')):ed?L('Изменить <em>задание</em>'):form.rep?L('Повторить <em>задание</em>'):L('Новое <em>задание</em>');
  $('c-cost').hidden=!!ed;$('c-rev').hidden=!check;$('c-cancel').hidden=!cwEdit();
  if(!$('c-go').dataset.busy)$('c-go').textContent=ed?(ed.rev==='rejected'?L('Исправить и отправить снова'):L('Сохранить изменения')):check?L('Отправить на проверку'):L('Опубликовать задание');
  cwPaint();
}
// Что сейчас в форме: новое задание, правка (id) или повтор (rep, срок пустой).
let form={};
const MATS=[L('Логотип'),L('Брендбук'),L('Фото'),L('Примеры'),L('Другое')];
const matRow=m=>L`<div class="mrow"><select aria-label="Что по ссылке">${[...new Set([m?.label||MATS[0],...MATS])].map(x=>`<option>${esc(x)}</option>`).join('')}</select><input type="url" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="next" maxlength="1000" aria-label="Ссылка на материал" placeholder="https://" value="${esc(m?.url||'')}"><button type="button" class="btn ghost" data-mdel aria-label="Убрать ссылку">${ic('x','s16')}</button></div>`;
// Ссылки из строк формы. Пустые пропускаем, неверные не пускаем.
function readMats(box){
  return [...box.querySelectorAll('.mrow')].map(w=>({label:w.querySelector('select').value,url:w.querySelector('input').value.trim()})).filter(m=>m.url).map(m=>{
    let u;try{u=new URL(m.url)}catch(e){throw new Error('bad material')}
    if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.href.length>1000)throw new Error('bad material');
    return {label:m.label,url:u.href.replace(/'/g,'%27')};
  });
}
const matList=a=>`<ul class="matl">${a.map(m=>`<li><a href="${/^https:\/\//i.test(m.url)?esc(m.url):'#'}" target="_blank" rel="noopener noreferrer nofollow">${ic('external-link','s16')}<span>${esc(m.label)}</span></a></li>`).join('')}</ul>`;
function setMats(a){
  $('c-mrows').innerHTML=(a&&a.length?a:[null]).map(matRow).join('');
  $('c-nomat').checked=!!a&&!a.length;$('c-mats').hidden=$('c-mats').disabled=$('c-nomat').checked;
}
function resetForm(){form={};aiRes=null;$('c-ai-out').innerHTML='';$('c-form').reset();$('c-form').removeAttribute('data-dirty');cwClear();$('c-form').querySelectorAll('textarea').forEach(x=>x.style.height='');selTpl='smm';setMats(null);cwReset()}
function fillForm(t,rep){
  resetForm();form=rep?{rep:true}:{id:t.id};selTpl=t.tpl;
  if(t.tpl==='own'){$('c-name').value=t.title;fillDirs(tplOf(t).dir);$('c-res').value=t.res||'';$('c-crit').value=(t.criteria||[]).join('\n')}
  $('c-co').value=t.co;$('c-about').value=t.about;$('c-dl').value=rep?'':t.dl;$('c-rw').value=t.rw;$('c-amt').value=t.amt||10000;setMats(t.mat);
  if(route().view!=='create')location.hash='create';else renderCreate();
}
// ---------- проверка задания: простые правила сразу, ИИ по кнопке. Ничего не запрещаем, только подсказываем ----------
let lintDir='',lintOk='',lintT=0;
function fillDirs(v){
  const cur=v||$('c-dir').value||'Другое',opt=d=>`<option value="${d}"${d===cur?' selected':''}>${INTL[d]||L(d)}</option>`;
  $('c-dir').innerHTML=DG.map(([g,o])=>{const l=Object.keys(o).filter(d=>dbDirs.includes(d)||d===cur);return l.length?`<optgroup label="${g}">${l.map(opt).join('')}</optgroup>`:''}).join('')+opt('Другое');
}
function ownHints(){
  const e=OWN[$('c-dir').value]||OWN['Дизайн'];
  $('c-name').placeholder=L('Например, ')+e.n[0].toLowerCase()+e.n.slice(1);$('c-res').placeholder=L('Например: ')+e.r;$('c-crit').placeholder=e.c.join('\n');
  $('c-ex').hidden=!OWN[$('c-dir').value];
}
// Пример заполняет только пустые поля.
function ownExample(){
  const e=OWN[$('c-dir').value];if(!e)return;let n=0;
  [['c-name',e.n],['c-res',e.r],['c-crit',e.c.join('\n')]].forEach(([id,v])=>{if(!$(id).value.trim()){$(id).value=v;n++;cwClear($(id).closest('.field'))}});
  toast(n?L('Подставили пример. Измените его под свою задачу'):L('Поля уже заполнены, пример их не меняет'));critShow();showLint();
}
const critShow=()=>{const a=critList();$('c-checks').innerHTML=critHtml(a.map(c=>esc(c)));$('c-checks-w').hidden=!a.length};
const wordsOf=s=>s.toLowerCase().replace(/ё/g,'е').match(/[a-zа-яәғқңөұүһі0-9]+/g)||[];
const stems=s=>new Set(wordsOf(s).filter(w=>w.length>2&&!['для','под','над','или','это','при','как'].includes(w)).map(w=>w.slice(0,5)));
const alike=(a,b)=>{const A=stems(a),B=stems(b);let n=0;A.forEach(x=>B.has(x)&&n++);return A.size&&B.size?n/(A.size+B.size-n):0};
const KEYS=['йцукенгшщзхъ','фывапролджэ','ячсмитьбю','qwertyuiop','asdfghjkl','zxcvbnm'];
// Набор букв вместо слов: ряд клавиш подряд, повторы, длинное слово без гласных.
const junk=s=>{
  if(!/[a-zа-яәғқңөұүһі]/i.test(s)||/([a-zа-яё])\1{3,}/i.test(s)||/^(тест|test|проба|проверка)[\s\d]*$/i.test(s.trim()))return true;
  return (s.match(/[a-zа-яёәғқңөұүһі]+/gi)||[]).some(w=>{const l=w.toLowerCase();
    return KEYS.some(k=>l.includes(k.slice(0,4))||[...k].some((_,i)=>i+5<=k.length&&l.includes(k.slice(i,i+5))))||/^(.{3,4})\1+$/.test(l)||l.length>=5&&w!==w.toUpperCase()&&!/[аеёиоуыэюяәіөұүaeiouy]/.test(l)});
};
const TPLK={smm:/пост(а|ы|ов)?([^а-яё]|$).*(instagram|инстаграм)|(instagram|инстаграм).*пост/i,logo:/логотип/i,site:/сайт-визитк|визитк[аи].*сайт|одностранич/i,table:/таблиц.*(продаж|уч[её]т)|уч[её]т.*продаж/i,text:/описани.*товар/i,photo:/фото.*(меню|блюд|доставк)/i};
function lint(){
  const own=selTpl==='own',v=id=>$(id).value.trim(),T=v('c-name'),R=v('c-res'),A=v('c-about'),C=critList(),D=$('c-dir').value,out=[];
  const add=(bad,t,x='')=>out.push({bad,t,x}),to=(id,l)=>`<button type="button" class="swap" data-lf="${id}">${l}</button>`;
  lintDir='';
  if(own&&T&&junk(T))add(1,L('Название похоже на случайный набор букв.'),to('c-name',L('Исправить название')));
  if(own&&R&&junk(R))add(1,L('Не понять, что нужно получить: похоже на случайный набор букв.'),to('c-res',L('Исправить')));
  if(own&&C.some(junk))add(1,L('В чек-листе есть пункт, похожий на случайный набор букв.'),to('c-crit',L('Исправить чек-лист')));
  if(A&&junk(A))add(1,L('Описание похоже на случайный набор букв.'),to('c-about',L('Исправить описание')));
  const same=T&&own&&S.tasks.find(t=>live(t)&&t.coId===S.user?.id&&t.id!==form.id&&alike(T,tplOf(t).title)>=.6);
  if(same)add(1,L`У вас уже есть похожее задание: «${tplOf(same).title}».`,L('<a href="#cabinet/tasks">Мои задания</a>'));
  if(own&&T&&!junk(T)){
    const hit=d=>{const k=OWN[d].k;return (k.test(T)?3:0)+(k.test(R)?2:0)+(k.test(A)?1:0)};
    const best=INTS.filter(d=>dbDirs.includes(d)).map(d=>[hit(d),d]).sort((a,b)=>b[0]-a[0])[0];
    if(best&&best[0]>=3&&best[1]!==D&&best[0]>(OWN[D]?hit(D):0)){lintDir=best[1];add(0,L`Похоже на направление «${INTL[lintDir]}». Так задание увидят нужные студенты.`,L('<button type="button" class="swap" data-act="lint-dir">Сменить направление</button>'))}
    const tp=TPL.find(t=>TPLK[t.id].test(T+' '+R));
    if(tp&&!form.id)add(0,L`Есть готовый шаблон «${tp.title}» с чек-листом.`,L`<button type="button" class="swap" data-tpl="${tp.id}">Взять шаблон</button>`);
    const n=S.tasks.filter(t=>live(t)&&t.coId!==S.user?.id&&alike(T,tplOf(t).title)>=.6).length;
    if(n)add(0,L`Похожие задания других компаний в ленте: ${n}. Напишите, чем ваше отличается.`);
    if(R&&R.length<25)add(0,L('Опишите результат подробнее: формат, размер, количество.'),to('c-res',L('Дополнить')));
  }
  if(A&&A.length<40&&!junk(A))add(0,L('Расскажите о задаче подробнее: кто клиенты, что уже есть, что важно учесть.'),to('c-about',L('Дополнить')));
  if(!out.length&&A&&(!own||T&&R&&C.length>1))out.push({ok:1,t:L('Задание выглядит понятным.'),x:''});
  return out;
}
function showLint(){
  const a=lint(),h=a.map(x=>`<li class="${x.bad?'bad':x.ok?'ok':''}">${ic(x.ok?'check':x.bad?'flag':'sparkles','s16')}<span>${x.t} ${x.x}</span></li>`).join(''),box=$('c-lint');
  box.hidden=!h;if(box.dataset.h!==h){box.dataset.h=h;box.innerHTML=L('<b>Проверка задания</b><ul>')+h+'</ul>'}
  $('c-lint-none').hidden=!!h;
  return a;
}
// ИИ живёт в скрипте Google: ключ хранится там. Пока ключа нет, кнопки на сайте тоже нет.
let aiOn,aiRes=null,ping=null;
const aiPing=()=>ping||(ping=fetch(MAIL_URL).then(r=>r.json()).catch(()=>{ping=null;return {}}));
function aiReady(){
  if(S.user?.role!=='company')return;
  if(aiOn===undefined){aiOn=false;aiPing().then(r=>{aiOn=r.ai===true;aiReady()})}
  $('c-ai').hidden=!aiOn;if(!$('c-ai-go').dataset.busy)$('c-ai-go').innerHTML=ic('sparkles','s16')+L('Проверить с ИИ');
}
async function aiCheck(){
  const own=selTpl==='own',T=tpl(selTpl),go=$('c-ai-go'),out=$('c-ai-out'),me=S.user?.id,v=id=>$(id).value.trim();
  const task={title:own?v('c-name'):T.title,dir:own?$('c-dir').value:T.dir,res:own?v('c-res'):T.res,criteria:own?critList():T.checks,about:v('c-about'),dirs:[...dbDirs,'Другое']};
  if(!task.title||!task.about){out.innerHTML=L('<p>Сначала напишите название и расскажите о задаче.</p>');return}
  busy(go,true,L('Проверяем…'));out.innerHTML='';aiRes=null;
  try{
    const {data:{session}}=await sb.auth.getSession();
    const r=await(await fetch(MAIL_URL,{method:'POST',body:JSON.stringify({action:'ai_check',lang:L.lang,jwt:session?.access_token,task})})).json();
    if(S.user?.id!==me)return;
    if(!r.ok)throw new Error(r.error);
    const a=r.ai;aiRes=own?a:null;
    out.innerHTML=L`<p><b>${a.clear?L('Задание понятное'):L('Есть что уточнить')}.</b> ${esc(a.summary)}</p>${a.notes.length?`<ul>${a.notes.map(x=>`<li>${ic('sparkles','s16')}<span>${esc(x)}</span></li>`).join('')}</ul>`:''}${own?L`<div class="ai-new"><b>Вариант ИИ: ${esc(a.title)}</b><span>${esc(a.dir)}. ${esc(a.res)}</span><ul>${a.criteria.map(x=>`<li>${ic('check','s16')}<span>${esc(x)}</span></li>`).join('')}</ul><button type="button" class="btn sm" data-act="ai-use">Подставить в форму</button></div>`:''}<p class="mut">ИИ может ошибаться. Решаете вы.</p>`;
  }catch(e){out.innerHTML=`<p class="err">${{'ai limit':L('На сегодня проверки с ИИ закончились. Обычная проверка работает.'),'not allowed':L('Войдите как организация и попробуйте ещё раз.')}[e.message]||L('ИИ сейчас не отвечает. Задание можно публиковать и без него.')}</p>`}
  finally{busy(go,false);aiReady()}
}
function aiUse(){
  if(!aiRes)return;const a=aiRes;
  $('c-name').value=a.title.slice(0,120);$('c-res').value=a.res.slice(0,500);$('c-crit').value=a.criteria.slice(0,8).map(x=>x.slice(0,200)).join('\n');
  if(a.dir==='Другое'||dbDirs.includes(a.dir))$('c-dir').value=a.dir;
  aiRes=null;$('c-ai-out').innerHTML=L('<p>Подставили. Проверьте и поправьте под себя.</p>');ownHints();critShow();showLint();cwShow('name');$('c-name').focus();
}

// ---------- мастер: шаги, проверка шага, черновик, предпросмотр, публикация (PAGE_STRUCTURE §5, D5) ----------
// Одна форма #c-form, шаги это <section data-s>. Поля и id прежние, поэтому lint, aiCheck, fillForm и набор отправляемых полей не менялись.
// У формы novalidate: каждый шаг проверяет cwCheck, ошибка показывается у поля (рамка, значок, слово), фокус на первом поле с ошибкой.
const CW={on:false,step:'tpl',picked:false,pend:false,d:null,touched:false,sending:false,fin:null,ret:'',blocked:false};
const CSTEPS=[['tpl',L('Шаблон'),L('Выберите шаблон')],['biz',L('О бизнесе'),L('О бизнесе')],['name',L('Название'),L('Название и направление')],['res',L('Результат'),L('Результат и чек-лист')],['mat',L('Материалы'),L('Материалы для студентов')],['term',L('Срок и награда'),L('Срок и награда')],['chk',L('Проверка'),L('Проверка задания')],['view',L('Предпросмотр'),L('Предпросмотр и публикация')]];
// поле → шаг, на котором оно лежит
const CFLD={'c-co':'biz','c-about':'biz','c-name':'name','c-dir':'name','c-res':'res','c-crit':'res','c-mrows':'mat','c-nomat':'mat','c-dl':'term','c-rw':'term','c-amt':'term'};
const CSAVE=['c-co','c-about','c-name','c-dir','c-res','c-crit','c-dl','c-rw','c-amt'];
const cwEdit=()=>!!(form.id||form.rep);
const cwValid=id=>id==='own'||TPL.some(t=>t.id===id);
const cwSel=id=>CW.on&&CW.picked&&selTpl===id;
const cwList=()=>CSTEPS.map(x=>x[0]).filter(k=>!(k==='tpl'&&cwEdit())&&!(k==='name'&&selTpl!=='own'));
function cwReset(){Object.assign(CW,{on:false,step:'tpl',picked:false,pend:false,d:null,touched:false,sending:false,fin:null,ret:'',blocked:false});lintOk=''}
// адрес обновляется без перехода, чтобы перезагрузка и «Назад» помнили выбранный шаблон; метку router.js выравниваем, иначе следующий render уведёт фокус на заголовок
function cwUrl(id){
  if(cwEdit())return;
  try{history.replaceState(history.state,'',location.pathname+location.search+'#create'+(id?'/'+id:''));lastKey=hashOf(route())}catch(e){}
}
// вход на экран: правка и повтор идут без шага шаблона, новое задание с шаблоном из адреса начинается с описания, иначе с выбора; черновик предлагается плашкой
function cwEnter(){
  CW.on=true;CW.fin=null;CW.pend=false;CW.d=null;CW.touched=false;CW.blocked=false;CW.ret='';
  const id=route().id,u=S.user;
  if(cwEdit()){CW.picked=true;CW.step='biz';return}
  CW.picked=cwValid(id);if(CW.picked)selTpl=id;
  CW.step=CW.picked?'biz':'tpl';
  if(u?.role!=='company')return;
  draft.foreign(u.id);
  const d=draft.load(u.id);if(d){CW.pend=true;CW.d=d}
}
// уход с экрана: черновик записан сразу, форма очищена (черновик хранит её сам)
function cwLeave(){
  abarSet('c-abar','',null);
  if(!CW.on&&!cwEdit())return;
  if(CW.on&&!cwEdit()&&!CW.fin&&CW.touched&&S.user&&draft.flush())toast(L('Черновик сохранён'));
  resetForm();
}
// перед переходом по адресу: если черновик не записался (хранилище закрыто), форма считается несохранённой и уход спросит leaveGuard
function cwPre(){if(CW.on&&!cwEdit()&&!CW.fin&&CW.touched&&!CW.pend&&!draft.flush())$('c-form').setAttribute('data-dirty','')}

// ---------- ошибки у полей ----------
function cwClear(scope){
  (scope||$('c-form')).querySelectorAll('[aria-invalid]').forEach(e=>{
    e.removeAttribute('aria-invalid');
    if('d0' in e.dataset){e.dataset.d0?e.setAttribute('aria-describedby',e.dataset.d0):e.removeAttribute('aria-describedby');delete e.dataset.d0}
  });
  (scope||$('c-form')).querySelectorAll('.err.on').forEach(e=>e.classList.remove('on'));
}
function cwShowErr(errs){
  errs.forEach(({el,msg,err})=>{
    if(el.matches('input,select,textarea,button')){
      el.setAttribute('aria-invalid','true');
      if(err){if(!('d0' in el.dataset))el.dataset.d0=el.getAttribute('aria-describedby')||'';el.setAttribute('aria-describedby',[el.dataset.d0,err.id].filter(Boolean).join(' '))}
    }
    if(err&&!err.classList.contains('on')){err.querySelector('span').textContent=msg;err.classList.add('on')}
  });
}
// материалы: хотя бы одна ссылка или «Материалов нет», каждая ссылка https
function cwMats(){
  const out=[],err=$('c-mat-e');if($('c-nomat').checked)return out;
  let n=0;
  $('c-mrows').querySelectorAll('.mrow input').forEach(i=>{
    const u=i.value.trim();if(!u)return;n++;let ok=false;
    try{const x=new URL(u);ok=x.protocol==='https:'&&!x.username&&!x.password&&x.hostname.includes('.')&&x.href.length<=1000}catch(e){}
    if(!ok)out.push({el:i,msg:ERR['bad material'],err});
  });
  if(!n)out.push({el:$('c-mrows').querySelector('input')||$('c-nomat'),msg:ERR['no materials'],err});
  return out;
}
// Ошибки шага: [{el, msg, err}]. Ничего не рисует.
function cwCheck(k){
  const own=selTpl==='own',v=id=>$(id).value.trim(),out=[];
  const bad=(el,msg,err)=>out.push({el,msg,err:err||el.closest('.field')?.querySelector('.err')});
  const need=id=>{if(!v(id))bad($(id),L('Заполните это поле'))};
  if(k==='tpl'&&!CW.picked)bad($('c-tpl').querySelector('button'),L('Выберите шаблон или «С чистого листа»'),$('c-tpl-e'));
  if(k==='biz'){need('c-co');need('c-about')}
  if(k==='name'&&own)need('c-name');
  if(k==='res'&&own){
    need('c-res');const c=critList();
    if(c.length<2||c.length>8)bad($('c-crit'),L('В чек-листе должно быть от 2 до 8 пунктов, каждый с новой строки'));
    else if(c.some(x=>x.length>200))bad($('c-crit'),L('Пункт чек-листа длиннее 200 символов. Сократите его'));
  }
  if(k==='mat')out.push(...cwMats());
  if(k==='term'){
    const dl=$('c-dl').value,ed=form.id&&S.tasks.find(t=>t.id===form.id);
    if(!dl)bad($('c-dl'),L('Заполните это поле'));
    else if(!/^\d{4}-\d{2}-\d{2}$/.test(dl)||dl<todayKZ()&&!(form.id&&dl===ed?.dl))bad($('c-dl'),ERR['bad deadline']);
    if($('c-rw').value==='money'){
      const a=Math.round(Number($('c-amt').value)||0);
      if(a<1000&&!(ed&&ed.rw==='money'&&ed.amt===a))bad($('c-amt'),ERR['bad amount']);
      else if(a>10000000)bad($('c-amt'),L('Сумма не больше 10 000 000 ₸'));
    }
  }
  return out;
}
const cwFail=(k,errs)=>{cwClear();cwShow(k,{focus:false});cwShowErr(errs);errs[0].el.focus()};
// «Дальше»: проверка своего шага, замечания проверки показываются один раз
function cwNext(){
  if(CW.sending)return;
  const list=cwList(),k=CW.step,i=list.indexOf(k);
  cwClear();
  const errs=cwCheck(k);
  if(errs.length)return cwFail(k,errs);
  if(k==='chk'&&cwLintGate(false))return;
  if(i<list.length-1)cwShow(list[i+1]);
}
function cwBack(){
  const list=cwList(),i=list.indexOf(CW.step);
  if(i>0){if(list[i-1]==='tpl')CW.ret=CW.step;cwClear();cwShow(list[i-1])}
}
// Замечания не запрещают публикацию: второе нажатие проходит (как раньше). jump: вернуть на шаг проверки.
function cwLintGate(jump){
  const bad=showLint().filter(x=>x.bad).map(x=>x.t).join();
  if(!bad||bad===lintOk)return false;
  lintOk=bad;CW.blocked=true;
  if(jump)cwShow('chk',{focus:false});else cwPaint();
  $('c-lint').scrollIntoView({block:'center'});
  toast(L('Посмотрите замечания к заданию. Если всё верно, нажмите кнопку ещё раз'));
  return true;
}
function cwShow(k,o={}){
  const list=cwList();if(!list.includes(k))k=list[0];
  if(k!==CW.step){CW.blocked=false;toastOff()}
  CW.step=k;cwPaint();
  cwSave();
  if(o.focus===false)return;
  const h=$('csh-'+k);h.tabIndex=-1;h.focus({preventScroll:true});
  const y=$('c-top').getBoundingClientRect().top;
  if(y<70||y>innerHeight*.6)scrollTo({top:scrollY+y-84,behavior:'auto'});
}
function cwFocus(id){const k=CFLD[id];if(k&&cwList().includes(k)&&k!==CW.step)cwShow(k,{focus:false});$(id).focus()}

// ---------- шаблон выбран ----------
// После выбора идём на первый шаг, где ещё есть что заполнить; если всё уже заполнено, возвращаем туда, откуда человек пришёл
function cwPick(id){
  if(!cwValid(id))return;
  selTpl=id;CW.picked=true;aiRes=null;$('c-ai-out').innerHTML='';lintOk='';
  cwUrl(id);cwClear();renderCreate();
  const list=cwList(),to=list.find(k=>k!=='tpl'&&cwCheck(k).length)||(list.includes(CW.ret)?CW.ret:'biz');
  CW.ret='';cwShow(to);
}
// data-tpl с карточки: внутри мастера выбирает, снаружи ведёт на мастер (гость сначала регистрируется и возвращается на этот адрес)
function tplGo(id){
  if(!cwValid(id))return;
  if(CW.on&&!CW.fin&&route().view==='create'&&S.user?.role==='company')return cwPick(id);
  selTpl=id;const h='create/'+id;if(location.hash==='#'+h)render();else location.hash=h;
}

// ---------- черновик ----------
function cwSnap(){
  const d={step:CW.step,tpl:CW.picked?selTpl:'',nomat:$('c-nomat').checked,mats:[...$('c-mrows').querySelectorAll('.mrow')].map(w=>({label:w.querySelector('select').value,url:w.querySelector('input').value.trim()})).filter(m=>m.url)};
  CSAVE.forEach(id=>d[id]=$(id).value);
  return d;
}
const cwFilled=()=>['c-about','c-name','c-res','c-crit'].some(id=>$(id).value.trim())||[...$('c-mrows').querySelectorAll('input')].some(i=>i.value.trim())||!!$('c-co').value.trim()&&$('c-co').value.trim()!==S.user?.name;
function cwSave(){
  if(!CW.on||CW.fin||cwEdit()||CW.pend||S.user?.role!=='company')return;
  if(!cwFilled()){draft.clear();CW.touched=false;return}
  draft.save(cwSnap());CW.touched=true;
}
function cwResume(){
  const d=CW.d;if(!d)return;
  CW.pend=false;CW.d=null;$('c-form').removeAttribute('data-dirty');
  const ok=cwValid(d.tpl);selTpl=ok?d.tpl:'smm';CW.picked=ok;
  fillDirs(d['c-dir']);
  CSAVE.forEach(id=>{if(typeof d[id]==='string'&&id!=='c-dir')$(id).value=d[id]});
  if(typeof d['c-dir']==='string'&&[...$('c-dir').options].some(o=>o.value===d['c-dir']))$('c-dir').value=d['c-dir'];
  setMats(d.nomat?[]:Array.isArray(d.mats)&&d.mats.length?d.mats:null);
  const L0=cwList();CW.step=L0.includes(d.step)?d.step:L0[ok?1:0];
  cwUrl(ok?selTpl:'');renderCreate();cwShow(CW.step);
  $('c-form').querySelectorAll('textarea').forEach(cwGrow);
}
function cwFresh(){
  draft.clear();resetForm();cwUrl(route().id);renderCreate();cwShow(CW.step,{focus:false});
  $('c-head').tabIndex=-1;$('c-head').focus({preventScroll:true});
}
function cwAgain(){resetForm();cwUrl('');renderCreate();$('c-head').tabIndex=-1;$('c-head').focus();scrollTo({top:0})}

// ---------- ввод ----------
function cwGrow(el){if(el.tagName!=='TEXTAREA'||!el.offsetParent)return;el.style.height='auto';if(el.scrollHeight>el.clientHeight+2)el.style.height=el.scrollHeight+2+'px'}
function cwInput(e){
  const t=e.target;
  if(t.closest?.('.field')){cwClear(t.closest('.field'))}
  cwGrow(t);
  clearTimeout(lintT);lintT=setTimeout(showLint,500);
  if(cwEdit()||CW.pend)$('c-form').setAttribute('data-dirty','');
  cwSave();
}
// Enter в однострочном поле ведёт к «Дальше», а не отправляет всю форму
function cwKey(e){
  if(e.key!=='Enter'||e.isComposing||e.shiftKey)return;
  const t=e.target;if(t.tagName!=='INPUT'||/^(checkbox|radio|button|submit)$/.test(t.type))return;
  e.preventDefault();if(CW.step!=='view')cwNext();
}

// ---------- предпросмотр: то же, что увидит студент (taskCard и блоки страницы задания, task.js) ----------
function cwTask(){
  const own=selTpl==='own',v=id=>$(id).value.trim(),rw=$('c-rw').value;let mat=[];
  try{mat=$('c-nomat').checked?[]:readMats($('c-mrows'))}catch(e){mat=[]}
  return {id:'preview',tpl:selTpl,title:own?v('c-name'):tpl(selTpl).title,dir:own?$('c-dir').value:null,res:own?v('c-res'):null,criteria:own?critList():null,co:v('c-co')||S.user?.name||'',about:v('c-about'),dl:$('c-dl').value,rw,amt:rw==='money'?Math.max(0,Math.round(Number($('c-amt').value)||0)):0,mat,n:0,closed:false,rev:'approved'};
}
const cwH4=h=>h.replace(/<(\/?)h2>/g,'<$1h4>');
function cwPreview(){
  const t=cwTask(),T=tplOf(t),st=taskStatus(t,null,false);
  put($('c-prev'),`<p class="cw-pv"><span class="pill tone-stu">${ic('info','s16')}${L('Так увидят студенты')}</span></p>
    <h3 class="cw-ph">${L('В ленте')}</h3><div class="tasks cw-pcard">${taskCard(t,{save:false})}</div>
    <h3 class="cw-ph">${L('На странице задания')}</h3>
    <div class="cw-tp"><article class="tp-main"><div>${cwH4(taskBodyHtml(t,T,st,0,{head:'h2',all:true}))}</div><div>${cwH4(taskRulesHtml(t))}</div></article><aside class="card side tp-side">${taskSideHtml(t,T,st,0)}</aside></div>`);
  $('c-prev').querySelectorAll('a[href^="#task/"]').forEach(a=>a.removeAttribute('href'));
}

// ---------- вид мастера ----------
function cwPaint(){
  const solo=!$('c-solo').hidden,fin=CW.fin,list=cwList(),n=list.length,k=list.includes(CW.step)?CW.step:list[0],i=list.indexOf(k),last=i===n-1,st=CSTEPS.find(x=>x[0]===k);
  CW.step=k;
  const wait=!$('c-wait').hidden;
  $('c-fin').hidden=!fin;$('c-top').hidden=$('c-form').hidden=!!fin;$('c-draft').hidden=!CW.pend||!!fin;
  if(fin){
    const f=CW.fin,sh=f.pending?'':`<button type="button" class="btn ghost" data-share="${esc(f.id)}">${ic('share-2','s16')}${L('Поделиться')}</button>`;
    put($('c-fin'),`<span class="ico lg tone-stu">${ic('check','s24')}</span>
      <p class="cw-ft"><b>${esc(f.title)}</b></p>
      <p class="mut">${f.edit?L('Студенты увидят новые условия на странице задания.'):f.pending?L('Мы проверим его вручную и пришлём письмо с решением. Студенты увидят задание после проверки.'):L('Студенты уже видят его в ленте. Решения появятся в кабинете.')}</p>
      <div class="row"><a class="btn" href="#task/${esc(f.id)}">${L('Посмотреть задание')}</a>${sh}<button type="button" class="btn ghost" data-cw="again">${L('Создать ещё')}</button></div>
      <p><a href="#cabinet/tasks">${L('Мои задания')}</a></p>`);
    abarSet('c-abar','',null);return;
  }
  if(CW.pend&&CW.d)put($('c-draft'),L`<span class="ico tone-stu">${ic('clock')}</span><div><b>Черновик от ${fdate(ymd(new Date(CW.d.savedAt)))}</b><p>Продолжить с того места, где вы остановились, или начать заново.</p><div class="row"><button type="button" class="btn sm" data-cw="resume">Продолжить черновик</button><button type="button" class="btn sm ghost" data-cw="fresh">Начать заново</button></div></div>`);
  document.querySelectorAll('#c-form .cw-s').forEach(e=>e.hidden=e.dataset.s!==k);
  $('c-chosen').hidden=!CW.picked||k==='tpl';$('c-chg').hidden=cwEdit();
  $('c-stepn').textContent=L`Шаг ${i+1} из ${n}`+' · '+st[2];
  put($('c-steps'),list.map((x,j)=>{
    const s=CSTEPS.find(y=>y[0]===x),done=j<i;
    return `<li${j===i?' aria-current="step"':''}${done?' class="done"':''}><button type="button" data-cw="step" data-cwto="${x}" aria-label="${esc(L`Шаг ${j+1} из ${n}`+': '+s[2])}"${done?'':' disabled'}><span class="lb">${s[1]}</span></button></li>`;
  }).join(''));
  const stop=wait&&i===0;
  $('c-back').hidden=i<=0;$('c-next').hidden=last;$('c-go').hidden=!last;$('c-next').disabled=stop;
  const nx=CW.blocked&&k==='chk'?L('Всё равно продолжить'):L('Дальше');$('c-next').textContent=nx;
  if(k==='chk'){showLint();aiReady()}
  if(k==='view')cwPreview();
  if(!CW.sending)abarSet('c-abar',L('Шаги создания задания'),solo?`${i>0?`<button type="button" class="btn ghost" data-cw="back">${ic('arrow-left','s16')}${L('Назад')}</button>`:''}<button type="button" class="btn" data-cw="${last?'go':'next'}"${last?($('c-go').disabled?' disabled':''):stop?' disabled':''}>${last?esc($('c-go').textContent):nx}</button>`:'');
  $('c-form').querySelectorAll('textarea').forEach(cwGrow);
}

// ---------- публикация (набор полей и проверки на сервере прежние) ----------
const cwGoBtns=()=>[$('c-go'),...document.querySelectorAll('#c-abar [data-cw=go]')];
function cwBusy(on,label){cwGoBtns().forEach(b=>busy(b,on,label))}
async function cwPublish(){
  if(CW.sending)return; // второе нажатие, пока отправляем
  if(S.user?.role!=='company')return login('company','signup');
  if(CW.step!=='view')return cwNext();
  // последний рубеж: все шаги по порядку, на первом с ошибкой остаёмся
  for(const k of cwList()){cwClear();const errs=cwCheck(k);if(errs.length)return cwFail(k,errs)}
  cwClear();
  if(cwLintGate(true))return;
  const own=selTpl==='own',T=tpl(selTpl),rw=$('c-rw').value,crit=critList();
  const title=own?$('c-name').value.trim():T.title,res=$('c-res').value.trim();
  CW.sending=true;$('c-err').hidden=true;cwBusy(true,form.id?L('Сохраняем…'):L('Публикуем…'));
  try{
    if(!S.user.approved)throw new Error('not approved');
    const dl=$('c-dl').value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dl)||dl<todayKZ()&&!(form.id&&dl===S.tasks.find(t=>t.id===form.id)?.dl))throw new Error('bad deadline');
    const materials=$('c-nomat').checked?[]:readMats($('c-mrows'));
    if(!materials.length&&!$('c-nomat').checked)throw new Error('no materials');
    const row={tpl:selTpl,title,dir:own?$('c-dir').value:null,res:own?res:null,criteria:own?crit:null,materials,co:$('c-co').value.trim()||S.user.name,about:$('c-about').value.trim(),dl,rw,amt:rw==='money'?Math.max(0,Math.round(Number($('c-amt').value)||0)):0};
    const id=form.id,T0=sb.from('tasks'),done=(await q((id?T0.update(row).eq('id',id):T0.insert(row)).select('id,review'),'task'))[0];
    if(!done)throw new Error('not allowed');
    if(done.review==='pending')notify('pending',done.id);
    draft.clear();cwBusy(false);toastOff();
    resetForm();CW.on=true;CW.fin={id:done.id,title:esc(title),pending:done.review==='pending',edit:!!id};
    renderCreate();$('c-head').tabIndex=-1;$('c-head').focus();scrollTo({top:0});
    await sync(true);
  }catch(err){
    const m=errText(err);toast(m);$('c-err').innerHTML=`${ic('triangle-alert')}<div>${m}</div>`;$('c-err').hidden=false;cwBusy(false);$('c-err').scrollIntoView({block:'center'});
  }
  CW.sending=false;if(CW.on&&!CW.fin)renderCreate();
}

// ---------- события ----------
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-cw]');if(!b)return;
  const a=b.dataset.cw;
  if(a==='next')cwNext();
  else if(a==='back')cwBack();
  else if(a==='go')$('c-form').requestSubmit();
  else if(a==='step'){if(b.dataset.cwto==='tpl')CW.ret=CW.step;cwClear();cwShow(b.dataset.cwto)}
  else if(a==='resume')cwResume();
  else if(a==='fresh')cwFresh();
  else if(a==='again')cwAgain();
});
$('c-form').addEventListener('input',cwInput);
$('c-form').addEventListener('change',cwInput);
$('c-form').addEventListener('keydown',cwKey);
// черновик не теряется при закрытии вкладки и уходе в другое приложение
addEventListener('pagehide',()=>draft.flush());
document.addEventListener('visibilitychange',()=>{if(document.hidden)draft.flush()});
// открытая клавиатура: поле в фокусе остаётся на виду (MOBILE_UX §4)
if(window.visualViewport)visualViewport.addEventListener('resize',()=>setTimeout(()=>{const a=document.activeElement;if(a&&a.closest?.('#c-form')&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&document.body.classList.contains('kb'))a.scrollIntoView({block:'center'})},150));
