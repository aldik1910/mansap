// ---------- регистрация и вход ----------
let authMode='signup'; // куда вернуть после входа: backRoute (router.js), полный адрес
let keepEmail='';      // почта, которую оставляем в поле, когда человек вернулся из «Проверьте почту» («Изменить почту»)
const NAME_PH={student:L('Например, Аружан Сапарова'),company:L('Например, кофейня «Уют»')};
// Заголовок и подпись зависят от причины: куда человек шёл, пока его не попросили войти (backRoute).
function authHead(role,up){
  const co=role==='company',v=backRoute?route(backRoute).view:'';
  if(up&&!co&&v==='task')return [L('Создайте аккаунт студента, чтобы сдать решение'),L('После регистрации вы вернётесь к этому заданию.')];
  if(up&&co&&v==='create')return [L('Создайте аккаунт организации, чтобы разместить задание'),L('После регистрации вы продолжите создание задания.')];
  if(!up)return [L('Вход'),backRoute?L('После входа вы вернётесь туда, где были.'):''];
  return [L('Регистрация'),co?'':L('Регистрация бесплатная для школьников и студентов.')];
}
const errB=id=>`<span class="err" id="${id}-e" role="alert">${ic('triangle-alert','s16')}<span></span></span>`;
const fld=(id,lab,inp,hint,wrap)=>`<div class="field"${wrap||''}>${lab}${inp}${hint?`<span class="hint" id="${id}-h">${hint}</span>`:''}${errB(id)}</div>`;
function login(role,mode){
  if(S.user)return accountDlg();
  if($('l-go')?.dataset.busy)return; // запрос идёт: окно не пересобираем
  const email0=$('dlg').open&&$('l-email')?$('l-email').value:keepEmail;keepEmail='';
  if(mode)authMode=mode;
  const co=role==='company',up=authMode==='signup',[title,sub]=authHead(role,up);
  const minor=L(' Мой контакт могут видеть компании, которым я сдаю решения. Если мне нет 18 лет, эти согласия подтверждает родитель или законный представитель.');
  const rl=(v,t)=>`<label data-r="${v}"><input type="radio" name="l-role" value="${v}" ${(v==='company')===co?'checked':''}>${ic('check','s16')}<span>${t}</span></label>`;
  $('dlg-body').innerHTML=`<h2 id="l-h" data-auth-root>${title}</h2>
    <p class="mut" id="l-sub" ${sub?'':'hidden'}>${sub}</p>
    ${up?`<div class="af-role" role="radiogroup" aria-labelledby="l-rl"><span class="af-cap" id="l-rl">${L('Кто вы')}</span>${rl('student',L('Студент'))}${rl('company',L('Организация'))}</div>`:''}
    <form class="af" id="login-form" data-mode="${up?'signup':'signin'}" data-role="${co?'company':'student'}" novalidate>
      ${up?fld('l-n',`<label for="l-n"><span id="l-name">${co?L('Название организации'):L('Имя и фамилия')}</span></label>`,`<input class="input" id="l-n" required maxlength="120" autocomplete="${co?'organization':'name'}" enterkeyhint="next" placeholder="${NAME_PH[co?'company':'student']}">`):''}
      ${fld('l-email',`<label for="l-email">${L('Почта')}</label>`,`<input class="input" id="l-email" type="email" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="next" placeholder="name@mail.kz" value="${esc(email0)}">`)}
      ${up?fld('l-study',`<label for="l-study">${L('Где учитесь')}</label>`,`<input class="input" id="l-study" ${co?'':'required'} maxlength="200" autocomplete="off" enterkeyhint="next" placeholder="${L('Школа, колледж или вуз и курс')}">`,'',` id="l-st1" ${co?'hidden':''}`)
      +fld('l-tg',`<label for="l-tg">${L('Telegram для связи')}</label>`,`<input class="input" id="l-tg" ${co?'':'required'} maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="next" placeholder="@aruzhan" aria-describedby="l-tg-h">`,L('Его увидит только компания, которой вы сдадите решение. Нет Telegram? Укажите телефон.'),` id="l-tg1" ${co?'hidden':''}`):''}
      ${fld('l-pass',`<label for="l-pass">${L('Пароль')}</label>`,`<span class="pw"><input class="input" id="l-pass" type="password" required enterkeyhint="go" ${up?`minlength="8" autocomplete="new-password" aria-describedby="l-pass-h"`:'autocomplete="current-password"'}><button type="button" id="l-eye" aria-controls="l-pass" aria-pressed="false" aria-label="${L('Показать пароль')}">${L('Показать')}</button></span>`,up?L('Не меньше 8 символов'):'')}
      ${up?'':`<a class="af-forgot" href="reset.html">${L('Забыли пароль?')}</a>`}
      ${up?fld('l-consent',`<label class="check af-consent"><input type="checkbox" id="l-consent" required><span>${L('Я соглашаюсь на сбор и обработку моих персональных данных и принимаю')} <a href="privacy.html" target="_blank" rel="noopener">${L('политику конфиденциальности')}</a>.<span id="l-minor" class="af-minor" ${co?'hidden':''}>${minor}</span></span></label>`,'',''):''}
      <div class="af-foot">
        <div class="notice err" id="l-err" role="alert" hidden>${ic('triangle-alert')}<div></div></div>
        <button class="btn wide" type="submit" id="l-go">${up?L('Зарегистрироваться'):L('Войти')}</button>
      </div>
    </form>
    <p class="af-swap"><span class="mut">${up?L('Уже есть аккаунт?'):L('Ещё нет аккаунта?')}</span> <button type="button" class="swap" data-swap="${up?'signin':'signup'}">${up?L('Войти'):L('Зарегистрироваться')}</button></p>`;
  $('dlg').dataset.cur='';$('dlg').dataset.auth='form';$('dlg').setAttribute('aria-labelledby','l-h');
  if(!$('dlg').open)$('dlg').showModal();
  (up?$('l-n'):$('l-email')).focus();
}
// ---------- ошибки у полей (образец: cwShowErr в create.js) ----------
// Рамка, значок и слово под полем; фокус на первом. Введённое остаётся на месте.
function authClear(el){
  (el?[el]:[...$('login-form').querySelectorAll('[aria-invalid]')]).forEach(e=>{
    e.removeAttribute('aria-invalid');
    if('d0' in e.dataset){e.dataset.d0?e.setAttribute('aria-describedby',e.dataset.d0):e.removeAttribute('aria-describedby');delete e.dataset.d0}
  });
}
function authShow(list){
  list.forEach(({el,msg})=>{
    const e=$(el.id+'-e');if(!e)return;
    if(!('d0' in el.dataset))el.dataset.d0=el.getAttribute('aria-describedby')||'';
    el.setAttribute('aria-describedby',[el.dataset.d0,e.id].filter(Boolean).join(' '));
    el.setAttribute('aria-invalid','true');
    e.querySelector('span').textContent=msg;
  });
  list[0].el.focus();list[0].el.scrollIntoView?.({block:'center'});
}
// Проверка полей до отправки, в порядке на экране. Возвращает список полей с ошибкой.
function authCheck(up,co){
  const bad=[],v=id=>$(id).value.trim(),add=(id,msg)=>bad.push({el:$(id),msg});
  if(up&&!v('l-n'))add('l-n',co?L('Введите название организации'):L('Введите имя и фамилию'));
  if(!v('l-email'))add('l-email',L('Введите почту'));
  else if(!$('l-email').validity.valid||!/@[^@\s]+\.[^@\s.]+$/.test(v('l-email')))add('l-email',ERR.email);
  if(up&&!co){
    if(!v('l-study'))add('l-study',L('Укажите, где учитесь'));
    if(normContact($('l-tg').value)===null)add('l-tg',ERR['bad contact']);
  }
  if(!$('l-pass').value)add('l-pass',L('Введите пароль'));
  else if(up&&$('l-pass').value.length<8)add('l-pass',ERR.password);
  if(up&&!$('l-consent').checked)add('l-consent',ERR.consent);
  return bad;
}
// Ответ сервера: понятный текст у своего поля, остальное в общей строке #l-err.
function authFail(e,go){
  const k=e?.message,msg=errText(e),at={exists:'l-email',email:'l-email','invalid login':'l-pass',password:'l-pass'}[k];
  busy(go,false);go.classList.remove('is-loading');go.removeAttribute('aria-busy');
  if(at&&$(at))return authShow([{el:$(at),msg}]);
  const g=$('l-err');g.querySelector('div').textContent=msg;g.hidden=false;go.focus();
}
// Печатают в поле: его ошибка гасится. Выбрана другая роль: ошибки гасятся все.
$('dlg').addEventListener('input',e=>{
  const t=e.target;if(!t.closest?.('#login-form'))return;
  if(t.getAttribute('aria-invalid'))authClear(t);
  if(t.id==='l-email'&&$('l-pass').getAttribute('aria-invalid')&&$('l-pass-e').innerText===ERR['invalid login'])authClear($('l-pass'));
});
$('dlg').addEventListener('change',e=>{
  const t=e.target;if(!t.closest?.('#login-form')&&t.name!=='l-role')return;
  if(t.id==='l-consent')authClear(t);
  if(t.name==='l-role'){ // router.js уже переключил поля; здесь заголовок и ошибки
    authClear();$('l-err').hidden=true;
    const [h,s]=authHead(t.value,true);$('l-h').textContent=h;$('l-sub').textContent=s;$('l-sub').hidden=!s;
  }
});
// Клик мимо окна не стирает начатую форму: закрывает только крестик и Esc
$('dlg').addEventListener('click',e=>{
  if(e.target===$('dlg')&&$('dlg').dataset.auth==='form'&&[...$('dlg').querySelectorAll('#login-form input:not([type=checkbox])')].some(i=>i.value.trim()))e.stopImmediatePropagation();
},true);
// Метка «окно входа» живёт, пока в окне есть наш заголовок
const authOff=()=>{if(!$('dlg-body').querySelector('[data-auth-root]')){delete $('dlg').dataset.auth;$('dlg').removeAttribute('aria-labelledby')}};
new MutationObserver(authOff).observe($('dlg-body'),{childList:true});
$('dlg').addEventListener('close',()=>{delete $('dlg').dataset.auth;$('dlg').removeAttribute('aria-labelledby')});
// ---------- окна «Аккаунт» и «Меню» ----------
// До 1100px язык (#lng) переезжает в окно: тот же узел, на выходе возвращается в шапку (COORDINATION п.2).
const LNG=$('lng'),phone=matchMedia('(max-width:1100px)');
const dock=()=>{const b=$('dlg-body').querySelector('[data-dock]');if(b&&phone.matches)b.append(LNG)};
const undock=()=>{if(LNG.parentNode!==$('tools'))$('tools').append(LNG)};
const dlgRows=a=>`<nav class="dl-list">${a.map(([h,t,i,x])=>`<a class="dl-row" href="${h}" data-close${x||''}>${ic(i)}<span>${t}</span></a>`).join('')}</nav>`;
function openDlg(){$('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();dock()}
function accountDlg(){
  const u=S.user,co=u.role==='company';
  $('dlg-body').innerHTML=`<h2 style="font-size:32px;padding-right:40px">${L('Аккаунт')}</h2>
    <p style="overflow-wrap:anywhere"><b>${esc(u.name)}</b><br><span class="mut">${co?L('Организация'):L('Студент')}${u.email?' · '+esc(u.email):''}</span></p>
    ${dlgRows(co?[['#cabinet/overview',L('Обзор'),'user-round'],['#cabinet/history',L('История'),'clock'],['#cabinet/reviews',L('Отзывы студентам'),'message-square-text'],['#cabinet/settings',L('Настройки'),'settings'],['#home',L('Тарифы'),'banknote',' data-scroll="prices"']]:[['#cabinet/overview',L('Кабинет'),'user-round'],['#cabinet/settings',L('Настройки'),'settings']])}
    <div class="dock" data-dock></div>
    <button type="button" class="btn ghost" id="logout">${ic('log-out')}${L('Выйти')}</button>`;
  openDlg();
}
function menuDlg(){
  $('dlg-body').innerHTML=`<h2 style="font-size:32px;padding-right:40px">${L('Меню')}</h2>
    ${dlgRows([['#tasks',L('Задания'),'search'],['#templates',L('Шаблоны'),'layout-template'],['#home',L('Как это работает'),'circle-help',' data-scroll="how"'],['#home',L('Тарифы'),'banknote',' data-scroll="prices"'],['#home',L('Вопросы'),'info',' data-scroll="faq"']])}
    <div class="dock" data-dock></div>
    <button type="button" class="btn" data-reg>${L('Зарегистрироваться')}</button>`;
  openDlg();
}
// Экран «Проверьте почту»: аккаунт заработает после перехода по ссылке из письма.
// ?lang: письмо придёт на этом языке, и страница по ссылке из него откроется на нём же.
const mailBack=()=>location.origin+location.pathname+'?lang='+L.lang;
function checkMail(email,role,sent){
  $('dlg-body').innerHTML=`<span class="ico lg tone-stu">${ic('send','s24')}</span>
    <h2 id="l-h" data-auth-root tabindex="-1">${L('Проверьте почту')}</h2>
    <p>${sent?L('Мы отправили письмо на'):L('Почта ещё не подтверждена:')} <b style="overflow-wrap:anywhere">${esc(email)}</b>${L('. Откройте ссылку из письма, и аккаунт заработает.')}</p>
    <p class="mut">${L('Письма нет? Загляните в «Спам» и проверьте, нет ли ошибки в адресе.')}</p>
    <p class="notice err" id="m-err" role="alert" hidden>${ic('triangle-alert')}<span></span></p><p class="notice" id="m-ok" role="status" hidden>${ic('check')}<span></span></p>
    <div class="af-mail"><button type="button" class="btn ghost" id="m-again" data-email="${esc(email)}">${L('Отправить ещё раз')}</button><button type="button" class="btn quiet" id="m-edit" data-login="${role==='company'?'company':'student'}" data-back="${esc(backRoute)}">${L('Изменить почту')}</button></div>`;
  keepEmail=email;
  $('dlg').dataset.cur='';$('dlg').dataset.auth='mail';$('dlg').setAttribute('aria-labelledby','l-h');
  if(!$('dlg').open)$('dlg').showModal();
  $('l-h').focus();
}
// Пауза между письмами: после отправки и после ответа «слишком много» кнопка ждёт минуту
let mailT=0;
function mailWait(b,sec){
  clearInterval(mailT);
  const tick=()=>{
    if(!b.isConnected)return clearInterval(mailT);
    if(sec<=0){clearInterval(mailT);b.disabled=false;b.textContent=L('Отправить ещё раз');return}
    b.disabled=true;b.textContent=L`Отправить ещё раз через ${sec} с`;sec--;
  };
  tick();mailT=setInterval(tick,1000);
}
async function mailAgain(b){
  if(b.dataset.busy||b.disabled)return;
  const set=(id,m)=>{$(id).querySelector('span').textContent=m;$(id).hidden=false};
  $('m-err').hidden=$('m-ok').hidden=true;busy(b,true);
  try{
    const {error}=await sb.auth.resend({type:'signup',email:b.dataset.email,options:{emailRedirectTo:mailBack()}});
    if(error)throw fail(error);
    busy(b,false);set('m-ok',L('Письмо отправлено ещё раз'));mailWait(b,60);
  }catch(e){busy(b,false);set('m-err',errText(e));if(e.message==='rate')mailWait(b,60)}
}
// Почта подтверждена, вход уже выполнен: то же, что после обычной регистрации.
function mailConfirmed(){
  const co=S.user.role==='company';let back='';
  try{back=localStorage.getItem('mansap-back')||'';localStorage.removeItem('mansap-back')}catch(e){}
  if(co)notify('new_org',S.user.id);else fav.merge(S.user.id);
  // письма старой версии хранили id задания, новой полный адрес
  goTo((okBack(backOf(back),S.user.role)||(co?'#create':'#tasks')).slice(1));render();
  toast(L('Почта подтверждена. ')+(co?L('Создайте первое задание'):L('Выберите задание в ленте')));
}
async function doAuth(f){
  const go=$('l-go');
  if(go.dataset.busy)return; // второе нажатие, пока идёт запрос
  $('l-err').hidden=true;authClear();
  const up=f.dataset.mode==='signup',role=f.dataset.role,isCo=role==='company';
  const bad=authCheck(up,isCo);
  if(bad.length)return authShow(bad);
  const email=$('l-email').value.trim().toLowerCase(),password=$('l-pass').value;
  busy(go,true,up?L('Регистрируем…'):L('Входим…'));go.classList.add('is-loading');go.setAttribute('aria-busy','true');
  try{
    if(up){
      const tg=isCo?'':normContact($('l-tg').value);
      const {data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:mailBack(),data:{role,lang:L.lang,name:$('l-n').value.trim(),study:isCo?'':$('l-study').value.trim(),...(isCo?{}:{contact:tg}),consent_at:new Date().toISOString(),consent_version:CONSENT_VER}}});
      if(error)throw fail(error);
      // Включено подтверждение почты: входа ещё нет. Для занятой почты Supabase отдаёт пустой список identities.
      if(!data.session){
        if(data.user?.identities&&!data.user.identities.length)throw new Error('exists');
        try{localStorage.setItem('mansap-back',okBack(backRoute,role))}catch(e){}
        return checkMail(email,role,true);
      }
    }else{
      const {error}=await sb.auth.signInWithPassword({email,password});
      if(error){const x=fail(error);if(x.message==='not confirmed')return checkMail(email,f.dataset.role,false);throw x}
    }
    const user=await loadUser((await sb.auth.getSession()).data.session);
    if(!user)throw new Error('error');
    S.user=user;S.subs=[];S.students={};wipe();loaded=false;save();
    if(up&&user.role==='company')notify('new_org',user.id);
    if(user.role==='student')fav.merge(user.id); // избранное гостя вливается в список студента
    const co=S.user.role==='company',back=okBack(backRoute,user.role),task=route(back||'#home').view==='task';
    $('dlg').close();
    // возврат на то место, откуда человек пришёл; иначе стартовый экран роли (UX_FLOW §5)
    location.hash=(back||(co?(up?'#create':'#cabinet/overview'):'#tasks')).slice(1);
    render();
    toast(up?(co?(S.user.approved?L('Готово! Создайте первое задание'):L('Размещение заданий для вашей организации приостановлено')):task?L('Готово! Теперь можно сдать решение'):L('Готово! Выберите задание в ленте')):L('С возвращением, ')+esc(S.user.name));
    await sync(true);
    backRoute='';
  }catch(e){authFail(e,go)}
}
