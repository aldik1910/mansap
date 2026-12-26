// ---------- страница задания #task/<id> (PAGE_STRUCTURE §3) ----------
const findTask=id=>S.tasks.find(x=>x.id===id)||EXAMPLES.find(x=>x.id===id);
const plainText=h=>{const a=document.createElement('textarea');a.innerHTML=h;return a.value};
const taskName=id=>{const t=findTask(id);return t?plainText(tplOf(t).title):L('Задание')};
// Адреса не ломаем: openTask(id) остаётся, но теперь меняет хеш. Роль чужого командного проекта открывается окном проекта.
function openTask(id){
  const t=findTask(id);if(!t)return;
  const u=S.user,mine=u?.role==='student'&&S.subs.find(s=>s.task===id&&s.stId===u.id);
  if(t.proj&&!mine&&!team?.can(t))return team?.open(t.proj);
  const r=route();
  if(r.view==='task'&&r.id===id)return renderTask();
  location.hash='task/'+id;
}
// Состояние задания словарём статусов (PAGE_STRUCTURE §0): всегда иконка и слово, цвет не единственный признак.
function taskStatus(t,mine,own){
  const P=(l,i,c)=>({l,i,c:c||''}),w=mine?.ev;
  if(t.ex)return P(L('Пример'),'info');
  if(own&&t.rev==='pending')return P(L('На проверке'),'clock','tone-biz');
  if(own&&t.rev==='rejected')return P(L('Отклонено'),'x','danger');
  if(mine){
    if(w?.win)return t.proj?P(L('Принято'),'check','tone-stu'):P(L('Победитель'),'trophy','tone-biz');
    if(w&&t.out==='winner')return P(L('Выбран другой победитель'),'flag');
    if(t.out==='none')return P(L('Завершено без победителя'),'flag');
    return w?P(L('Оценено'),'check','tone-stu'):P(L('Ждёт оценки'),'clock','tone-stu');
  }
  if(t.out==='none')return P(L('Завершено без победителя'),'flag');
  if(t.out==='winner')return P(L('Завершено, победитель выбран'),'trophy');
  if(t.shut)return P(L('Приём закрыт'),'x');
  if(t.closed)return P(L('Срок прошёл ')+fdate(t.dl),'triangle-alert','danger');
  return P(L('Приём до ')+fdate(t.dl),'clock','tone-stu');
}
const taskPill=s=>`<span class="pill ${s.c}">${ic(s.i,'s16')}${s.l}</span>`;
const taskNote=(tone,icon,title,html)=>`<div class="notice ${tone}" role="status">${ic(icon)}<div><b>${title}</b>${html||''}</div></div>`;
// Одна главная кнопка для боковой панели и нижней полосы: {link|login|go, label}. cls: «btn wide» или «btn».
const taskMainBtn=(m,cls)=>!m?'':m.href?`<a class="${cls}" href="${m.href}">${m.label}</a>`:m.login?`<button type="button" class="${cls}" data-login="student" data-back="${esc(m.id)}">${m.label}</button>`:`<button type="button" class="${cls}" data-tk="go" data-state="${m.state}">${m.label}</button>`;
// Закреплённая полоса действия (.abar): одна на экран. id и подпись у каждого экрана свои (задание: t-abar, мастер: c-abar).
function abarSet(id,label,html){
  let a=$(id);
  if(!html){a?.remove();return}
  if(!a){a=document.createElement('div');a.id=id;a.className='abar';a.setAttribute('role','region');a.setAttribute('aria-label',label);document.body.insertBefore(a,$('fab'))}
  put(a,html);
}
const taskAbar=html=>abarSet('t-abar',L('Действия с заданием'),html);
// Загрузка и «не найдено»: страница без боковой панели и без нижней полосы.
const taskPlain=h=>{put($('t-body'),h);put($('t-note'),'');put($('t-act'),'');put($('t-rules'),'');put($('t-side'),'');put($('t-more'),'');taskAbar('')};
const taskSkel=()=>`<h1 class="sr">${L('Задание')}</h1><div class="load" aria-busy="true"><span class="sr" role="status">${L('Загружаем задания…')}</span><span class="sk t"></span><div class="card task" aria-hidden="true"><span class="sk"></span><span class="sk"></span><span class="sk b"></span></div><div class="card task" aria-hidden="true"><span class="sk"></span><span class="sk"></span></div></div>`;

