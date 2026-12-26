function renderCabinet(){
  const u=S.user;
  const tm=team?.cabinet()||'',mine=S.tasks.filter(t=>t.coId===u.id&&!t.proj).slice().reverse().sort((a,b)=>late(b)-late(a));
  if(!mine.length&&!tm){$('cab').innerHTML=loaded?empty('layout-template',L('Заданий пока нет'),L('Возьмите шаблон и поменяйте пару строк о бизнесе или создайте задание с чистого листа.'),'<a class="btn biz" href="#create">'+ic('layout-template')+L('Создать задание</a>')):waiting();return}
  $('cab').innerHTML=contactPanel()+tm+mine.map(t=>{
    const T=tplOf(t),ss=subsOf(t.id),ok=t.rev==='approved';
    return `<div class="panel cabt tone-${DIR[T.dir].c}">
      <div class="row" style="justify-content:space-between"><div><span class="row" style="gap:10px"><span class="ico">${ic(DIR[T.dir].i)}</span>${dirPill(T.dir)}</span><h3 style="margin-top:10px">${T.title}</h3><span class="mut">${t.out==='none'?L('Завершено без победителя'):t.shut&&ss.some(x=>x.ev?.win)?L('Завершено, победитель выбран'):t.shut?L('Приём закрыт'):t.closed?L('Срок прошёл ')+fdate(t.dl):L('Срок до ')+fdate(t.dl)} · ${rwText(t)}</span></div>${ok?'':`<span class="pill ${t.rev==='pending'?'tone-biz':''}">${ic(t.rev==='pending'?'clock':'x','s16')}${t.rev==='pending'?L('На проверке'):L('Отклонено')}</span>`}<span class="big"${ok?'':' hidden'}>${ss.length}<span class="mut" style="font-size:16px;font-weight:500;letter-spacing:0"> ${plural(ss.length,L('решение'),L('решения'),L('решений'))}</span></span></div>
      ${outcomeNote(t)}${t.rev==='rejected'?L`<div class="reject"><b>Почему отклонено</b><p>${esc(t.note)}</p><p class="mut" style="font-size:15px">Исправьте задание, и оно снова уйдёт на проверку.</p></div>`:''}
      ${t.mat?.length?L`<div><b>Материалы</b>${matList(t.mat)}</div>`:''}
      ${taskActs(t,ss.length)}
      ${ss.length?ss.map(s=>subBlock(s,T,t)).join(''):t.rev==='pending'?empty('clock',L('Проверяем задание'),L('Студенты его пока не видят. Когда проверим, пришлём письмо.')):t.rev==='rejected'?'':t.closed?empty('inbox',L('Решений нет'),L('Приём завершён. Задание можно повторить с новым сроком.')):empty('clock',L('Решений пока нет'),L('Задание уже в ленте. Решения студентов появятся здесь до ')+fdate(t.dl)+'.','<a class="btn sm ghost" href="#create">'+ic('plus','s16')+L('Разместить ещё задание</a>'))}
    </div>`;
  }).join('');
  fillContacts();
}
// Что осталось сделать компании, чтобы подвести итог.
function outcomeNote(t){
  if(t.out==='none')return `<p class="quote" style="overflow-wrap:anywhere">${t.proj?L('Работа не подошла'):L('Никто не подошёл')}: ${esc(t.outNote)}</p>`;
  if(t.out||!t.by||!t.n||t.rev!=='approved')return '';
  if(late(t))return L`<div class="reject" role="status"><b>Подведите итог: срок был до ${fdate(t.by)}</b><p>${t.proj?L('Примите работу или нажмите «Работа не подошла».'):L('Выберите победителя или нажмите «Никто не подошёл».')} Пока итога нет, новые задания размещать нельзя.</p></div>`;
  if(t.proj)return L`<p class="note tone-biz">Оцените работу, затем примите её или объясните, что не подошло. Срок до ${fdate(t.by)}.</p>`;
  return t.closed?L`<p class="note tone-biz">Выберите победителя или отметьте «Никто не подошёл» до ${fdate(t.by)}. Студенты ждут ответа.</p>`:'';
}
const actBtn=(a,id,l,i,c)=>`<button type="button" class="btn sm ${c||'ghost'}" data-act="${a}" data-id="${esc(id)}">${i?ic(i,'s16'):''}${l}</button>`;
function taskActs(t,n){
  const ok=t.rev==='approved',a=[];
  if(!t.shut){
    a.push(n?actBtn('mats',t.id,L('Дополнить материалы'),'plus'):actBtn('edit',t.id,L('Изменить'),'pencil-line'));
    if(ok&&!late(t))a.push(actBtn('extend',t.id,L('Продлить срок'),'calendar'));
    if(ok)a.push(actBtn('close',t.id,L('Закрыть приём'),'x'));
  }
  if(ok&&n&&t.by&&!t.out)a.push(actBtn('nowin',t.id,L('Никто не подошёл'),'flag'));
  if(ok)a.push(actBtn('repeat',t.id,L('Повторить'),'copy'));
  if(!n)a.push(actBtn('del',t.id,L('Удалить')));
  return `<div class="row">${a.join('')}</div>${n&&!t.shut?L('<p class="mut" style="font-size:15px">Уже есть решения, поэтому условия, чек-лист и награду менять нельзя.</p>'):''}`;
}
// ---------- контакты и награда ----------
const contactLink=c=>c[0]==='@'?`<a href="https://t.me/${esc(c.slice(1))}" target="_blank" rel="noopener noreferrer">${esc(c)}</a>`:`<a href="tel:${esc(c)}">${esc(c)}</a>`;
function contactPanel(){
  if(!loaded)return '';
  const co=S.user.role==='company';
  return `<div class="panel share"><div><b>${co?L('Контакт для победителей'):L('Контакт для компаний')}</b><p class="mut" style="font-size:15px">${co?L('Его увидит победитель вашего задания и команда вашего проекта.'):contact&&!contact.share?L('Контакт сохранён, но компании его не увидят: вы не дали согласие.'):contact&&!contact.on_submit?L('Сейчас его увидит только компания, которая выберет вас победителем. Чтобы с вами могли связаться раньше, нажмите «Изменить».'):L('Его видят только компании, которым вы сдали решение. В портфолио контакта нет.')}${co||!teams?'':L(' Команде вы открываете его отдельно.')}</p>${contact?`<p style="overflow-wrap:anywhere"><b>${esc(contact.contact)}</b></p>`:''}</div><button type="button" class="btn sm${contact?' ghost':''}" data-act="contact">${contact?L('Изменить'):L('Указать контакт')}</button></div>`;
}
const wcCache={};
// Контакт второй стороны отдаёт только функция базы: владельцу задания и победителю.
function fillContacts(){
  document.querySelectorAll('[data-wc]').forEach(async el=>{
    const id=el.dataset.wc,co=S.user?.role==='company';
    try{
      const d=wcCache[id]||(wcCache[id]=await q(sb.rpc('winner_contact',{p_task:id})));
      el.innerHTML=d.contact?(co?(S.tasks.find(t=>t.id===id)?.proj?L('Контакт участника: '):L('Контакт победителя: ')):L('Контакт компании: '))+contactLink(d.contact):co?L('Студент ещё не открыл контакт'):L('Компания ещё не указала контакт');
    }catch(e){el.textContent=e.message==='not approved'?L('Контакт недоступен: ваша организация приостановлена'):L('Не удалось загрузить контакт. ')+(e.message==='network'?ERR.network:L('Обновите страницу'))}
  });
}
const RWST=[['waiting',L('Ожидает награды')],['given',L('Компания выдала')],['received',L('Студент подтвердил')]];
function awardBox(s,t){
  const co=S.user.role==='company',k=Math.max(0,RWST.findIndex(x=>x[0]===s.ev.rwd)),cl=claims[s.id],open=cl&&!cl.resolved_at;
  const acts=co?(k===0?actBtn('given',s.id,L('Отметить: награда выдана'),'check','biz'):''):(k===1?actBtn('got',s.id,L('Награду получил(а)'),'check',' '):'')+(k<2&&!open?actBtn('miss',s.id,L('Награду не получил(а)'),'flag'):'');
  return L`<div class="award"><b>Награда: ${esc(rwText(t))}</b>
    <ol class="steps3" aria-label="Статус награды">${RWST.map((x,i)=>`<li class="pill ${i<=k?'tone-stu':''}"${i===k?' aria-current="step"':''}>${i<=k?ic('check','s16'):''}${x[1]}</li>`).join('')}</ol>
    <p data-wc="${esc(s.task)}" style="overflow-wrap:anywhere">Загружаем контакт…</p>
    ${!co&&!contact?.share&&k<2?L`<p>Компания не видит ваш контакт. <button type="button" class="swap" data-act="contact">Открыть контакт</button></p>`:''}
    ${open?L('<p class="note tone-biz">Обращение отправлено. Мы разберёмся и напишем вам на почту.</p>'):cl&&k<2?L('<p class="mut" style="font-size:15px">Обращение рассмотрено. Если награды всё ещё нет, напишите снова.</p>'):''}
    ${acts?`<div class="row">${acts}</div>`:''}
    <p class="mut" style="font-size:15px">Награду выдаёт компания. Mansap деньги не принимает и не переводит.</p></div>`;
}
// Окно с вопросом: подтверждение или короткая форма. run получает форму, ошибка остаётся в окне.
let askNow=null;
function ask(o){
  askNow=o;
  $('dlg-body').innerHTML=`<h2 style="font-size:28px;padding-right:40px">${o.title}</h2><form class="form" id="ask-form">${o.body||''}<p class="err" id="a-err" role="alert" hidden></p>
    <div class="row"><button type="submit" class="btn${o.danger?' danger':''}">${o.ok}</button><button type="button" class="btn ghost" data-act="${o.no?'no-dlg':'cancel-dlg'}">${o.no||L('Отмена')}</button></div></form>`;
  $('dlg').dataset.cur='';if(!$('dlg').open)$('dlg').showModal();
  ($('ask-form').querySelector('input,textarea')||$('ask-form').querySelector('[data-act]')).focus();
}
async function runAsk(f){
  const o=askNow;if(o.step?.(f))return;
  const go=f.querySelector('[type=submit]');$('a-err').hidden=true;busy(go,true,L('Сохраняем…'));
  try{await o.run(f)}catch(e){busy(go,false);if($('a-err')){$('a-err').textContent=errText(e);$('a-err').hidden=false}return}
  if(askNow===o)$('dlg').close();
  await sync(true);toast(o.done);o.after?.();
}
const one=async r=>{if(!(await q(r,'task')).length)throw new Error('not allowed')};
// Telegram или телефон в одном виде: @имя или +77011234567. Не похоже ни на что: null.
function normContact(v){
  v=v.trim();const tg=v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]+)\/?$/i)||v.match(/^@?([A-Za-z][A-Za-z0-9_]*)$/);
  if(tg)return tg[1].length>=4&&tg[1].length<=32?'@'+tg[1]:null;
  let d=v.replace(/[\s()-]/g,'');
  if(/^8\d{10}$/.test(d))d='+7'+d.slice(1);else if(/^7\d{10}$/.test(d))d='+'+d;else if(/^7\d{9}$/.test(d))d='+7'+d;
  return /^\+\d{10,15}$/.test(d)?d:null;
}
function askContact(after){
  const co=S.user.role==='company',c=contact||{};
  ask({title:co?L('Контакт для победителей'):L('Ваш контакт'),ok:L('Сохранить'),done:L('Контакт сохранён'),
    body:L`<label>Telegram или телефон<input id="a-con" maxlength="60" autocomplete="off" value="${esc(c.contact||'')}" placeholder="@name или +7 701 123 45 67"><span class="mut" style="font-weight:400">${co?L('Увидит победитель вашего задания и участники вашего командного проекта.'):L('Не показываем в ленте и портфолио.')} Чтобы удалить контакт, очистите поле.</span></label>
    ${co?'':L`<div class="checks"><label><input type="checkbox" id="a-share" ${c.on_submit||!c.contact?'checked':''}>Согласен(на) показать контакт компаниям, которым я сдаю решения</label><label><input type="checkbox" id="a-minor" ${c.minor?'checked':''}>Мне нет 18 лет</label></div>
    <p class="note tone-biz" id="a-parent" ${c.minor?'':'hidden'}>Вам нет 18: сначала покажите это родителям или законному представителю. Передавать контакт можно только с их согласия.</p>`}`,
    run:async f=>{
      const v=$('a-con').value.trim(),share=!!$('a-share')?.checked,n=v?normContact(v):'';
      if(n===null||!v&&share)throw new Error('bad contact');
      await q(sb.rpc('save_contact',{p_contact:n,p_share:share,p_minor:!!$('a-minor')?.checked,p_on_submit:!co&&share}));
    },after});
}
function askTask(a,t){
  const T=tplOf(t),up=x=>one(sb.from('tasks').update(x).eq('id',t.id).select('id'));
  if(a==='edit')return fillForm(t);
  if(a==='repeat')return fillForm(t,true);
  if(a==='del')return ask({title:L('Удалить задание?'),danger:true,ok:L('Удалить'),done:L('Задание удалено'),body:L`<p>«${T.title}» исчезнет навсегда. Вернуть его будет нельзя.</p>`,run:()=>one(sb.from('tasks').delete().eq('id',t.id).select('id'))});
  if(a==='close')return ask({title:L('Закрыть приём решений?'),ok:L('Закрыть приём'),done:L('Приём решений закрыт'),body:L`<p>Студенты больше не смогут сдать решение по заданию «${T.title}». Открыть приём снова нельзя.</p><p class="mut">Присланные решения останутся, их можно оценить.</p>`,run:()=>up({closed:true})});
  if(a==='extend'){
    const d=new Date(t.dl+'T12:00:00');d.setDate(d.getDate()+1);const min=[ymd(d),todayKZ()].sort()[1];
    return ask({title:L('Продлить срок'),ok:L('Продлить'),done:L('Срок продлён'),body:L`<label>Новый срок сдачи<input type="date" id="a-dl" required min="${min}" value="${min}"><span class="mut" style="font-weight:400">Сейчас: до ${fdate(t.dl)}</span></label>`,run:()=>{const v=$('a-dl').value;if(v<min)throw new Error('only extend');return up({dl:v})}});
  }
  if(a==='nowin'&&t.proj)return ask({title:L('Работа не подошла?'),ok:L('Завершить без награды'),done:L('Роль завершена, студент увидит ваш ответ'),
    body:L`<p>Роль «${T.title}» завершится без награды, но и использовать эту работу нельзя: она остаётся у автора.</p><label>Почему не подошла<textarea id="a-why" required minlength="10" maxlength="500" placeholder="Например, нет мобильной версии, как было в чек-листе"></textarea><span class="mut" style="font-weight:400">Причину увидит студент. Сначала поставьте оценку и напишите отзыв.</span></label>`,
    run:()=>q(sb.rpc('finish_without_winner',{p_task:t.id,p_reason:$('a-why').value}))});
  if(a==='nowin')return ask({title:L('Никто не подошёл?'),ok:L('Завершить без победителя'),done:L('Задание завершено, студенты увидят ваш ответ'),
    body:L`<p>Задание «${T.title}» завершится без победителя. Награду выдавать не нужно, но и использовать присланные работы нельзя: они остаются у авторов.</p><label>Почему никто не подошёл<textarea id="a-why" required minlength="10" maxlength="500" placeholder="Например, посты хорошие, но не в нашем стиле"></textarea><span class="mut" style="font-weight:400">Причину увидят студенты. Каждое решение должно быть уже оценено.</span></label>`,
    run:()=>q(sb.rpc('finish_without_winner',{p_task:t.id,p_reason:$('a-why').value}))});
  const old=t.mat||[];
  if(old.length>=5)return toast(L('В задании уже 5 ссылок, это максимум'));
  ask({title:L('Дополнить материалы'),ok:L('Добавить'),done:L('Материалы добавлены'),body:L`${old.length?L`<div><b>Уже есть</b>${matList(old)}</div>`:''}<div id="a-mrows" class="mats" data-max="${5-old.length}">${matRow()}</div><button type="button" class="btn sm ghost" data-madd="a-mrows" style="justify-self:start">Добавить ссылку</button><p class="mut" style="font-size:15px">Откройте доступ «всем, у кого есть ссылка». Ссылки видят все посетители сайта, не выкладывайте секретные документы.</p>`,
    run:()=>{const m=readMats($('a-mrows'));if(!m.length)throw new Error('bad material');return up({materials:[...old,...m]})}});
}
function askSub(a,s){
  const t=S.tasks.find(x=>x.id===s.task),T=tplOf(t),rpc=(f,x)=>q(sb.rpc(f,{p_sub:s.id,...x}));
  const cur=S.subs.find(x=>x.task===s.task&&x.ev?.win);
  if(a==='win'&&t.proj)return ask({title:L('Принять работу?'),ok:L('Принять'),done:L('Работа принята. Студент получит письмо'),after:()=>window.confetti?.(),
    body:L`<p>Участник: <b>${esc(s.st)}</b><br>Роль: «${T.title}»<br>Награда: <b>${esc(rwText(t))}</b></p><p class="mut">Роль завершится. Права на работу перейдут вам после выдачи награды. Награду выдаёте вы: Mansap деньги не принимает и не переводит.</p>`,
    run:async()=>{await rpc('choose_winner');notify('winner',s.id)}});
  if(a==='win')return ask({title:cur?L('Сменить победителя?'):L('Выбрать победителя?'),ok:cur?L('Сменить'):L('Выбрать'),done:cur?L('Победитель изменён. Студент получит письмо'):L('Победитель выбран, задание завершено. Студент получит письмо'),after:()=>window.confetti?.(),
    body:L`<p>Победитель: <b>${esc(s.st)}</b><br>Награда: <b>${esc(rwText(t))}</b><br>Задание: «${T.title}»</p>${cur?L`<p>Сейчас выбран(а) ${esc(cur.st)}. Этот студент перестанет быть победителем.</p>`:''}${t.shut?'':L('<p>Задание завершится: новые решения сдать будет нельзя. Уже присланные можно оценить.</p>')}<p class="mut">Сменить победителя можно, пока вы не отметите награду выданной. Награду выдаёте вы: Mansap деньги не принимает и не переводит.</p>`,
    run:async()=>{await rpc('choose_winner');notify('winner',s.id)}});
  if(a==='given')return ask({title:L('Награда выдана?'),ok:L('Да, выдана'),done:L('Отметили. Студент получит письмо и подтвердит'),body:L`<p><b>${esc(s.st)}</b> получит просьбу подтвердить: ${esc(rwText(t))}.</p><p class="mut">После этого сменить победителя нельзя.</p>`,run:async()=>{await rpc('reward_given');notify('reward',s.id)}});
  if(a==='got')return ask({title:L('Награду получили?'),ok:L('Да, получил(а)'),done:L('Спасибо, отметили'),body:L`<p>${esc(t.co)}: ${esc(rwText(t))}. Отменить подтверждение нельзя.</p>`,run:()=>rpc('reward_received')});
  if(a==='used')return ask({title:L('Вашу работу используют?'),ok:L('Отправить'),done:L('Обращение отправлено. Мы разберёмся'),body:L`<p>${t.proj?L('Компания не приняла вашу часть'):L('Вы не победили в задании')} «${T.title}», а компания всё равно взяла вашу работу? Так нельзя. У нас сохранены само решение и дата: ${fdate(s.at)}.</p><label>Где используют работу<textarea id="a-txt" required minlength="10" maxlength="1000" placeholder="Например, мой пост стоит в их Instagram. Ссылка: https://"></textarea><span class="mut" style="font-weight:400">Приложите ссылку, если она есть. Обращение увидит только администратор Mansap, компания его не увидит.</span></label>`,run:()=>rpc('use_claim',{p_comment:$('a-txt').value})});
  ask({title:L('Награду не получили?'),ok:L('Отправить'),done:L('Обращение отправлено. Мы разберёмся'),body:L`<label>Что случилось<textarea id="a-txt" maxlength="1000" placeholder="Например, компания не отвечает уже неделю"></textarea><span class="mut" style="font-weight:400">Обращение увидит только администратор Mansap, компания его не увидит.</span></label>`,run:()=>rpc('reward_missing',{p_comment:$('a-txt').value})});
}
function onAct(b){
  const a=b.dataset.act,id=b.dataset.id;
  if(a==='cancel-dlg')return $('dlg').close();
  if(a==='no-dlg'){$('dlg').close();return askNow.skip()}
  if(a==='interests')return ints().length||!prefs||!askChat?askInterests():askChat();
  if(a==='chat')return askChat();
  if(a==='career')return career.pick();
  if(a==='career-set')return career.set(id,b);
  if(a.startsWith('team-'))return team.act(a.slice(5),id,b);
  if(a==='sv-back')return askNow.back($('ask-form'));
  if(a==='own-ex')return ownExample();
  if(a==='lint-dir'){$('c-dir').value=lintDir;ownHints();return showLint()}
  if(a==='ai-check')return aiCheck();
  if(a==='ai-use')return aiUse();
  if(a==='reload'){loadErr=false;render();return sync(true)}
  if(a==='cancel'){resetForm();location.hash='cabinet';return}
  if(a==='contact'){const back=$('dlg').open&&$('dlg').dataset.cur;return askContact(back?()=>openTask(back):undefined)}
  const s=S.subs.find(x=>x.id===id),t=S.tasks.find(x=>x.id===id);
  if(s)askSub(a,s);else if(t)askTask(a,t);
}
function subContent(s){
  if(s.kind==='link'){const url=String(s.content).split(/\s/)[0];return `<div class="content"><a href="${/^https?:\/\//i.test(url)?esc(url):'#'}" target="_blank" rel="noopener noreferrer">${esc(s.content)}</a></div>`}
  if(s.kind==='file'){const ok=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z]{3,4}$/.test(s.file||'');return `<div class="content">${ok?`<a class="filel" href="${SB_URL}/storage/v1/object/public/works/${s.file}" target="_blank" rel="noopener noreferrer">${ic('file-text')}<span>${esc(s.content)}</span></a>`:esc(s.content)}</div>`}
  return `<div class="content">${esc(s.content)}</div>`;
}
let reeval=null;
function subBlock(s,T,t){
  // Участник команды открывает контакт отдельным согласием, оно действует и после сдачи.
  const con=t.proj&&teams?.people.find(m=>m.task===t.id&&m.st===s.stId)?.contact||stContacts[s.stId];
  const head=L`<div class="row" style="justify-content:space-between"><b>${esc(s.st)}</b><span class="mut" style="font-size:15px">сдано ${fdate(s.at)}</span></div>${s.ev?.win?'':`<p style="overflow-wrap:anywhere">${con?L('Связаться: ')+contactLink(con):`<span class="mut">${t.proj?L('Студент не открыл контакт'):L('Студент не указал контакт для связи')}</span>`}</p>`}`;
  if(s.ev&&reeval!==s.id)return L`<div class="sub">${head}${subContent(s)}
    <div class="row" style="justify-content:space-between"><span class="row">${scoreHtml(score(s.ev))}${stars(score(s.ev))}</span>${s.ev.win?(t.proj?L`<span class="pill solid tone-stu">${ic('check','s16')}Принято</span>`:winPill(s.id)):''}</div>
    <p class="quote">«${esc(s.ev.txt)}»</p>
    <div class="row"><button class="btn sm ghost" data-pf="${esc(s.stId)}">Портфолио студента</button><button class="btn sm ghost" data-reeval="${esc(s.id)}">Изменить оценку</button>${!s.ev.win&&!subsOf(t.id).some(x=>x.ev?.win&&x.ev.rwd!=='waiting')?actBtn('win',s.id,t.proj?L('Принять работу'):L('Выбрать победителем'),t.proj?'check':'trophy','biz'):''}</div>${s.ev.win?awardBox(s,t):''}</div>`;
  const ev=s.ev||{c:[],txt:''};
  return L`<form class="sub" data-eval="${esc(s.id)}">${head}${subContent(s)}
    <div class="checks">${T.checks.map((c,i)=>`<label><input type="checkbox" name="c${i}" ${ev.c[i]?'checked':''}>${c}</label>`).join('')}</div>
    <div class="live" aria-live="polite"><span class="mut" style="font-size:15px">Оценка сейчас</span><span class="score" data-live="${score({c:T.checks.map((_,i)=>ev.c[i]?1:0)})}">${score({c:T.checks.map((_,i)=>ev.c[i]?1:0)})}<small>/ 5</small></span>${stars(score({c:T.checks.map((_,i)=>ev.c[i]?1:0)}))}</div>
    <label class="form" style="gap:6px;font-size:15px;font-weight:500">Отзыв студенту<textarea name="txt" required placeholder="Что получилось хорошо, что улучшить">${esc(ev.txt)}</textarea></label>
    <button class="btn" type="submit" style="justify-self:start">Сохранить оценку</button></form>`;
}
