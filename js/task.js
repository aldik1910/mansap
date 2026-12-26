// ---------- страница задания #task/<id> ----------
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
// Отрисовка отдельно от окна: три блока (описание, заметка о контакте, действие). Блок с начатой формой решения не трогаем.
function renderTask(){
  const id=route().id,t=findTask(id),u=S.user,box=$('task-page');
  $('t-back').innerHTML=ic('arrow-left','s16')+(u?.role==='company'?L('К моим заданиям'):L('К ленте заданий'));
  $('t-back').setAttribute('href',u?.role==='company'?'#cabinet/tasks':'#tasks');
  if(box.dataset.id!==id){box.querySelectorAll('[data-dirty]').forEach(f=>f.removeAttribute('data-dirty'));box.dataset.id=id;$('t-note').innerHTML=$('t-act').innerHTML=''}
  const state=(h,x)=>{put($('t-body'),h);put($('t-note'),'');put($('t-act'),x||'')};
  if(!t||t.proj&&!loaded)return state(!loaded?`<h1 class="sr">${L('Задание')}</h1>${waiting()}`:`<h1 class="sr">${L('Задание')}</h1>`+empty('search',L('Не найдено'),L('Такого задания нет: оно удалено или ссылка неверна.'),'<a class="btn ghost sm" href="#tasks">'+ic('arrow-left','s16')+L('К ленте заданий')+'</a>'));
  const mine=u?.role==='student'&&S.subs.find(s=>s.task===id&&s.stId===u.id);
  // Роль в команде: сдаёт участник, остальным показываем весь проект.
  if(t.proj&&!mine&&!team?.can(t)){goTo('tasks');render();return team?.open(t.proj)}
  const T=tplOf(t),own=u?.role==='company'&&t.coId===u.id&&!t.ex;
  let act;
  if(t.ex)act=L`<div class="sub"><b>Это пример задания</b><p class="mut">Так будут выглядеть задания от организаций. Решение по примеру сдать нельзя.</p>${u?'':L('<button class="btn" data-login="student" style="justify-self:start">Зарегистрироваться и ждать заданий</button>')}</div>`;
  else if(mine)act=L`<div class="sub"><b>Ваше решение отправлено</b>${subContent(mine)}<span class="mut">${mine.ev?L('Оценка: ')+score(mine.ev)+L(' / 5 · отзыв в портфолио'):L('Ждёт оценки организации')}</span></div>`;
  else if(t.closed)act=L('<div class="empty">Задание завершено</div>')+(own?`<a class="btn" href="#review/${esc(t.id)}">${ic('list-checks','s16')}${L('Открыть решения')}</a>`:'');
  else if(u?.role==='student')act=L`<form class="form" id="sub-form">
    <h2>Сдать решение</h2>
    <div class="seg" id="kind"><button type="button" class="on" data-k="file">Файл</button><button type="button" data-k="link">Ссылка</button><button type="button" data-k="text">Текст</button></div>
    <label id="k-file">Файл с работой<input id="s-file" type="file" accept="${Object.keys(FILES).map(x=>'.'+x).join(',')}"><span class="mut" style="font-size:15px;font-weight:400">PDF, Word, Excel, PowerPoint, PNG, JPG или WebP до 10 МБ. Файл откроет любой, у кого есть ссылка на него, поэтому не добавляйте личные документы.</span></label>
    <label id="k-link" hidden>Ссылка на работу<input id="s-link" type="url" placeholder="https://"><span class="mut" style="font-size:15px;font-weight:400">Для Google Диска, Canva, Figma или сайта. Откройте доступ по ссылке. Несколько файлов удобнее сложить в папку на Диске.</span></label>
    <label id="k-text" hidden>Текст решения<textarea id="s-text" maxlength="5000" placeholder="Вставьте тексты или опишите решение"></textarea></label>
    <button class="btn" type="submit" id="s-go">Отправить до ${fdate(t.dl)}</button></form>`;
  else act=u?L('<div class="sub"><p>Вы вошли как организация. Решения сдают студенты.</p></div>')+(own?`<a class="btn" href="#review/${esc(t.id)}" style="justify-self:start">${ic('list-checks','s16')}${L('Открыть решения')}</a>`:''):L`<div class="sub"><p>Чтобы сдать решение, нужен бесплатный аккаунт студента. После входа вы вернётесь к этому заданию.</p><button class="btn" data-login="student" data-back="${esc(t.id)}" style="justify-self:start">Сдать решение</button></div>`;
  const form=/id="sub-form"/.test(act);
  put($('t-body'),L`<div class="row"><span class="ico tone-${DIR[T.dir].c}">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}<span class="pill">${t.ex?L('Пример'):t.closed?L('Завершено'):L('до ')+fdate(t.dl)}</span></div>
    <div><h1>${T.title}</h1><p class="mut" style="margin-top:6px">${esc(t.co)}</p></div>
    ${t.proj?'':`<div><button type="button" class="btn ghost sm" data-fav="${esc(t.id)}" aria-pressed="${fav.has(t.id)}">${ic('bookmark','s16')}${L('Сохранить')}</button></div>`}
    <p>${esc(t.about)}</p>
    <div class="two"><div class="tnote" style="background:var(--s2)"><span class="mut" style="font-size:15px">Результат</span><p>${T.res}</p></div>
    <div class="tnote tone-biz"><span class="mut" style="font-size:15px">${t.proj?L('Награда за вашу часть'):L('Награда победителю')}</span><p class="rew">${ic(RWI[t.rw]||RWI.review,'s24')}${rwText(t)}</p><span style="font-size:15px">${t.proj?L('когда компания примет работу'):L('все участники получают отзыв, невыбранные работы остаются у авторов')}${t.by&&!t.out?L('. Итог компания подведёт до ')+fdate(t.by):''}</span></div></div>
    <div class="ticks"><b>Как оценят</b><ul class="mut">${T.checks.map(c=>`<li>${ic('check','s16')}<span>${c}</span></li>`).join('')}</ul></div>
    ${t.mat?L`<div><b>Материалы</b>${t.mat.length?matList(t.mat):L('<p class="mut">Дополнительных материалов нет, всё нужное в описании.</p>')}</div>`:''}`);
  put($('t-note'),form&&!contact?.on_submit?L('<p class="note tone-biz">Компания не сможет связаться с вами: она не видит ваш Telegram. <button type="button" class="swap" data-act="contact">Указать контакт</button></p>'):'');
  put($('t-act'),act);
}

