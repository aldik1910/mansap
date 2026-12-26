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
      await sync(true);location.hash='cabinet';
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
      reeval=null;await sync(true);
      toast(L`Оценка ${score({c})} / 5 сохранена. Студент получит письмо, работа уже в портфолио <a href="#portfolio" data-pf="${esc(s.stId)}">Открыть</a>`);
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
  let cur='light',token=0;try{const t=localStorage.getItem('mansap-theme');if(t==='dark'||t==='system')cur=t}catch(e){}
  const light=()=>cur==='light'||cur==='system'&&sys.matches;
  const mark=()=>btn.forEach((b,i)=>{const on=b.dataset.themeSet===cur;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;if(on)box.style.setProperty('--n',i)});
  const paint=()=>{R.classList.toggle('light',light());document.querySelector('meta[name=theme-color]').content=getComputedStyle(R).getPropertyValue('--bg').trim()};
  function change(from){
    if(light()===R.classList.contains('light')||!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){mark();paint();return}
    const id=++token,r=from.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,max=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    R.classList.add('theming');
    const vt=document.startViewTransition(()=>{mark();paint()});
    vt.ready.then(()=>R.animate({clipPath:[`circle(0px at ${x}px ${y}px)`,`circle(${max}px at ${x}px ${y}px)`]},{duration:700,easing:'ease-in-out',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
    vt.finished.finally(()=>{if(id===token)R.classList.remove('theming')});
  }
  const pick=b=>{if(b.dataset.themeSet===cur)return;cur=b.dataset.themeSet;try{localStorage.setItem('mansap-theme',cur)}catch(e){}change(b)};
  // пока идёт анимация, браузер отдаёт клики всей странице, поэтому кнопку ищем по координатам
  document.addEventListener('click',e=>{const b=e.target===R?btn.find(b=>{const r=b.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom}):e.target.closest?.('#tt button');if(b)pick(b)});
  box.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();const b=btn[(btn.indexOf(document.activeElement)+d+btn.length)%btn.length];b.focus();pick(b)});
  sys.addEventListener('change',()=>{if(cur==='system')change(btn[0])});
  mark();paint();
})();
$('who').addEventListener('click',()=>login(S.user?.role||'student','signin'));
try{if(!localStorage.getItem('mansap-cookies'))$('cookie').hidden=false}catch(e){$('cookie').hidden=false}
$('cookie-ok').addEventListener('click',()=>{$('cookie').hidden=true;try{localStorage.setItem('mansap-cookies','1')}catch(e){}});
$('dlg').addEventListener('close',()=>{backTask='';askNow=null});
$('dlg').addEventListener('change',e=>{if(e.target.id==='a-minor')$('a-parent').hidden=!e.target.checked});
$('dlg-x').addEventListener('click',()=>$('dlg').close());
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();$('main').focus();$('main').scrollIntoView()});
window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0})});
// Свежие данные: при открытии страницы и при возвращении на вкладку.
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
if(badLink){goTo('home');toast(L('Ссылка из письма устарела или уже использована. Попробуйте войти: если почта не подтверждена, там можно запросить новое письмо'))}
render();
sync(true).then(()=>{if(fromMail&&S.user)mailConfirmed()});
askChat=window.mansapChat?.({$,sb,q,ic,esc,ask,ints,live,tplOf,sync,toast,errText,saveSurvey,askInterests,aiPing,SURVEY,DG,DIR,INTL,INTS,OWN,MAIL_URL,st:()=>({S,prefs,contact,dbDirs})});
career=window.mansapCareer?.({$,ic,esc,ask,q,sb,ints,live,tplOf,score,fit,rwText,fdate,sync,toast,errText,EXAMPLES,DIR,INTL,st:()=>({S,prefs})});
team=window.mansapTeam?.({$,ic,esc,ask,q,sb,ints,plural,tplOf,rwText,fdate,todayKZ,dirPill,actBtn,subBlock,outcomeNote,contactLink,askContact,matRow,readMats,sync,toast,errText,notify,busy,aiPing,junk,late,RWI,DG,DIR,INTL,OWN,MAIL_URL,ERR,st:()=>({S,contact,dbDirs,teams,loaded,form})});
