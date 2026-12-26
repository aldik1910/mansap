// ---------- кто что видит ----------
// Гость видит лендинг и ленту заданий, у студента и организации свои разделы.
const VIEWS=['home','tasks','create','cabinet','portfolio'];
const START={student:'tasks',company:'cabinet'};
const ALLOW={guest:['home','tasks'],student:['home','tasks','portfolio'],company:['home','create','cabinet','portfolio']};
const NEED={portfolio:'student',create:'company',cabinet:'company'};
const MENU={
  guest:[['view','tasks',L('Задания')],['scroll','how',L('Как это работает')],['scroll','tpls',L('Шаблоны')],['scroll','prices',L('Тарифы')],['scroll','faq',L('Вопросы')]],
  student:[['view','tasks',L('Задания')],['view','portfolio',L('Моё портфолио')]],
  company:[['view','create',L('Разместить задание')],['view','cabinet',L('Мои задания')],['view','portfolio',L('Студенты')],['scroll','prices',L('Тарифы')]]
};
// На главной в меню подсвечен раздел, который сейчас на экране.
function spy(){
  const home=$('v-home').classList.contains('on');let cur=null,top=-1e9;const all=document.querySelectorAll('#links [data-scroll]');
  if(home)all.forEach(b=>{const e=$(b.dataset.scroll),y=e?e.getBoundingClientRect().top:1e9;if(y<innerHeight*.4&&y>top&&b.offsetWidth){top=y;cur=b}});
  all.forEach(b=>{if(b.classList.contains('on')!==(b===cur)){b.classList.toggle('on',b===cur);b===cur?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current')}});
}
let spyT=0;addEventListener('scroll',()=>{if(!spyT)spyT=requestAnimationFrame(()=>{spyT=0;spy()})},{passive:true});
const goTo=v=>history.replaceState(null,'',location.pathname+location.search+'#'+v);
function render(){
  const u=S.user,role=u?.role||'guest';
  let view=location.hash.slice(1)||'home',pub=null;
  if(view.startsWith('p/')){pub=view.slice(2);view='portfolio'}
  else if(!VIEWS.includes(view))view='home';
  if(!pub&&!u&&!ALLOW.guest.includes(view)){goTo('home');const need=NEED[view];view='home';setTimeout(()=>login(need,'signup'),0)}
  else if(!pub&&u&&!ALLOW[role].includes(view)){goTo(START[role]);toast(role==='company'?L('Этот раздел для студентов'):L('Этот раздел для организаций'));view=START[role]}
  if(view!=='create'&&(form.id||form.rep))resetForm();
  document.querySelectorAll('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+view));
  $('links').innerHTML=MENU[role].map(([k,t,l])=>k==='view'?`<a href="#${t}" class="${t===view&&!pub?'on':''}"${t===view&&!pub?' aria-current="page"':''}>${l}</a>`:`<button type="button" data-scroll="${t}">${l}</button>`).join('');
  spy();
  $('logo').setAttribute('href','#'+(u?START[role]:'home'));
  $('who').innerHTML=u?'<span>'+esc(u.name+(u.role==='company'?L(' · организация'):L(' · студент')))+'</span>':ic('log-in')+L('<span>Войти</span>');
  $('fab').hidden=!(u?.role==='student'&&prefs&&askChat&&loaded);
  if(pub)return renderPublic(pub);
  ({home:renderHome,tasks:renderFeed,create:renderCreate,cabinet:renderCabinet,portfolio:renderPortfolio})[view]();
  setTimeout(maybeSurvey,0);
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-task],[data-tpl],[data-f],[data-pf],[data-login],[data-reeval],[data-k],[data-r],[data-swap],[data-copy],[data-act],[data-madd],[data-mdel],#logout,#l-eye,#m-again');
  const sc=e.target.closest('[data-prices],[data-scroll]');
  if(sc){e.preventDefault();const id=sc.dataset.scroll||'prices';if(location.hash.slice(1)!=='home'&&location.hash){location.hash='home'}setTimeout(()=>$(id).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),60);return}
  if(!b)return;
  if(b.dataset.task){openTask(b.dataset.task)}
  else if(b.dataset.act)onAct(b);
  else if(b.dataset.madd){const x=$(b.dataset.madd);if(x.children.length>=(+x.dataset.max||5))return toast(L('Больше ссылок добавить нельзя: всего до 5'));x.insertAdjacentHTML('beforeend',matRow());x.lastElementChild.querySelector('input').focus()}
  else if('mdel' in b.dataset){const w=b.closest('.mrow'),x=w.parentNode;w.remove();if(!x.children.length)x.innerHTML=matRow()}
  else if(b.dataset.tpl){selTpl=b.dataset.tpl;if(location.hash!=='#create')location.hash='create';else renderCreate()}
  else if(b.dataset.f){filter=b.dataset.f;renderFeed()}
  else if(b.dataset.pf){pfId=b.dataset.pf;if($('dlg').open)$('dlg').close();if(location.hash!=='#portfolio')location.hash='portfolio';else renderPortfolio();window.scrollTo({top:0})}
  else if(b.dataset.login){backTask=b.dataset.back||'';login(b.dataset.login,'signup')}
  else if(b.dataset.swap){login($('login-form').dataset.role,b.dataset.swap)}
  else if(b.id==='m-again')mailAgain(b);
  else if(b.id==='logout'){await sb.auth.signOut().catch(()=>{});S=blank();wipe();loaded=false;save();$('dlg').close();location.hash='home';render();window.scrollTo({top:0});toast(L('Вы вышли из аккаунта'));sync(true)}
  else if(b.id==='l-eye'){const inp=$('l-pass'),show=inp.type==='password';inp.type=show?'text':'password';b.textContent=show?L('Скрыть'):L('Показать');b.setAttribute('aria-pressed',show);b.setAttribute('aria-label',show?L('Скрыть пароль'):L('Показать пароль'));inp.focus()}
  else if(b.dataset.copy){try{await navigator.clipboard.writeText(b.dataset.copy);toast(L('Ссылка скопирована'))}catch(err){toast(L('Не получилось скопировать. Выделите ссылку и скопируйте вручную'))}}
  else if(b.dataset.reeval){reeval=b.dataset.reeval;renderCabinet()}
  else if(b.dataset.k){b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));['file','link','text'].forEach(k=>$('k-'+k).hidden=k!==b.dataset.k)}
  else if(b.dataset.r){
    const co=b.dataset.r==='company';
    b.parentNode.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});
    $('login-form').dataset.role=b.dataset.r;
    $('l-name').textContent=co?L('Название организации'):L('Имя и фамилия');
    $('l-n').placeholder=NAME_PH[b.dataset.r];$('l-n').autocomplete=co?'organization':'name';
    $('l-st1').hidden=co;$('l-study').required=!co;$('l-tg1').hidden=co;$('l-tg').required=!co;$('l-minor').hidden=co;$('l-err').hidden=true;
  }
});
