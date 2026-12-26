// ---------- вкладка «Настройки» #cabinet/settings (PAGE_STRUCTURE §8, D6) ----------
// Одна колонка карточек для студента и компании. Имя, почта и место учёбы только для чтения: база их менять не даёт.
// Контакт, интересы и помощник открывают прежние окна через data-act (onAct в cabinet.js).
// Своё здесь: смена пароля, отзыв согласия на ИИ и два варианта языка (они нажимают прежний #lng).
const cfgSec=(id,title,body)=>`<section class="cfg-sec" id="cfg-${id}" aria-labelledby="cfg-${id}-h"><h2 class="cfg-h" id="cfg-${id}-h" tabindex="-1">${title}</h2>${body}</section>`;
const cfgRow=(main,sub,act)=>`<div class="cfg-row"><div class="cfg-txt">${main}${sub?`<span class="mut">${sub}</span>`:''}</div>${act||''}</div>`;
const cfgBtn=(act,label,icon)=>`<button type="button" class="btn ghost" data-act="${act}">${icon?ic(icon,'s16'):''}${label}</button>`;
const cfgErr=id=>`<span class="err" id="${id}-e" role="alert">${ic('triangle-alert','s16')}<span></span></span>`;
const cfgTg=()=>`<a class="cfg-a" href="https://t.me/magnus1910" target="_blank" rel="noopener">@magnus1910<span class="sr">${L(' (откроется в новой вкладке)')}</span></a>`;

