// ---------- регистрация и вход ----------
let authMode='signup'; // куда вернуть после входа: backRoute (router.js), полный адрес
const NAME_PH={student:L('Например, Аружан Сапарова'),company:L('Например, кофейня «Уют»')};
function login(role,mode){
  if(S.user)return accountDlg();
  if(mode)authMode=mode;
  const co=role==='company',up=authMode==='signup';
  const minor=L(' Мой контакт могут видеть компании, которым я сдаю решения. Если мне нет 18 лет, эти согласия подтверждает родитель или законный представитель.');
  $('dlg-body').innerHTML=`<h2 style="font-size:32px;padding-right:40px">${up?L('Регистрация'):L('Вход')}</h2>
    ${L`
    ${up?L`<div class="seg" id="role" aria-label="Кто вы"><button type="button" class="${co?'':'on'}" aria-pressed="${!co}" data-r="student">Студент</button><button type="button" class="${co?'on':''}" aria-pressed="${co}" data-r="company">Организация</button></div>`:''}
    <form class="form" id="login-form" data-mode="${up?'signup':'signin'}" data-role="${co?'company':'student'}">
      ${up?`<label><span id="l-name">${co?L('Название организации'):L('Имя и фамилия')}</span><input id="l-n" required maxlength="120" autocomplete="${co?'organization':'name'}" placeholder="${NAME_PH[co?'company':'student']}"></label>`:''}
      <label>Почта<input id="l-email" type="email" required autocomplete="email" inputmode="email" placeholder="name@mail.kz"></label>
      ${up?L`<label id="l-st1" ${co?'hidden':''}>Где учитесь<input id="l-study" ${co?'':'required'} maxlength="200" placeholder="Школа, колледж или вуз и курс"></label>
      <label id="l-tg1" ${co?'hidden':''}>Telegram для связи<input id="l-tg" ${co?'':'required'} maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@aruzhan"><span class="mut" style="font-size:15px;font-weight:400">Его увидит только компания, которой вы сдадите решение. Нет Telegram? Укажите телефон.</span></label>`:''}
      <label>Пароль<span class="pw"><input id="l-pass" type="password" required ${up?L('minlength="8" autocomplete="new-password" placeholder="Не меньше 8 символов"'):'autocomplete="current-password"'}><button type="button" id="l-eye" aria-controls="l-pass" aria-pressed="false" aria-label="Показать пароль">Показать</button></span></label>
      ${up?L`<div class="checks consent"><label><input type="checkbox" id="l-consent" required><span>Я соглашаюсь на сбор и обработку моих персональных данных и принимаю <a href="privacy.html" target="_blank" rel="noopener">политику конфиденциальности</a>.<span id="l-minor" ${co?'hidden':''}>${minor}</span></span></label></div>`:''}
      <p class="err" id="l-err" role="alert" hidden></p>
      <button class="btn" type="submit" id="l-go">${up?L('Зарегистрироваться'):L('Войти')}</button>
      ${up?'':L('<a class="mut" href="reset.html" style="justify-self:start">Забыли пароль?</a>')}
    </form>
    <p class="mut" style="margin:0">${up?L('Уже есть аккаунт?'):L('Ещё нет аккаунта?')} <button type="button" class="swap" data-swap="${up?'signin':'signup'}">${up?L('Войти'):L('Зарегистрироваться')}</button></p>`}`;
  $('dlg').dataset.cur='';
  if(!$('dlg').open)$('dlg').showModal();
  (up?$('l-n'):$('l-email')).focus();
}
// ---------- окна «Аккаунт» и «Меню» ----------
// До 1100px тема (#tt) и язык (#lng) переезжают в окно: те же узлы, на выходе возвращаются в шапку (COORDINATION п.2).
const TT=$('tt'),LNG=$('lng'),phone=matchMedia('(max-width:1100px)');
const dock=()=>{const b=$('dlg-body').querySelector('[data-dock]');if(b&&phone.matches)b.append(TT,LNG)};
const undock=()=>{if(TT.parentNode!==$('tools'))$('tools').append(TT,LNG)};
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
  $('dlg-body').innerHTML=L`<span class="ico lg tone-stu">${ic('send','s24')}</span>
    <h2 style="font-size:32px;padding-right:40px">Проверьте почту</h2>
    <p>${sent?L('Мы отправили письмо на'):L('Почта ещё не подтверждена:')} <b style="overflow-wrap:anywhere">${esc(email)}</b>. Откройте ссылку из письма, и аккаунт заработает.</p>
    <p class="mut">Письма нет? Загляните в «Спам» и проверьте, нет ли ошибки в адресе.</p>
    <p class="err" id="m-err" role="alert" hidden></p><p class="mut" id="m-ok" role="status" hidden></p>
    <div class="row"><button type="button" class="btn" id="m-again" data-email="${esc(email)}">Отправить ещё раз</button><button type="button" class="btn ghost" data-login="${role==='company'?'company':'student'}" data-back="${esc(backRoute)}">Изменить почту</button></div>`;
  $('dlg').dataset.cur='';
  if(!$('dlg').open)$('dlg').showModal();
  $('m-again').focus();
}
async function mailAgain(b){
  $('m-err').hidden=$('m-ok').hidden=true;busy(b,true);
  try{
    const {error}=await sb.auth.resend({type:'signup',email:b.dataset.email,options:{emailRedirectTo:mailBack()}});
    if(error)throw fail(error);
    $('m-ok').textContent=L('Письмо отправлено ещё раз');$('m-ok').hidden=false;
  }catch(e){$('m-err').textContent=errText(e);$('m-err').hidden=false}
  busy(b,false);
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
  const err=$('l-err'),go=$('l-go'),show=m=>{err.textContent=m;err.hidden=false};
  err.hidden=true;
  const email=$('l-email').value.trim().toLowerCase(),password=$('l-pass').value;
  const up=f.dataset.mode==='signup';
  busy(go,true,up?L('Регистрируем…'):L('Входим…'));
  try{
    if(up){
      const role=f.dataset.role,co=role==='company';
      if(!$('l-consent').checked){busy(go,false);return show(ERR.consent)}
      if(password.length<8){busy(go,false);return show(ERR.password)}
      const tg=co?'':normContact($('l-tg').value);
      if(tg===null){busy(go,false);$('l-tg').focus();return show(ERR['bad contact'])}
      const {data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:mailBack(),data:{role,lang:L.lang,name:$('l-n').value.trim(),study:co?'':$('l-study').value.trim(),...(co?{}:{contact:tg}),consent_at:new Date().toISOString(),consent_version:CONSENT_VER}}});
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
  }catch(e){show(errText(e));busy(go,false)}
}
