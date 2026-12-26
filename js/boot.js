document.addEventListener('submit',async e=>{
  const f=e.target;e.preventDefault();
  if(f.id==='sub-form')submitSolution(f);
  else if(f.id==='login-form')doAuth(f);
  else if(f.id==='ask-form')runAsk(f);
  else if(f.id==='c-form'){
    if(S.user?.role!=='company')return login('company','signup');
    const own=selTpl==='own',T=tpl(selTpl),rw=$('c-rw').value,go=$('c-go'),crit=critList();
    const title=own?$('c-name').value.trim():T.title,res=$('c-res').value.trim();
    if(own&&(!title||!res))return toast(ERR['bad data']);
    if(own&&(crit.length<2||crit.length>8)){$('c-crit').focus();return toast(L('В чек-листе должно быть от 2 до 8 пунктов, каждый с новой строки'))}
    if(own&&crit.some(c=>c.length>200)){$('c-crit').focus();return toast(L('Пункт чек-листа длиннее 200 символов. Сократите его'))}
    // Замечания не запрещают публикацию: второе нажатие проходит.
    const bad=showLint().filter(x=>x.bad).map(x=>x.t).join();
    if(bad&&bad!==lintOk){lintOk=bad;$('c-lint').scrollIntoView({block:'center'});return toast(L('Посмотрите замечания к заданию. Если всё верно, нажмите кнопку ещё раз'))}
    busy(go,true,form.id?L('Сохраняем…'):L('Публикуем…'));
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
      busy(go,false);resetForm();
      await sync(true);location.hash='cabinet/tasks';
      toast(done.review==='pending'?L('Задание «')+esc(title)+L('» на проверке. Мы пришлём письмо с решением'):id?L('Изменения сохранены'):L('Задание «')+esc(title)+L('» опубликовано в ленте'));
    }catch(err){toast(errText(err));busy(go,false)}
  }
  else if(f.dataset.eval){
    const s=S.subs.find(x=>x.id===f.dataset.eval),t=S.tasks.find(x=>x.id===s.task),T=tplOf(t);
    const c=T.checks.map((_,i)=>f.elements['c'+i].checked?1:0),txt=f.elements.txt.value.trim();
    const go=f.querySelector('[type=submit]');busy(go,true,L('Сохраняем…'));
    try{
      if(!txt)throw new Error('bad data');
      const r=await q(sb.from('submissions').update({checks:c,feedback:txt}).eq('id',s.id).select('id'),'eval');
      if(!r.length)throw new Error('not allowed');
      notify('evaluated',s.id);
      reeval=null;f.removeAttribute('data-dirty');await sync(true);
      toast(L`Оценка ${score({c})} / 5 сохранена. Студент получит письмо, работа уже в портфолио <a href="#cabinet/students" data-pf="${esc(s.stId)}">Открыть</a>`);
    }catch(err){toast(errText(err));busy(go,false)}
  }
});

$('c-crit').addEventListener('input',critShow);
$('c-form').addEventListener('input',()=>{clearTimeout(lintT);lintT=setTimeout(showLint,500)});
$('c-dir').addEventListener('change',ownHints);
$('c-lint').addEventListener('click',e=>{const b=e.target.closest('[data-lf]');if(b)$(b.dataset.lf).focus()});
$('c-nomat').addEventListener('change',()=>{$('c-mats').hidden=$('c-mats').disabled=$('c-nomat').checked});
setMats(null);
$('c-rw').addEventListener('change',()=>{$('c-amt-l').style.display=$('c-rw').value==='money'?'':'none'});
// ---------- тема: система / светлая / тёмная ----------
(()=>{
  const R=document.documentElement,box=$('tt'),btn=[...box.querySelectorAll('button')],sys=matchMedia('(prefers-color-scheme: light)');
  let cur='light';try{const t=localStorage.getItem('mansap-theme');if(t==='dark'||t==='system')cur=t}catch(e){}
  const light=()=>cur==='light'||cur==='system'&&sys.matches;
  const mark=()=>btn.forEach((b,i)=>{const on=b.dataset.themeSet===cur;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;if(on)box.style.setProperty('--n',i)});
  const paint=()=>{R.classList.toggle('light',light());document.querySelector('meta[name=theme-color]').content=getComputedStyle(R).getPropertyValue('--bg').trim()};
  // Тема меняется сразу, без раскрытия кругом (D8). Узел #tt может сидеть в шапке или в окне: слушаем весь документ.
  const change=()=>{mark();paint()};
  const pick=b=>{if(b.dataset.themeSet===cur)return;cur=b.dataset.themeSet;try{localStorage.setItem('mansap-theme',cur)}catch(e){}change()};
  document.addEventListener('click',e=>{const b=e.target.closest?.('#tt button');if(b)pick(b)});
  box.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();const b=btn[(btn.indexOf(document.activeElement)+d+btn.length)%btn.length];b.focus();pick(b)});
  sys.addEventListener('change',()=>{if(cur==='system')change()});
  mark();paint();
})();
// «Войти» у гостя возвращает на этот же экран, у вошедшего окно «Аккаунт». «Меню» только у гостя на телефоне.
$('who').addEventListener('click',()=>{if(S.user)return accountDlg();backRoute=curBack();login('student','signin')});
$('reg').addEventListener('click',()=>{backRoute=curBack();login('student','signup')});
$('menu-btn').addEventListener('click',menuDlg);
// Помощник стоит выше плашки cookies
const lift=()=>{const c=$('cookie');document.body.style.setProperty('--lift',!c||c.hidden?'0px':c.offsetHeight+8+'px')};
addEventListener('resize',lift);
try{if(!localStorage.getItem('mansap-cookies'))$('cookie').hidden=false}catch(e){$('cookie').hidden=false}
$('cookie-ok').addEventListener('click',()=>{$('cookie').hidden=true;lift();try{localStorage.setItem('mansap-cookies','1')}catch(e){}});
lift();
$('dlg').addEventListener('close',()=>{backRoute='';askNow=null;undock()});
// тема и язык возвращаются в шапку, если окно с ними заменили другим содержимым или экран стал широким
new MutationObserver(()=>{if(!$('dlg-body').contains(TT))undock()}).observe($('dlg-body'),{childList:true});
phone.addEventListener('change',()=>{if(!phone.matches)undock();else if($('dlg').open)dock()});
// Правило form[data-dirty] (D2, E1): метка появляется при первом вводе в форму оценки или решения, снимается успешной отправкой.
for(const t of ['input','change'])document.addEventListener(t,e=>{const f=e.target.closest?.('form[data-eval],#sub-form');if(f)f.setAttribute('data-dirty','')});
// Открытая клавиатура: нижняя панель и помощник не мешают (COORDINATION п.1)
if(window.visualViewport){const kb=()=>document.body.classList.toggle('kb',visualViewport.height<innerHeight*.75&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName));visualViewport.addEventListener('resize',kb);document.addEventListener('focusout',()=>setTimeout(kb,100))}

