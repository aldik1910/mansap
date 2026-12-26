// Чат-помощник в опросе студента. Вопросы и кнопки ведёт сайт, поэтому опрос работает и без ИИ.
// Свободный текст разбирает ИИ через скрипт Google (действие ai_chat), а без него простые правила.
// Скрипт страницы закрыт от остальных файлов, поэтому всё нужное он передаёт сюда сам: mansapChat(api).
// st() отдаёт свежие S, prefs, contact и dbDirs: страница их заменяет. Возвращает askChat(first).
window.mansapChat=({$,sb,q,ic,esc,ask,ints,live,tplOf,sync,toast,errText,saveSurvey,askInterests,aiPing,SURVEY,DG,DIR,INTL,INTS,OWN,MAIL_URL,st})=>{
const CH_LIKES=[
  ['palette',L('Рисовать и придумывать'),['Дизайн','Презентации','Анимация']],
  ['camera',L('Снимать и монтировать'),['Фото','Видео']],
  ['file-text',L('Писать и объяснять'),['Тексты','SMM','Переводы']],
  ['code',L('Разбираться в технике'),['IT','Сайт','Тестирование']],
  ['table',L('Считать и сравнивать'),['Таблицы','Исследования']],
  ['megaphone',L('Общаться и продвигать'),['SMM','Реклама']]
];
const CH_HELP={
  dirs:L('Направление это вид работы. Например, SMM это посты и ведение соцсетей, SEO помогает сайту найтись в поиске, тестирование ищет ошибки в сайтах. Выберите то, что хочется попробовать: опыт не обязателен.'),
  goal:L('«Заработать»: победителю платят. «Стажировка»: лучших зовут к себе. «Портфолио»: вы получаете оценку и отзыв компании, которые видны по ссылке.'),
  level:L('Это нужно только для порядка в ленте. Новичкам сначала покажем задания покороче. Компании ваш ответ не видят.'),
  pace:L('По этому ответу подберём сроки. Если времени мало, сначала покажем задания, где до сдачи неделя и больше.')
};
const CH_DIRK=[[/рису|дизайн|красив|логотип/i,'Дизайн'],[/фотк|фотограф|фотоаппарат|снима(ю|ть) фото/i,'Фото'],[/монтир|монтаж|видео|тик-?ток|tiktok|reels|рилс/i,'Видео'],[/(люблю|нравится|умею|хочу) пис|пишу|сочиня|стать[ию]/i,'Тексты'],[/\bкод|программир|технолог|python|питон/i,'IT'],[/английск|казахск|перевод|языки/i,'Переводы'],[/инстаграм|instagram|соцсет|smm|смм/i,'SMM'],[/excel|эксел|таблиц|цифр/i,'Таблицы']];
const CH_RULE={
  goal:[[/заработ|деньг|оплат|платн/i,'money'],[/стаж|устроит/i,'intern'],[/портфолио|отзыв|опыт/i,'review']],
  level:[[/нович|начина|без опыт|нет опыт|никогда|ничего/i,'new'],[/клиент|заказ|фриланс|работал/i,'pro'],[/учеб|для себя|школ|вуз|универ/i,'some']],
  pace:[[/мало|чуть|почти нет/i,'low'],[/много|весь день|каждый день/i,'high']]
};
let ch=null;
const chOpt=k=>SURVEY.find(x=>x[0]===k)[3];
const chName=(k,v)=>chOpt(k).find(x=>x[0]===v)?.[2]||L('Не важно');

function askChat(first){
  const me=ch={first,uid:st().S.user.id,step:'',dirs:new Set(ints()),ans:{},log:[],group:'',wait:false,pending:'',ai:false,off:!!st().contact?.minor};
  ask({title:L('Помощник по заданиям'),ok:L('Отправить'),done:L('Готово. Подходящие задания теперь первые в ленте'),no:first?L('Пропустить'):'',
    skip:async()=>{try{await saveSurvey([]);await sync(true)}catch(e){toast(errText(e))}},
    body:L`<div class="ch-log" id="ch-log" role="log" aria-live="polite" tabindex="0" aria-label="Переписка с помощником"></div><div class="ch-q" id="ch-q"></div>
      <input type="text" id="ch-t" maxlength="500" autocomplete="off" aria-label="Ваш ответ" placeholder="Или напишите своими словами">
      <div class="ch-links"><button type="button" class="swap" data-ch="form">Ответить обычной анкетой</button><button type="button" class="swap" data-ch="ai-off" id="ch-off"${st().prefs?.ai?'':' hidden'}>Отключить ИИ</button></div>`,
    step:()=>{if(me.step==='end')return false;const t=$('ch-t').value.trim();if(t)chSend(t);else $('ch-t').focus();return true},
    run:()=>saveSurvey([...me.dirs],me.ans)});
  $('ch-log').focus();
  aiPing().then(r=>{me.ai=r.chat===true});
  chSay(L('Привет! Помогу найти задания, которые вам подойдут. Это займёт около минуты.'));
  chAsk('dirs');
}
const chLive=me=>ch===me&&$('dlg').open&&!!$('ch-log')&&st().S.user?.id===me.uid;
function chSay(text,o={}){
  const el=document.createElement('div');el.className='ch-m '+(o.me?'me':'bot');
  el.innerHTML=(o.ai?L`<small>${ic('sparkles','s16')}Ответ ИИ</small>`:'')+(o.html||`<span>${esc(text)}</span>`);
  $('ch-log').append(el);$('ch-log').scrollTop=$('ch-log').scrollHeight;
  if(text)ch.log.push({me:!!o.me,t:text.slice(0,300)});
  return el;
}
const chBtn=(k,v,l,i,x='')=>`<button type="button" class="ch-b ${x}" data-ch="${k}" data-v="${esc(v)}">${i?ic(i,'s16'):''}${l}</button>`;
// Кнопки под перепиской. Нажатая кнопка попадает в переписку как ответ студента.
function chDraw(){
  const k=ch.step,q=$('ch-q'),help=chBtn('help','',L('Объясните'),'circle-help','quiet');let h='';
  if(ch.pending)h=chBtn('ok','',L('Мне есть 18, согласен(на)'),'check','main')+chBtn('no','',L('Мне нет 18'))+chBtn('no','',L('Не хочу ИИ'));
  else if(k==='dirs'&&ch.group==='likes')h=CH_LIKES.map(([i,l],n)=>chBtn('like',n,l,i)).join('')+chBtn('group','',L('Назад к списку'),'arrow-left','quiet');
  else if(k==='dirs'&&ch.group){
    const o=DG.find(g=>g[0]===ch.group)[1];
    h=Object.keys(o).filter(d=>st().dbDirs.includes(d)).map(d=>`<button type="button" class="ch-b" data-ch="dir" data-v="${d}" aria-pressed="${ch.dirs.has(d)}">${ic(DIR[d].i,'s16')}${INTL[d]}</button>`).join('')+chBtn('group','',L('Другие группы'),'arrow-left','quiet')+chBtn('dirs-ok','',L('Готово'),'check','main');
  }else if(k==='dirs')h=DG.map(([g],n)=>chBtn('group',g,g,['code','palette','megaphone'][n])).join('')+chBtn('group','likes',L('Помогите выбрать'),'sparkles')+(ch.dirs.size?chBtn('dirs-ok','',L`Дальше, выбрано: ${ch.dirs.size}`,'check','main'):'')+help;
  else if(k==='end')h=chBtn('fix','',L('Исправить'),'pencil-line');
  else h=chOpt(k).map(([v,i,l])=>chBtn('ans',v,l,i)).join('')+chBtn('ans','',L('Не важно'),'','quiet')+help;
  q.innerHTML=h;chBusy(ch.wait);
}
function chBusy(v){
  ch.wait=v;$('ch-q').querySelectorAll('button').forEach(b=>{b.disabled=v});
  $('ask-form').querySelector('[type=submit]').disabled=v;$('ch-log').setAttribute('aria-busy',v);
}
function chAsk(k){
  ch.step=k;ch.group='';
  chSay(k==='dirs'?L('Чем вам нравится заниматься? Выберите группу или расскажите своими словами.'):SURVEY.find(x=>x[0]===k)[1]);
  chDraw();
}
function chNext(){
  if(!ch.dirs.size)return chAsk('dirs');
  const k=SURVEY.map(x=>x[0]).find(x=>ch.ans[x]===undefined);
  if(k)return chAsk(k);
  ch.step='end';const n=st().S.tasks.filter(t=>live(t)&&ch.dirs.has(tplOf(t).dir)).length;
  chSay('',{html:L`<span>Вот что я понял. Всё верно?</span><dl class="ch-sum"><dt>Интересы</dt><dd>${[...ch.dirs].map(d=>INTL[d]).join(', ')}</dd><dt>Цель</dt><dd>${chName('goal',ch.ans.goal)}</dd><dt>Опыт</dt><dd>${chName('level',ch.ans.level)}</dd><dt>Время</dt><dd>${chName('pace',ch.ans.pace)}</dd></dl>`});
  chSay(n?L`Открытых заданий по вашим интересам: ${n}. Сохраните, и они станут первыми в ленте.`:L('Открытых заданий по этим интересам пока нет. Сохраните ответы: новые задания покажем первыми, а пока посмотрите примеры.'));
  $('ch-t').hidden=true;$('ask-form').querySelector('[type=submit]').textContent=L('Сохранить');chDraw();
}
// Берём только то, что сайт знает: чужие направления и значения отбрасываем.
function chTake(a){
  let n=0;
  (a.dirs||[]).forEach(d=>{if(INTS.includes(d)&&st().dbDirs.includes(d)&&!ch.dirs.has(d)){ch.dirs.add(d);n++}});
  SURVEY.forEach(([k,,,o])=>{if(a[k]&&o.some(x=>x[0]===a[k])){ch.ans[k]=a[k];n++}});
  return n;
}
const chDone=()=>ch.step==='dirs'?ch.dirs.size>0:ch.ans[ch.step]!==undefined;
function chSend(t){
  if(ch.wait||ch.pending)return;
  $('ch-t').value='';chSay(t,{me:true});
  if(!ch.ai||ch.off)return chRules(t);
  if(st().prefs?.ai)return chAi(t);
  ch.pending=t;
  chSay(L('Ваш текст может прочитать ИИ: так я лучше вас пойму. Сообщения уйдут в сервис Groq за пределами Казахстана, мы их не сохраняем. Не пишите имя, телефон и другие личные данные. Это только с 18 лет, иначе отвечайте кнопками или анкетой.'));
  chDraw();
}
// Без ИИ: ключевые слова. Не поняли, значит предлагаем кнопки.
function chRules(t){
  const k=ch.step,a={};
  if(k==='dirs')a.dirs=[...new Set([...CH_DIRK.filter(x=>x[0].test(t)).map(x=>x[1]),...INTS.filter(d=>OWN[d]?.k.test(t))])].slice(0,4);
  else{
    a[k]=CH_RULE[k].find(x=>x[0].test(t))?.[1];
    const h=k==='pace'&&t.match(/\d+/);if(h)a.pace=+h[0]<=3?'low':+h[0]<=7?'mid':'high';
  }
  // Вопрос или «не люблю» правила не разберут: объясняем и оставляем выбор за студентом.
  if(/\?|не знаю|не понима|что такое|помоги/i.test(t)){chSay(CH_HELP[k]);return chDraw()}
  if(!/(^|[^а-яё])не([^а-яё]|$)/i.test(t)&&chTake(a)){chSay(L('Понял: ')+(k==='dirs'?a.dirs.map(d=>INTL[d]).join(', '):chName(k,a[k]).toLowerCase())+'.');return chNext()}
  chSay(L('Не уверен, что правильно понял. Выберите подходящую кнопку.'));chDraw();
}
async function chAi(t){
  const me=ch;chBusy(true);
  const dots=chSay('',{html:L('<span class="sr">Помощник печатает</span><span class="ch-dots" aria-hidden="true"><i></i><i></i><i></i></span>')});
  let r;
  try{
    const {data:{session}}=await sb.auth.getSession();
    r=await(await fetch(MAIL_URL,{method:'POST',signal:AbortSignal.timeout?.(25000),body:JSON.stringify({action:'ai_chat',lang:L.lang,jwt:session?.access_token,chat:{step:me.step,text:t,dirs:st().dbDirs,state:{dirs:[...me.dirs],...me.ans},history:me.log.slice(-7,-1)}})})).json();
  }catch(e){r={ok:false}}
  if(!chLive(me))return;
  dots.remove();chBusy(false);
  if(!r.ok||!r.ai?.reply){
    if(r.error==='ai limit'||r.error==='not allowed')me.off=true;
    chSay(r.error==='ai limit'?L('На сегодня ответы ИИ закончились. Продолжим кнопками, это тоже быстро.'):L('ИИ сейчас не отвечает. Продолжим без него.'));
    return chRules(t);
  }
  chSay(r.ai.reply,{ai:true});
  // Следующий вопрос только если ответ на текущий получен: иначе студент просто спросил.
  if(chTake(r.ai)&&chDone())chNext();else chDraw();
}
async function chConsent(yes){
  const t=ch.pending,me=ch;ch.pending='';
  if(!yes){ch.off=true;chSay(L('Хорошо, обойдёмся без ИИ.'));return chRules(t)}
  chBusy(true);
  try{await q(sb.rpc('ai_consent',{p_yes:true}));if(st().prefs)st().prefs.ai=true}catch(e){me.off=true}
  if(!chLive(me))return;
  chBusy(false);$('ch-off').hidden=me.off;
  if(!me.off)return chAi(t);
  chSay(L('Не получилось включить ИИ. Продолжим без него.'));chRules(t);
}
// Отзыв согласия: база больше не пропустит сообщения этого студента к ИИ.
async function chOff(){
  const me=ch;chBusy(true);let ok=true;
  try{await q(sb.rpc('ai_consent',{p_yes:false}));if(st().prefs)st().prefs.ai=false}catch(e){ok=false}
  if(!chLive(me))return;
  me.off=true;chBusy(false);$('ch-off').hidden=ok;
  chSay(ok?L('ИИ отключён. Отвечайте кнопками или своими словами: ваш текст никуда не уйдёт.'):L('Не получилось отключить ИИ. Проверьте интернет и нажмите ещё раз. В этой переписке я его больше не использую.'));
}
$('dlg').addEventListener('click',e=>{
  const b=e.target.closest('[data-ch]');if(!b||!ch||ch.wait)return;
  const k=b.dataset.ch,v=b.dataset.v,say=()=>chSay(b.textContent.trim(),{me:true});
  if(k==='form')return askInterests(ch.first);
  if(k==='ai-off')return chOff();
  if(k==='fix')return askInterests(ch.first,{dirs:[...ch.dirs],...ch.ans});
  if(k==='dir'){ch.dirs.has(v)?ch.dirs.delete(v):ch.dirs.add(v);b.setAttribute('aria-pressed',ch.dirs.has(v));return}
  if(k==='group'){ch.group=v;chDraw();return $('ch-q').querySelector('button').focus()}
  if(k==='dirs-ok'){if(!ch.dirs.size)return chSay(L('Выберите хотя бы одно направление.'));chSay([...ch.dirs].map(d=>INTL[d]).join(', '),{me:true});chNext()}
  else if(k==='like'){say();chTake({dirs:CH_LIKES[v][2]});chSay(L('Тогда попробуйте: ')+CH_LIKES[v][2].filter(d=>ch.dirs.has(d)).map(d=>INTL[d]).join(', ')+'.');chNext()}
  else if(k==='help'){say();chSay(CH_HELP[ch.step]);chDraw()}
  else if(k==='ans'){say();ch.ans[ch.step]=v||null;chNext()}
  else if(k==='ok'||k==='no'){say();chConsent(k==='ok')}
  // Кнопка исчезла вместе с фокусом: возвращаем его к новым кнопкам.
  if(document.activeElement===document.body||!$('dlg').contains(document.activeElement))$('ch-q')?.querySelector('button')?.focus();
});
return askChat;
};
