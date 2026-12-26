function renderCreate(){
  team?.create();
  const own=selTpl==='own',T=tpl(selTpl);
  $('c-tpl').innerHTML=ownCard()+TPL.map(t=>tplCard(t,true)).join('');
  $('c-title').textContent=own?L('Своё задание'):T.title+' · '+T.dir;
  $('c-own').hidden=$('c-own').disabled=!own;
  $('c-checks').innerHTML=critHtml(own?critList().map(c=>esc(c)):T.checks);$('c-checks-w').hidden=own&&!critList().length;
  fillDirs();ownHints();showLint();aiReady();
  if(S.user?.role==='company'&&!$('c-co').value)$('c-co').value=S.user.name;
  if(!$('c-dl').value&&!form.rep)$('c-dl').value=addDays(7);
  $('c-dl').min=ymd(new Date());
  $('c-amt-l').style.display=$('c-rw').value==='money'?'':'none';
  const n=S.user?.role==='company'?S.tasks.filter(t=>t.coId===S.user.id).length:0;
  const wait=S.user?.role==='company'&&S.user.approved===false,od=S.user?.role==='company'&&!form.id&&S.tasks.some(t=>t.coId===S.user.id&&late(t));
  $('c-wait').hidden=!wait;$('c-late').hidden=wait||!od;$('c-go').disabled=wait||od;
  $('c-cost').innerHTML=n?L('Сейчас размещение бесплатное'):L('Ваше первое задание — бесплатно');
  const ed=form.id&&S.tasks.find(t=>t.id===form.id),check=S.user?.role==='company'&&(ed?ed.rev!=='approved':!S.user.verified);
  $('c-head').innerHTML=ed?L('Изменить <em>задание</em>'):form.rep?L('Повторить <em>задание</em>'):L('Новое <em>задание</em>');
  $('c-cost').hidden=!!ed;$('c-rev').hidden=!check;$('c-cancel').hidden=!ed;
  if(!$('c-go').dataset.busy)$('c-go').textContent=ed?(ed.rev==='rejected'?L('Исправить и отправить снова'):L('Сохранить изменения')):check?L('Отправить на проверку'):L('Опубликовать задание');
}
// Что сейчас в форме: новое задание, правка (id) или повтор (rep, срок пустой).
let form={};
const MATS=[L('Логотип'),L('Брендбук'),L('Фото'),L('Примеры'),L('Другое')];
const matRow=m=>L`<div class="mrow"><select aria-label="Что по ссылке">${[...new Set([m?.label||MATS[0],...MATS])].map(x=>`<option>${esc(x)}</option>`).join('')}</select><input type="url" maxlength="1000" aria-label="Ссылка на материал" placeholder="https://" value="${esc(m?.url||'')}"><button type="button" class="btn ghost" data-mdel aria-label="Убрать ссылку">${ic('x','s16')}</button></div>`;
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
function resetForm(){form={};aiRes=null;$('c-ai-out').innerHTML='';$('c-form').reset();selTpl='smm';setMats(null)}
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
  [['c-name',e.n],['c-res',e.r],['c-crit',e.c.join('\n')]].forEach(([id,v])=>{if(!$(id).value.trim()){$(id).value=v;n++}});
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
  aiRes=null;$('c-ai-out').innerHTML=L('<p>Подставили. Проверьте и поправьте под себя.</p>');ownHints();critShow();showLint();$('c-name').focus();
}