// Заголовок и описание задания. Один вид для страницы и предпросмотра мастера (PAGE_STRUCTURE §5): o.head тег заголовка, o.all чек-лист без сворачивания.
const taskDays=t=>!t.ex&&!t.closed&&t.dl?mkDays(t.dl):NaN;
const taskSum=(t,n)=>[rwText(t),t.ex?L('Пример'):t.closed?L('Завершено'):L('до ')+fdate(t.dl),t.ex?L('для примера'):n+' '+plural(n,L('решение'),L('решения'),L('решений'))].join(' · ');
function taskBodyHtml(t,T,st,n,o={}){
  const chk=T.checks,hd=`<${o.head||'h1'}>${T.title}</${o.head||'h1'}>`;
  return L`<div class="tp-top"><span class="tile tone-${DIR[T.dir].c}">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}${taskPill(st)}${t.proj?`<span class="pill tone-stu">${ic('users','s16')}${L('Команда')}</span>`:''}</div>
    <div>${hd}<p class="tp-co">${t.at?L`${esc(t.co)} · опубликовано ${fdate(t.at)}`:esc(t.co)}</p></div>
    <p class="tp-sum">${esc(taskSum(t,n))}</p>
    <section class="tp-sec"><h2>О бизнесе и задаче</h2><p class="tp-about">${esc(t.about)}</p></section>
    <section class="tp-sec"><h2>Что нужно получить</h2><p>${T.res}</p></section>
    <section class="tp-sec"><h2>Как оценят</h2><ol class="tp-checks${o.all?' all':''}">${chk.map((c,i)=>`<li><span class="num" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span>${c}</span></li>`).join('')}</ol>${chk.length>3&&!o.all?`<button type="button" class="btn quiet sm tp-more" data-tk="checks" aria-expanded="false">${L('Показать все')}</button>`:''}</section>
    ${t.mat?L`<section class="tp-sec"><h2>Материалы</h2>${t.mat.length?matList(t.mat):L('<p class="mut">Дополнительных материалов нет, всё нужное в описании.</p>')}</section>`:''}`;
}
const taskRulesHtml=t=>t.proj?'':L`<div class="notice stu">${ic('info')}<div><b>Правила</b><p>Работа остаётся у автора. Права на решение победителя переходят компании после выдачи награды. Файл откроет любой, у кого есть ссылка, не добавляйте личные документы.</p></div></div>`;
// Награда, срок, число решений и статус. btns: кнопки действий (на странице), в предпросмотре пусто.
function taskSideHtml(t,T,st,n,btns=''){
  const chk=T.checks,days=taskDays(t),rw=`<span class="rew">${ic(RWI[t.rw]||RWI.review,'s24')}${rwText(t)}</span>`;
  const rows=[
    t.ex?'':[L('Срок'),esc(t.closed?L('Завершено'):L('до ')+fdate(t.dl)+(days>=0?', '+days+' '+plural(days,L('день'),L('дня'),L('дней')):''))],
    [L('Решений'),t.ex?L('для примера'):String(n)],
    t.by&&!t.out&&!t.ex?[L('Итог'),L('до ')+fdate(t.by)]:'',
    [L('Пунктов проверки'),`${homeProof(0,chk.length,homePts(chk.length))}<span class="proof-cap">${chk.length}</span>`],
    [L('Статус'),taskPill(st)]
  ].filter(Boolean);
  return `<div class="tp-rewbox tone-biz"><span class="eyebrow">${t.proj?L('Награда за вашу часть'):L('Награда победителю')}</span>${rw}<span class="tp-rwn">${t.proj?L('когда компания примет работу'):L('все участники получают отзыв, невыбранные работы остаются у авторов')}</span></div>
    <dl>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${btns}`;
}