// Что можно загрузить: расширение и тип. То же самое проверяет хранилище (bucket works).
const OOX='application/vnd.openxmlformats-officedocument.';
const FILES={pdf:'application/pdf',doc:'application/msword',docx:OOX+'wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:OOX+'spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:OOX+'presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
async function submitSolution(f){
  const id=route().id,kind=f.querySelector('#kind button.on').dataset.k,doc=kind==='file'?$('s-file').files[0]:null;
  const ext=doc?(doc.name.match(/\.([a-z]+)$/i)||[])[1]?.toLowerCase():'';
  const content=kind==='file'?(doc?.name||'').trim().slice(-200):(kind==='link'?$('s-link'):$('s-text')).value.trim();
  if(!content)return toast(kind==='file'?L('Выберите файл с работой'):kind==='link'?L('Вставьте ссылку на работу'):L('Напишите текст решения'));
  if(kind==='link'&&!/^https?:\/\//i.test(content))return toast(ERR['bad link']);
  if(doc&&(!Object.hasOwn(FILES,ext)||doc.size>10485760||!doc.size))return toast(ERR['bad file']);
  const go=$('s-go'),store=sb.storage.from('works');let file=null;busy(go,true,doc?L('Загружаем файл…'):'');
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
  }catch(e){if(file)store.remove([file]).catch(()=>{});toast(errText(e));busy(go,false)}
}