function cfgProfile(u,co){
  return cfgSec('profile',L('Профиль'),`<dl class="cfg-kv"><div><dt>${co?L('Название организации'):L('Имя и фамилия')}</dt><dd>${esc(u.name)}</dd></div>${u.email?`<div><dt>${L('Почта')}</dt><dd>${esc(u.email)}</dd></div>`:''}${!co&&u.study?`<div><dt>${L('Где учитесь')}</dt><dd>${esc(u.study)}</dd></div>`:''}</dl>
    <p class="mut cfg-note">${L('Чтобы изменить, напишите в Telegram')} ${cfgTg()}</p>`);
}
function cfgContact(co){
  const c=contact,say=co?L('Его увидит победитель вашего задания и команда вашего проекта.')
    :c&&!c.share?L('Контакт сохранён, но компании его не увидят: вы не дали согласие.')
    :c&&!c.on_submit?L('Сейчас его увидит только компания, которая выберет вас победителем. Чтобы с вами могли связаться раньше, нажмите «Изменить».')
    :L('Его видят только компании, которым вы сдали решение. В портфолио контакта нет.');
  let h=cfgRow(`<b>${co?L('Контакт для победителей'):L('Контакт для компаний')}</b>${c?`<span class="cfg-val">${esc(c.contact)}</span>`:`<span class="mut">${L('Контакт не указан')}</span>`}`,'',cfgBtn('contact',c?L('Изменить'):L('Указать контакт')));
  h+=`<p class="mut cfg-note">${say}${co||!teams?'':L(' Команде вы открываете его отдельно.')}</p>`;
  if(!co&&c){
    h+=`<dl class="cfg-kv"><div><dt>${L('Показ контакта компаниям, которым вы сдаёте решения')}</dt><dd>${c.share?L('Разрешён'):L('Не разрешён')}</dd></div></dl>`;
    if(c.minor)h+=`<p class="notice biz" role="status">${ic('triangle-alert')}<span>${L('Вам нет 18: сначала покажите это родителям или законному представителю. Передавать контакт можно только с их согласия.')}</span></p>`;
  }
  return cfgSec('contact',L('Контакт'),h);
}
function cfgInterests(){
  const my=ints();
  return cfgSec('ints',L('Интересы и подбор'),cfgRow(`<b>${L('Интересы')}</b><span class="${my.length?'cfg-val':'mut'}">${my.length?my.map(d=>esc(L(d))).join(', '):L('Не выбраны')}</span>`,'',cfgBtn('interests',my.length?L('Изменить'):L('Выбрать')))
    +(prefs&&askChat?cfgRow(`<b>${L('Помощник')}</b>`,L('Расскажет о направлениях и подберёт задания под вас.'),cfgBtn('chat',L('Спросить помощника'),'sparkles')):''));
}
// Согласие на ИИ даёт студент в чате помощника (chat.js). Отозвать можно и здесь: тот же вызов ai_consent(false).
function cfgAi(){
  const on=!!prefs?.ai,minor=!!contact?.minor;
  const say=minor?L('ИИ недоступен: в контакте отмечено, что вам нет 18 лет. Помощник отвечает кнопками.')
    :on?L('Вы подтвердили, что вам есть 18 лет и помощник может отправлять ваш текст ИИ. Сообщения уходят в сервис Groq за пределами Казахстана, мы их не сохраняем.')
    :L('Согласия нет: помощник отвечает кнопками, ваш текст никуда не уходит. Согласие спросим, если вы напишете помощнику своими словами. Это только с 18 лет.');
  return cfgSec('ai',L('Согласие на ИИ'),cfgRow(`<span class="pill${on?' tone-stu':''}">${ic(on?'check':'minus','s16')}${on?L('Включено'):L('Не включено')}</span>`,say,on?`<button type="button" class="btn ghost" data-cfg="ai-off">${L('Отозвать согласие')}</button>`:'')
    +`<p class="notice err" id="cfg-ai-e" role="alert" hidden>${ic('triangle-alert')}<span></span></p>`);
}
function cfgLogin(u){
  const f=(n,lab,eye,hint)=>`<div class="field"><label for="cfg-p${n}">${lab}</label><span class="pw"><input class="input" id="cfg-p${n}" type="password" autocomplete="new-password" enterkeyhint="${n>1?'go':'next'}"${hint?` aria-describedby="cfg-p${n}-h"`:''}>${eye?`<button type="button" id="cfg-eye" data-cfg="eye" aria-controls="cfg-p1 cfg-p2" aria-pressed="false" aria-label="${L('Показать пароль')}">${L('Показать')}</button>`:''}</span>${hint?`<span class="hint" id="cfg-p${n}-h">${hint}</span>`:''}${cfgErr('cfg-p'+n)}</div>`;
  return cfgSec('login',L('Вход'),`<form class="cfg-form" id="cfg-pw" novalidate aria-labelledby="cfg-pw-h">
      <h3 id="cfg-pw-h">${L('Сменить пароль')}</h3>
      <input class="cfg-user" type="text" name="username" autocomplete="username" value="${esc(u.email||'')}" readonly tabindex="-1" aria-hidden="true">
      ${f(1,L('Новый пароль'),true,L('Не меньше 8 символов'))}${f(2,L('Повторите пароль'),false,'')}
      <p class="notice err" id="cfg-pw-err" role="alert" hidden>${ic('triangle-alert')}<span></span></p>
      <p class="notice stu" id="cfg-pw-ok" role="status" hidden>${ic('check')}<span></span></p>
      <div><button type="submit" class="btn" id="cfg-go">${L('Сменить пароль')}</button></div>
    </form>`
    +cfgRow(`<b>${L('Выйти')}</b>`,'',`<button type="button" class="btn ghost" data-out>${ic('log-out','s16')}${L('Выйти')}</button>`));
}
function cfgLang(){
  const b=(v,t)=>`<button type="button" data-cfg="lang" data-lang="${v}" lang="${v}" aria-pressed="${L.lang===v}">${ic('check','s16')}${t}</button>`;
  return cfgSec('lang',L('Язык'),`<div class="cfg-seg" role="group" aria-labelledby="cfg-lang-h">${b('ru',L('Русский'))}${b('kk',L('Қазақша'))}</div>
    <p class="mut cfg-note">${L('Страница откроется заново: несохранённое пропадёт.')}</p>`);
}
function cfgHelp(){
  const ext=`<span class="sr">${L(' (откроется в новой вкладке)')}</span>`;
  return cfgSec('help',L('Помощь'),`<div class="row"><a class="btn ghost" href="https://t.me/magnus1910" target="_blank" rel="noopener">${ic('send','s16')}${L('Написать в Telegram')}${ext}</a><a class="btn ghost" href="privacy.html" target="_blank" rel="noopener">${ic('file-text','s16')}${L('Политика конфиденциальности')}${ext}</a></div>`);
}
// Вызывается из cabinet.js (ST.settings и CO.settings)
function settingsView(){
  if(!loaded)return waiting();
  const u=S.user,co=u.role==='company';
  return `<div class="cfg">${cfgProfile(u,co)}${cfgContact(co)}${co?'':cfgInterests()+(prefs&&askChat?cfgAi():'')}${cfgLogin(u)}${cfgLang()}${cfgHelp()}</div>`;
}

