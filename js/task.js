function openTask(id){
  const t=S.tasks.find(x=>x.id===id)||EXAMPLES.find(x=>x.id===id);if(!t)return;
  const T=tplOf(t),u=S.user;
  const mine=u?.role==='student'&&S.subs.find(s=>s.task===id&&s.stId===u.id);
  // Роль в команде: сдаёт участник, остальным показываем весь проект.
  if(t.proj&&!mine&&!team?.can(t))return team?.open(t.proj);
  let act;
  if(t.ex)act=L`<div class="sub"><b>Это пример задания</b><p class="mut">Так будут выглядеть задания от организаций. Решение по примеру сдать нельзя.</p>${u?'':L('<button class="btn" data-login="student" style="justify-self:start">Зарегистрироваться и ждать заданий</button>')}</div>`;
  else if(mine)act=L`<div class="sub"><b>Ваше решение отправлено</b>${subContent(mine)}<span class="mut">${mine.ev?L('Оценка: ')+score(mine.ev)+L(' / 5 · отзыв в портфолио'):L('Ждёт оценки организации')}</span></div>`;
  else if(t.closed)act=L('<div class="empty">Задание завершено</div>');
  else if(u?.role==='student')act=L`<form class="form" id="sub-form">
    <h3>Сдать решение</h3>
    <div class="seg" id="kind"><button type="button" class="on" data-k="file">Файл</button><button type="button" data-k="link">Ссылка</button><button type="button" data-k="text">Текст</button></div>
    <label id="k-file">Файл с работой<input id="s-file" type="file" accept="${Object.keys(FILES).map(x=>'.'+x).join(',')}"><span class="mut" style="font-size:15px;font-weight:400">PDF, Word, Excel, PowerPoint, PNG, JPG или WebP до 10 МБ. Файл откроет любой, у кого есть ссылка на него, поэтому не добавляйте личные документы.</span></label>
    <label id="k-link" hidden>Ссылка на работу<input id="s-link" type="url" placeholder="https://"><span class="mut" style="font-size:15px;font-weight:400">Для Google Диска, Canva, Figma или сайта. Откройте доступ по ссылке. Несколько файлов удобнее сложить в папку на Диске.</span></label>
    <label id="k-text" hidden>Текст решения<textarea id="s-text" maxlength="5000" placeholder="Вставьте тексты или опишите решение"></textarea></label>
    ${contact?.on_submit?'':L('<p class="note tone-biz">Компания не сможет связаться с вами: она не видит ваш Telegram. <button type="button" class="swap" data-act="contact">Указать контакт</button></p>')}
    <button class="btn" type="submit" id="s-go">Отправить до ${fdate(t.dl)}</button></form>`;
  else act=u?L('<div class="sub"><p>Вы вошли как организация. Решения сдают студенты.</p></div>'):L`<div class="sub"><p>Чтобы сдать решение, нужен бесплатный аккаунт студента. После входа вы вернётесь к этому заданию.</p><button class="btn" data-login="student" data-back="${esc(t.id)}" style="justify-self:start">Сдать решение</button></div>`;
  $('dlg-body').innerHTML=L`<div class="row"><span class="ico tone-${DIR[T.dir].c}">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}<span class="pill">${t.ex?L('Пример'):t.closed?L('Завершено'):L('до ')+fdate(t.dl)}</span></div>
    <div><h2 style="font-size:32px;padding-right:40px">${T.title}</h2><p class="mut" style="margin-top:6px">${esc(t.co)}</p></div>
    <p>${esc(t.about)}</p>
    <div class="two"><div class="tnote" style="background:var(--s2)"><span class="mut" style="font-size:15px">Результат</span><p>${T.res}</p></div>
    <div class="tnote tone-biz"><span class="mut" style="font-size:15px">${t.proj?L('Награда за вашу часть'):L('Награда победителю')}</span><p class="rew">${ic(RWI[t.rw]||RWI.review,'s24')}${rwText(t)}</p><span style="font-size:15px">${t.proj?L('когда компания примет работу'):L('все участники получают отзыв, невыбранные работы остаются у авторов')}${t.by&&!t.out?L('. Итог компания подведёт до ')+fdate(t.by):''}</span></div></div>
    <div class="ticks"><b>Как оценят</b><ul class="mut">${T.checks.map(c=>`<li>${ic('check','s16')}<span>${c}</span></li>`).join('')}</ul></div>
    ${t.mat?L`<div><b>Материалы</b>${t.mat.length?matList(t.mat):L('<p class="mut">Дополнительных материалов нет, всё нужное в описании.</p>')}</div>`:''}${act}`;
  $('dlg').dataset.cur=id;
  if(!$('dlg').open)$('dlg').showModal();
}

// Что можно загрузить: расширение и тип. То же самое проверяет хранилище (bucket works).
const OOX='application/vnd.openxmlformats-officedocument.';
const FILES={pdf:'application/pdf',doc:'application/msword',docx:OOX+'wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:OOX+'spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:OOX+'presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
async function submitSolution(f){
  const id=$('dlg').dataset.cur,kind=f.querySelector('#kind button.on').dataset.k,doc=kind==='file'?$('s-file').files[0]:null;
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
    await sync(true);openTask(id);
    toast(L('Решение отправлено. Организация получит письмо и увидит его в кабинете'));
  }catch(e){if(file)store.remove([file]).catch(()=>{});toast(errText(e));busy(go,false)}
}
