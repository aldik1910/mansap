// Карта профессии: какие навыки студент уже доказал работами и какое задание взять дальше. Без ИИ.
// Скрипт страницы закрыт от остальных файлов, поэтому всё нужное он передаёт сюда сам: mansapCareer(api).
// st() отдаёт свежие S и prefs. Возвращает {html, set, pick}.
window.mansapCareer=({$,ic,esc,ask,q,sb,ints,live,tplOf,score,fit,rwText,fdate,sync,toast,errText,EXAMPLES,DIR,INTL,st})=>{
// ключ: [иконка, название, о чём работа, шаги [направление, зачем оно в этой профессии]]. Ключ хранит база: не переименовывать.
const JOBS={
  smm:['megaphone','SMM-менеджер','Ведёт соцсети бизнеса',[['SMM','Планировать и вести посты'],['Тексты','Писать коротко и понятно'],['Дизайн','Делать картинки к постам'],['Видео','Снимать и монтировать ролики'],['Реклама','Приводить новых клиентов']]],
  design:['palette','Графический дизайнер','Делает логотипы, афиши и оформление',[['Дизайн','Собрать логотип или афишу'],['Презентации','Держать единый стиль на многих слайдах'],['Фото','Готовить снимки для макетов'],['Анимация','Оживлять логотипы и баннеры']]],
  web:['globe','Веб-разработчик','Создаёт сайты',[['Сайт','Собрать первую рабочую страницу'],['IT','Писать код и скрипты'],['Дизайн','Понимать макеты и вёрстку'],['Тестирование','Находить ошибки до клиента']]],
  mobile:['smartphone','Разработчик приложений','Делает приложения для телефона',[['IT','Писать понятный код'],['Приложения','Собрать прототип или приложение'],['Дизайн','Делать удобные экраны'],['Тестирование','Проверять на разных телефонах']]],
  bots:['bot','Разработчик ботов и ИИ','Автоматизирует заявки и ответы',[['IT','Писать скрипты'],['Боты и ИИ','Запустить бота для бизнеса'],['Таблицы','Хранить и считать данные'],['Тестирование','Проверять все ответы бота']]],
  games:['gamepad-2','Разработчик игр','Придумывает и собирает игры',[['IT','Программировать механику'],['Игры','Довести мини-игру до конца'],['3D','Делать модели и предметы'],['Анимация','Оживлять героев и экраны'],['Тестирование','Находить ошибки в игре']]],
  qa:['bug','Тестировщик','Находит ошибки в сайтах и приложениях',[['Тестирование','Описывать ошибки по шагам'],['Таблицы','Вести списки проверок'],['Сайт','Понимать, как устроены сайты'],['Приложения','Понимать, как устроены приложения']]],
  analyst:['chart-column','Аналитик','Помогает бизнесу решать по цифрам',[['Таблицы','Считать формулами и сводить данные'],['Исследования','Собирать данные и делать вывод'],['Презентации','Показывать выводы понятно'],['IT','Автоматизировать расчёты']]],
  video:['video','Видеограф','Снимает и монтирует ролики',[['Фото','Чувствовать кадр и свет'],['Видео','Смонтировать готовый ролик'],['Аудио','Делать чистый звук'],['Анимация','Добавлять титры и графику']]],
  motion:['box','3D- и моушн-дизайнер','Делает модели и движущуюся графику',[['Дизайн','Знать композицию и цвет'],['3D','Собрать точную модель'],['Анимация','Делать плавное движение'],['Видео','Собирать всё в ролик']]],
  marketing:['target','Интернет-маркетолог','Приводит клиентов из интернета',[['Исследования','Изучать рынок и конкурентов'],['Тексты','Объяснять выгоду словами'],['Реклама','Запускать объявления'],['SEO','Поднимать сайт в поиске'],['Презентации','Защищать план перед бизнесом']]],
  writer:['file-text','Копирайтер','Пишет тексты для сайтов и соцсетей',[['Тексты','Писать ясно и без ошибок'],['SMM','Писать посты'],['SEO','Писать для поиска'],['Переводы','Работать на двух языках']]],
  support:['wrench','Специалист IT-поддержки','Настраивает технику и сервисы',[['IT-помощь','Настроить сервис и написать инструкцию'],['Таблицы','Вести учёт техники и заявок'],['Тестирование','Находить причину сбоя'],['Сайт','Поддерживать сайт в порядке']]]
};
const PASS=4,ICON={done:'check',wait:'clock'};
let seen='';
const job=()=>{const k=st().prefs?.career;return Object.hasOwn(JOBS,k||'')?k:''};
const on=()=>!!st().prefs&&'career' in st().prefs;
// Мои работы по направлениям: лучшая оценка и есть ли решение на проверке.
function proof(){
  const {S}=st(),m={};
  S.subs.filter(s=>s.stId===S.user.id).forEach(s=>{
    const t=S.tasks.find(x=>x.id===s.task);if(!t)return;
    const p=m[tplOf(t).dir]??={best:null,co:'',wait:false};
    // Завершили без победителя и не оценили: ждать уже нечего.
    if(!s.ev){if(!t.out)p.wait=true}else{const r=score(s.ev);if(p.best===null||r>p.best){p.best=r;p.co=t.co}}
  });
  return m;
}
// Шаги с состоянием: done, wait, next (первый свободный), ahead.
function steps(k){
  const m=proof();let next=false;
  return JOBS[k][3].map(([d,why])=>{
    const p=m[d]||{best:null,wait:false};
    const s=p.best>=PASS&&p.best!==null?'done':p.wait?'wait':next?'ahead':(next=true,'next');
    return {d,why,s,best:p.best,co:p.co};
  });
}
// Открытые задания направления, которые студент ещё не сдавал: сначала подходящие по ответам опроса.
function open(d){
  const {S}=st(),mine=new Set(S.subs.filter(s=>s.stId===S.user.id).map(s=>s.task));
  return S.tasks.filter(t=>live(t)&&!mine.has(t.id)&&tplOf(t).dir===d).sort((a,b)=>fit(b)-fit(a)||(a.dl<b.dl?-1:1));
}
// Ближе те профессии, где больше доказанных шагов и совпадений с интересами.
function ranked(){
  const m=proof(),my=ints();
  return Object.keys(JOBS).map(k=>({k,n:JOBS[k][3].reduce((n,[d],i)=>n+(m[d]?.best>=PASS?3:0)+(my.includes(d)?(i?1:2):0),0)})).sort((a,b)=>b.n-a.n);
}
const label=x=>x.s==='done'?`${x.best} из 5 · ${esc(x.co)}`:x.s==='wait'?'Работа на проверке':x.best!==null?`Пока ${x.best} из 5, нужно от ${PASS}`:x.why;
function nextCard(l){
  const x=l.find(s=>s.s==='next');
  if(!x)return l.every(s=>s.s==='done')
    ?`<div class="cr-next"><div><b>Все шаги доказаны работами</b><p class="mut">Отправьте ссылку на портфолио работодателю или выберите ещё одну профессию.</p></div></div>`
    :`<div class="cr-next"><div><b>Ждём оценку компании</b><p class="mut">Когда работу оценят, карта обновится сама.</p></div><a class="btn sm ghost" href="#tasks">Другие задания</a></div>`;
  const t=open(x.d)[0],e=!t&&EXAMPLES.find(y=>tplOf(y).dir===x.d);
  return `<div class="cr-next"><div><b>Следующий шаг: ${INTL[x.d]}</b><p>${x.why}</p><p class="mut">${t?`${tplOf(t).title} · ${esc(t.co)} · ${esc(rwText(t))} · до ${fdate(t.dl)}`:'Открытых заданий пока нет. Посмотрите пример, чтобы подготовиться.'}</p></div>${t?`<button type="button" class="btn sm" data-task="${esc(t.id)}">Открыть задание</button>`:e?`<button type="button" class="btn sm ghost" data-task="${esc(e.id)}">Посмотреть пример</button>`:''}</div>`;
}
function html(){
  if(!on())return '';
  const k=job();
  if(!k)return `<section class="panel cr" id="career" aria-labelledby="cr-h"><div class="cr-top"><div><span class="ico tone-stu">${ic('graduation-cap')}</span><div><h3 id="cr-h" tabindex="-1">Кем вы хотите стать?</h3><p class="mut">Выберите профессию: покажем, что уже доказано работами и какое задание взять дальше.</p></div></div></div>
    <div class="cr-pick">${ranked().slice(0,3).map(({k})=>`<button type="button" class="btn sm ghost" data-act="career-set" data-id="${k}">${ic(JOBS[k][0],'s16')}${JOBS[k][1]}</button>`).join('')}<button type="button" class="btn sm" data-act="career">Все профессии</button></div></section>`;
  const l=steps(k),n=l.filter(x=>x.s==='done').length,key=k+n,draw=key!==seen;seen=key;
  const say={done:'Доказано',wait:'На проверке',next:'Следующий шаг',ahead:'Впереди'};
  return `<section class="panel cr${draw?' draw':''}" id="career" aria-labelledby="cr-h">
    <div class="cr-top"><div><span class="ico tone-stu">${ic(JOBS[k][0])}</span><div><h3 id="cr-h" tabindex="-1">${JOBS[k][1]}</h3><p class="mut">Доказано ${n} из ${l.length}. Карту видите только вы</p></div></div><button type="button" class="btn sm ghost" data-act="career">Сменить</button></div>
    <ol class="cr-map">${l.map((x,i)=>{const o=x.s==='ahead'?open(x.d)[0]:null;return `<li class="cr-s ${x.s}" style="--n:${i}"><span class="cr-dot">${ic(ICON[x.s]||DIR[x.d].i)}</span><div><span class="sr">${say[x.s]}: </span><b>${INTL[x.d]}</b><small>${label(x)}</small>${o?`<button type="button" class="swap" data-task="${esc(o.id)}" aria-label="Открыть задание: ${INTL[x.d]}">Есть задание</button>`:''}</div></li>`}).join('')}</ol>
    ${nextCard(l)}
    <p class="mut cr-note">Шаг засчитан, когда компания оценила работу на ${PASS} или выше. Порядок шагов любой. Это подсказка для портфолио, а не диплом: в профессии пригодятся и другие знания.</p></section>`;
}
const store=async v=>{await q(sb.rpc('save_career',{p_career:v}));if(st().prefs)st().prefs.career=v};
const show=()=>{const h=$('cr-h');if(!h)return;h.focus({preventScroll:true});$('career').scrollIntoView({block:'nearest'})};
async function set(k,b){
  if(b)b.disabled=true;
  try{await store(k);await sync(true);show()}catch(e){if(b)b.disabled=false;toast(errText(e))}
}
function pick(){
  const cur=job(),r=ranked();
  ask({title:'Кем вы хотите стать?',ok:'Показать карту',done:'Карта готова',no:cur?'Убрать карту':'',skip:()=>set(null),
    body:`<p class="mut">Сначала профессии, которые ближе к вашим работам и интересам. Выбор можно менять сколько угодно.</p><div class="checks pick" role="radiogroup" aria-label="Профессия">${r.map(({k,n},i)=>`<label class="tone-${i%2?'biz':'stu'}"><input type="radio" name="job" value="${k}" ${k===cur?'checked':''}><span class="ico">${ic(JOBS[k][0])}</span><span>${JOBS[k][1]}<small class="mut">${JOBS[k][2]}</small></span></label>`).join('')}</div>`,
    step:f=>{if(f.querySelector('[name=job]:checked'))return false;$('a-err').textContent='Выберите профессию';$('a-err').hidden=false;return true},
    run:f=>store(f.querySelector('[name=job]:checked').value),after:show});
}
return {html,set,pick};
};