// ---------- смена пароля ----------
// Ошибки Supabase разбираем сами: общий разбор fail() (core.js) принял бы «такой же пароль» за «слабый».
function cfgPwErr(e){
  const m=String(e?.message||e||''),c=String(e?.code||''),s=e?.status;
  if(/reauth/i.test(c+m))return {msg:L('Для смены пароля нужен свежий вход. Выйдите, войдите снова и повторите.')};
  if(c==='same_password'||/different from the old|same as the old/i.test(m))return {at:'cfg-p1',msg:L('Новый пароль совпадает со старым')};
  if(c==='weak_password'||/weak|at least \d+ char/i.test(c+m))return {at:'cfg-p1',msg:ERR.password};
  if(c==='over_request_rate_limit'||s===429||/rate limit/i.test(m))return {msg:ERR.rate};
  if(s===0||e instanceof TypeError||/fetch|network|load failed/i.test(m))return {msg:ERR.network};
  if(/session|jwt|not authenticated/i.test(m)||c==='session_not_found'||c==='bad_jwt'||s===401||s===403)return {msg:ERR.auth};
  return {msg:ERR.error};
}
function cfgClear(el){
  (el?[el]:[...$('cfg-pw').querySelectorAll('[aria-invalid]')]).forEach(i=>{
    i.removeAttribute('aria-invalid');
    if('d0' in i.dataset){i.dataset.d0?i.setAttribute('aria-describedby',i.dataset.d0):i.removeAttribute('aria-describedby');delete i.dataset.d0}
  });
  if(!el){$('cfg-pw-err').hidden=true;$('cfg-pw-ok').hidden=true}
}
// Рамка, значок и слово под полем; фокус на первом. Введённое остаётся на месте.
function cfgShow(list){
  list.forEach(({el,msg})=>{
    const e=$(el.id+'-e');
    if(!('d0' in el.dataset))el.dataset.d0=el.getAttribute('aria-describedby')||'';
    el.setAttribute('aria-describedby',[el.dataset.d0,e.id].filter(Boolean).join(' '));
    el.setAttribute('aria-invalid','true');e.querySelector('span').textContent=msg;
  });
  list[0].el.focus();list[0].el.scrollIntoView?.({block:'center'});
}
async function cfgPass(f){
  const go=$('cfg-go');
  if(go.dataset.busy)return; // второе нажатие, пока идёт запрос
  cfgClear();
  const p1=$('cfg-p1'),p2=$('cfg-p2'),bad=[];
  if(!p1.value)bad.push({el:p1,msg:L('Введите новый пароль')});
  else if(p1.value.length<8)bad.push({el:p1,msg:L('Не меньше 8 символов')});
  if(!p2.value)bad.push({el:p2,msg:L('Повторите пароль')});
  else if(p1.value&&p2.value!==p1.value)bad.push({el:p2,msg:L('Пароли не совпадают')});
  if(bad.length)return cfgShow(bad);
  busy(go,true,L('Меняем…'));go.classList.add('is-loading');go.setAttribute('aria-busy','true');
  let err=null;
  try{const {error}=await sb.auth.updateUser({password:p1.value});err=error||null}catch(e){err=e}
  if(!go.isConnected)return; // пока шёл запрос, человека вышли или страницу перерисовали
  busy(go,false);go.classList.remove('is-loading');go.removeAttribute('aria-busy');
  if(err){
    const r=cfgPwErr(err);
    if(r.at&&$(r.at))return cfgShow([{el:$(r.at),msg:r.msg}]);
    const g=$('cfg-pw-err');g.querySelector('span').textContent=r.msg;g.hidden=false;go.focus();return;
  }
  p1.value=p2.value='';p1.type=p2.type='password';
  const eye=$('cfg-eye');eye.textContent=L('Показать');eye.setAttribute('aria-pressed','false');eye.setAttribute('aria-label',L('Показать пароль'));
  f.removeAttribute('data-dirty');
  const ok=$('cfg-pw-ok');ok.querySelector('span').textContent=L('Пароль изменён');ok.hidden=false;
  toast(L('Пароль изменён'));
}
document.addEventListener('submit',e=>{if(e.target.id==='cfg-pw'){e.preventDefault();cfgPass(e.target)}});
// Печатают в поле: его ошибка гасится. Пока в полях что-то есть, форма помечена начатой (form[data-dirty]): экран её не перерисует.
document.addEventListener('input',e=>{
  const t=e.target,f=t.closest?.('#cfg-pw');if(!f)return;
  if(t.getAttribute('aria-invalid'))cfgClear(t);
  $('cfg-pw-err').hidden=$('cfg-pw-ok').hidden=true;
  f.toggleAttribute('data-dirty',!!($('cfg-p1').value||$('cfg-p2').value));
});

// ---------- отзыв согласия на ИИ ----------
async function cfgAiOff(b){
  if(b.dataset.busy)return;
  const e=$('cfg-ai-e');e.hidden=true;busy(b,true,L('Отзываем…'));
  try{await q(sb.rpc('ai_consent',{p_yes:false}))}catch(x){busy(b,false);e.querySelector('span').textContent=errText(x);e.hidden=false;return}
  if(prefs)prefs.ai=false;
  const sec=$('cfg-ai');if(!sec)return;
  const t=document.createElement('template');t.innerHTML=cfgAi();sec.replaceWith(t.content.firstElementChild);
  $('cfg-ai-h').focus();toast(L('ИИ отключён. Отвечайте кнопками или своими словами: ваш текст никуда не уйдёт.'));
}

// ---------- клики: «Показать», язык, выход, отзыв ----------
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-cfg]');if(!b)return;
  const k=b.dataset.cfg;
  if(k==='eye'){
    const show=$('cfg-p1').type==='password';
    $('cfg-p1').type=$('cfg-p2').type=show?'text':'password';
    b.textContent=show?L('Скрыть'):L('Показать');b.setAttribute('aria-pressed',show);b.setAttribute('aria-label',show?L('Скрыть пароль'):L('Показать пароль'));$('cfg-p1').focus();
  }
  else if(k==='lang'){if(b.dataset.lang!==L.lang)$('lng').click()} // прежнее переключение из lang.js: ключ mansap-lang, предупреждение, перезагрузка
  else if(k==='ai-off')cfgAiOff(b);
});