let armedFor='';// задание, в форме которого человек уже начал: главная кнопка остаётся «Отправить до …», даже если форму перерисовали
function renderTask(){
  const id=route().id,t=findTask(id),u=S.user,box=$('task-page');
  $('t-back').innerHTML=ic('arrow-left','s16')+(u?.role==='company'?L('К моим заданиям'):L('К ленте заданий'));
  $('t-back').setAttribute('href',u?.role==='company'?'#cabinet/tasks':'#tasks');
  if(box.dataset.id!==id){box.querySelectorAll('[data-dirty]').forEach(f=>f.removeAttribute('data-dirty'));box.dataset.id=id;armedFor='';$('t-note').innerHTML=$('t-act').innerHTML=''}
  if(!t||t.proj&&!loaded)return taskPlain(!loaded?(loadErr?`<h1 class="sr">${L('Задание')}</h1>${waiting()}`:slowBox()+taskSkel()):`<h1 class="sr">${L('Задание')}</h1>`+empty('search',L('Задание не найдено'),L('Возможно, его удалили или ссылка неверна.'),'<a class="btn ghost sm" href="#tasks">'+ic('arrow-left','s16')+L('К заданиям')+'</a>'));
  const mine=u?.role==='student'&&S.subs.find(s=>s.task===id&&s.stId===u.id)||null;
  // Роль в команде: сдаёт участник, остальным показываем весь проект.
  if(t.proj&&!mine&&!team?.can(t)){goTo('tasks');render();return team?.open(t.proj)}
  const T=tplOf(t),own=u?.role==='company'&&t.coId===u.id&&!t.ex,st=taskStatus(t,mine,own),n=t.n??subsOf(t.id).length;
  const open=!t.closed&&!t.out&&!t.ex&&(t.rev||'approved')==='approved';
  const form0=$('sub-form'),armed=!!form0&&(form0.hasAttribute('data-dirty')||armedFor===id);
  let act='',main=null;
  if(t.ex){
    act=L`<div class="sub"><b>Это пример задания</b><p class="mut">Так будут выглядеть задания от организаций. Решение по примеру сдать нельзя.</p>${u?'':L('<button class="btn" data-login="student" style="justify-self:start">Зарегистрироваться и ждать заданий</button>')}</div>`;
    main=u?u.role==='company'?{href:'#templates',label:L('Шаблоны')}:{href:'#tasks',label:L('Найти задание')}:{login:1,id:t.id,label:L('Зарегистрироваться')};
  }else if(mine){
    const w=mine.ev;
    act=L`<div class="sub"><b>Ваше решение отправлено</b>${subContent(mine)}<span class="mut">${w?L('Оценка: ')+score(w)+L(' / 5 · отзыв в портфолио'):L('Ждёт оценки организации')}</span>${w?`<p class="quote">«${esc(w.txt)}»</p>`:''}</div>`
      +(w?.win?taskNote('biz','trophy',t.proj?L('Вашу работу приняли'):L('Вы победили в задании'),`<p>${L('Награда и контакт компании в кабинете.')}</p><a class="btn sm" href="#cabinet/overview">${L('Открыть награду')}</a>`):'')
      +(w&&!w.win&&t.out==='winner'?taskNote('','flag',L('Выбран другой победитель'),`<p class="mut">${L('Ваша оценка и отзыв остались в портфолио.')}</p>`):'')
      +(t.out==='none'?`<div class="sub">${outcomeNote(t)}</div>`:'')
      +`<a class="btn ghost sm" href="#cabinet/portfolio" style="justify-self:start">${L('Моё портфолио')}</a>`;
    main=w?.win?{href:'#cabinet/overview',label:L('Открыть награду')}:{href:'#cabinet/portfolio',label:L('Моё портфолио')};
  }else if(own){
    const acts=!t.shut&&t.rev==='approved'?(n?actBtn('mats',t.id,L('Дополнить материалы'),'plus'):actBtn('edit',t.id,L('Изменить'),'pencil-line')):'';
    act=taskNote('biz','briefcase',L('Это ваше задание'),`<p class="mut">${t.rev==='pending'?L('Студенты его пока не видят. Когда проверим, придёт письмо.'):t.rev==='rejected'?esc(t.note||''):''}</p><div class="row">${acts}</div>`)
      +(t.closed||t.out?`<div class="sub">${t.out?outcomeNote(t)||`<b>${L('Победитель выбран')}</b>`:`<b>${L('Задание завершено')}</b>`}</div>`:'');
    main={href:'#review/'+esc(t.id),label:L('Открыть решения')};
  }else if(u?.role==='company'){
    act=L('<div class="sub"><p>Вы вошли как организация. Решения сдают студенты.</p></div>');
  }else if(!open){
    // приём не идёт: итог, закрыто компанией или срок прошёл (гостю и студенту одинаково)
    act=t.out?`<div class="sub"><b>${L('Задание завершено')}</b>${t.out==='none'?outcomeNote(t):`<p class="mut">${L('Победитель выбран')}</p>`}</div>`:taskNote('',t.shut?'x':'triangle-alert',st.l,`<p class="mut">${L('Задание больше не принимает решения.')}</p>`);
    main={href:'#tasks',label:L('Найти задание')};
  }else if(u?.role==='student'){
    const hint=(a,b)=>`<span class="hint" id="${a}-h">${L(b)}</span><span class="err" id="${a}-e" role="alert">${ic('triangle-alert','s16')}<span></span></span>`;
    act=L`<form class="form" id="sub-form" novalidate>
    <h2>Сдать решение</h2>
    <div class="seg" id="kind" role="group" aria-label="Способ сдачи"><button type="button" class="on" data-k="file" aria-pressed="true">Файл</button><button type="button" data-k="link" aria-pressed="false">Ссылка</button><button type="button" data-k="text" aria-pressed="false">Текст</button></div>
    <div class="field" id="k-file"><label for="s-file">Файл с работой</label><input id="s-file" type="file" accept="${Object.keys(FILES).map(x=>'.'+x).join(',')}" aria-describedby="s-file-h s-file-e">${hint('s-file','PDF, Word, Excel, PowerPoint, PNG, JPG или WebP до 10 МБ. Файл откроет любой, у кого есть ссылка на него, поэтому не добавляйте личные документы.')}</div>
    <div class="field" id="k-link" hidden><label for="s-link">Ссылка на работу</label><input id="s-link" type="url" placeholder="https://" aria-describedby="s-link-h s-link-e">${hint('s-link','Для Google Диска, Canva, Figma или сайта. Откройте доступ по ссылке. Несколько файлов удобнее сложить в папку на Диске.')}</div>
    <div class="field" id="k-text" hidden><label for="s-text">Текст решения</label><textarea id="s-text" maxlength="5000" placeholder="Вставьте тексты или опишите решение" aria-describedby="s-text-e"></textarea><span class="err" id="s-text-e" role="alert">${ic('triangle-alert','s16')}<span></span></span></div>
    <div class="notice err" id="s-err" role="alert" hidden></div>
    <button class="btn" type="submit" id="s-go">Отправить до ${fdate(t.dl)}</button></form>`;
    main={state:armed?'submit':'scroll',label:armed?L`Отправить до ${fdate(t.dl)}`:L('Сдать решение')};
  }else{
    act=L`<div class="sub"><p>Чтобы сдать решение, нужен бесплатный аккаунт студента. После входа вы вернётесь к этому заданию.</p><button class="btn" data-login="student" data-back="${esc(t.id)}" style="justify-self:start">Сдать решение</button></div>`;
    main={login:1,id:t.id,label:L('Войти и сдать решение')};
  }
  const form=/id="sub-form"/.test(act);
  put($('t-body'),taskBodyHtml(t,T,st,n));
  put($('t-note'),form&&!contact?.on_submit?L(`<div class="notice biz" role="status">${ic('triangle-alert')}<p>Компания не сможет связаться с вами: она не видит ваш Telegram.</p><button type="button" class="btn sm ghost" data-act="contact">Указать контакт</button></div>`):'');
  put($('t-act'),act);
  put($('t-rules'),taskRulesHtml(t));
  // боковая панель: награда, срок, статус и главное действие
  const fvB=t.proj?'':`<button type="button" class="btn ghost" data-fav="${esc(t.id)}" aria-pressed="${fav.has(t.id)}">${ic('bookmark','s16')}${L('Сохранить')}</button>`;
  const shB=`<button type="button" class="btn ghost" data-share="${esc(t.id)}">${ic('share-2','s16')}${L('Поделиться')}</button>`;
  put($('t-side'),taskSideHtml(t,T,st,n,`${taskMainBtn(main,'btn wide')}<div class="tp-sec2">${fvB}${shB}</div>`));
  taskAbar(main?`${taskMainBtn(main,'btn')}${t.proj?'':`<button type="button" class="icon-btn" data-fav="${esc(t.id)}" aria-pressed="${fav.has(t.id)}" aria-label="${L('Сохранить')}" title="${L('Сохранить')}">${ic('bookmark')}</button>`}<button type="button" class="icon-btn" data-share="${esc(t.id)}" aria-label="${L('Поделиться')}" title="${L('Поделиться')}">${ic('share-2')}</button>`:'');
  // ещё в направлении: до трёх открытых заданий
  const more=t.ex?[]:S.tasks.filter(x=>live(x)&&x.id!==t.id&&tplOf(x).dir===T.dir).slice().reverse().slice(0,3);
  put($('t-more'),more.length?`<section class="tp-sec"><h2>${L`Ещё в направлении «${L(T.dir)}»`}</h2><div class="tasks">${more.map(x=>taskCard(x,{save:u?.role!=='company'})).join('')}</div></section>`:'');
}
// Главная кнопка боковой панели и полосы: к форме, затем «Отправить до …» (то же действие, что у кнопки формы); «Показать все» у чек-листа.
function taskMain(b){
  const k=b.dataset.tk;
  if(k==='checks'){const o=$('t-body').querySelector('.tp-checks'),on=o.classList.toggle('all');b.setAttribute('aria-expanded',on);b.textContent=on?L('Свернуть'):L('Показать все');return}
  const f=$('sub-form');if(!f)return;
  if(b.dataset.state==='submit')return f.requestSubmit();
  f.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  [...f.querySelectorAll('input,textarea,button')].find(e=>e.offsetParent&&!e.closest('[hidden]'))?.focus({preventScroll:true});
}
// Форма тронута: главная кнопка становится «Отправить до …» и остаётся такой, пока открыта страница этого задания.
document.addEventListener('focusin',e=>{
  const f=e.target.closest?.('#sub-form');if(!f||armedFor===route().id)return;
  armedFor=route().id;const t=findTask(armedFor);
  document.querySelectorAll('[data-tk=go]').forEach(b=>{b.dataset.state='submit';b.textContent=L`Отправить до ${fdate(t?.dl)}`});
});
// «Поделиться»: окно системы, а если его нет, ссылка копируется.
async function shareTask(id){
  const t=findTask(id);if(!t)return;
  const url=location.origin+location.pathname+'#task/'+id,title=plainText(tplOf(t).title);
  if(navigator.share){try{await navigator.share({title,text:title+' · '+t.co,url});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(url);toast(L('Ссылка скопирована'))}catch(err){toast(L('Не получилось скопировать. Выделите ссылку и скопируйте вручную'))}
}

// Что можно загрузить: расширение и тип. То же самое проверяет хранилище (bucket works).
const OOX='application/vnd.openxmlformats-officedocument.';
const FILES={pdf:'application/pdf',doc:'application/msword',docx:OOX+'wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:OOX+'spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:OOX+'presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
// Ошибка у поля: рамка, значок и слово под полем (aria-invalid включает .err), плюс toast. Снимается при вводе.
function subErr(el,msg){
  const f=el.closest('.field');el.setAttribute('aria-invalid','true');f.querySelector('.err span').textContent=msg;
  el.focus();toast(msg);
}
document.addEventListener('input',e=>{if(e.target.closest?.('#sub-form')){e.target.removeAttribute('aria-invalid');if($('s-err'))$('s-err').hidden=true}});
document.addEventListener('change',e=>{if(e.target.id==='s-file'){e.target.removeAttribute('aria-invalid');if($('s-err'))$('s-err').hidden=true}});
async function submitSolution(f){
  if($('s-go').dataset.busy)return; // второе нажатие, пока отправляем: кнопки панели и полосы шлют ту же форму
  const id=route().id,kind=f.querySelector('#kind button.on').dataset.k,doc=kind==='file'?$('s-file').files[0]:null;
  const ext=doc?(doc.name.match(/\.([a-z]+)$/i)||[])[1]?.toLowerCase():'';
  const content=kind==='file'?(doc?.name||'').trim().slice(-200):(kind==='link'?$('s-link'):$('s-text')).value.trim();
  f.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));$('s-err').hidden=true;
  if(!content)return subErr(kind==='file'?$('s-file'):kind==='link'?$('s-link'):$('s-text'),kind==='file'?L('Выберите файл с работой'):kind==='link'?L('Вставьте ссылку на работу'):L('Напишите текст решения'));
  if(kind==='link'&&!/^https?:\/\//i.test(content))return subErr($('s-link'),ERR['bad link']);
  if(doc&&(!Object.hasOwn(FILES,ext)||doc.size>10485760||!doc.size))return subErr($('s-file'),ERR['bad file']);
  const gos=[$('s-go'),...document.querySelectorAll('[data-tk=go]')],store=sb.storage.from('works');let file=null;gos.forEach(b=>busy(b,true,doc?L('Загружаем файл…'):''));
  try{
    if(doc){
      const path=[S.user.id,id,uuid()].join('/')+'.'+ext;
      await q(store.upload(path,doc.slice(0,doc.size,FILES[ext]),{contentType:FILES[ext]}),'submit');
      file=path;
    }
    const r=await q(sb.from('submissions').insert(file?{task_id:id,kind,content,file}:{task_id:id,kind,content}).select('id').single(),'submit');
    file=null;notify('submitted',r.id);
    f.removeAttribute('data-dirty');await sync(true);
    toast(L('Решение отправлено. Организация получит письмо и увидит его в кабинете'));
  }catch(e){if(file)store.remove([file]).catch(()=>{});const m=errText(e);$('s-err').innerHTML=`${ic('triangle-alert')}<div>${m}</div>`;$('s-err').hidden=false;toast(m);gos.forEach(b=>busy(b,false))}
}