$('dlg').addEventListener('change',e=>{if(e.target.id==='a-minor')$('a-parent').hidden=!e.target.checked});
$('dlg-x').addEventListener('click',()=>$('dlg').close());
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();$('main').focus();$('main').scrollIntoView()});
// Переходы по адресам: начатая форма спрашивает «Уйти или остаться» (leaveGuard, core.js); лента помнит прокрутку и возвращает её,
// когда человек вернулся из задания. Остальные экраны открываются сверху.
history.scrollRestoration='manual';
let feedY=null;
const hashRoute=u=>route(String(u).includes('#')?String(u).slice(String(u).indexOf('#')):'');
// Номер записи в истории (history.state.i): по нему видно, куда пошёл человек, и отмена ухода возвращает ровно одну запись, без лишних шагов «Назад».
let hIdx=history.state?.i??0,undo=false;history.replaceState({...history.state,i:hIdx},'');
window.addEventListener('hashchange',e=>{
  if(undo){undo=false;return}// это возврат на запись, с которой человек хотел уйти
  const from=hashRoute(e.oldURL),to=route(),si=history.state?.i,same=hashOf(from)===hashOf(to);
  if(!same&&dirtyForm()){
    const tgt=location.hash,back=si==null?-1:hIdx-si;
    if(back){undo=true;history.go(back)}
    return leaveGuard(()=>{if(si==null)location.hash=tgt;else history.go(-back)});
  }
  hIdx=si??hIdx+1;history.replaceState({...history.state,i:hIdx},'');
  if(from.view==='tasks')feedY=window.scrollY;
  render();
  if(!same)window.scrollTo(0,from.view==='task'&&to.view==='tasks'&&feedY!=null?feedY:0);
});
// Свежие данные: при открытии страницы и при возвращении на вкладку.
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
if(badLink){goTo('home');toast(L('Ссылка из письма устарела или уже использована. Попробуйте войти: если почта не подтверждена, там можно запросить новое письмо'))}
render();
sync(true).then(()=>{if(fromMail&&S.user)mailConfirmed()});
askChat=window.mansapChat?.({$,sb,q,ic,esc,ask,ints,live,tplOf,sync,toast,errText,saveSurvey,askInterests,aiPing,SURVEY,DG,DIR,INTL,INTS,OWN,MAIL_URL,st:()=>({S,prefs,contact,dbDirs})});
career=window.mansapCareer?.({$,ic,esc,ask,q,sb,ints,live,tplOf,score,fit,rwText,fdate,sync,toast,errText,EXAMPLES,DIR,INTL,st:()=>({S,prefs})});
team=window.mansapTeam?.({$,ic,esc,ask,q,sb,ints,plural,tplOf,rwText,fdate,todayKZ,dirPill,actBtn,subBlock,outcomeNote,contactLink,askContact,matRow,readMats,sync,toast,errText,notify,busy,aiPing,junk,late,RWI,DG,DIR,INTL,OWN,MAIL_URL,ERR,st:()=>({S,contact,dbDirs,teams,loaded,form})});
