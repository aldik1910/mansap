// ---------- карточки и разделы ----------
const score=ev=>ev?Math.round(ev.c.reduce((a,b)=>a+b,0)/ev.c.length*50)/10:null;
const subsOf=tid=>S.subs.filter(s=>s.task===tid);
const stars=r=>L`<span class="stars" role="img" aria-label="${r??0} из 5">${[1,2,3,4,5].map(k=>`<svg class="i${k<=Math.round(r||0)?' on':''}" aria-hidden="true"><use href="img/icons.svg#star"/></svg>`).join('')}</span>`;
const scoreHtml=r=>`<span class="score">${r}<small>/ 5</small></span>`;
const shown=new Set();
const winPill=id=>{const f=!shown.has(id);shown.add(id);return L`<span class="pill solid tone-biz win${f&&window.MOTION?' shine':''}">${ic('trophy','s16')}Победитель</span>`};
const rwText=t=>t.rw==='money'?money(t.amt):RW[t.rw]||RW.review;
let loadErr=false;
const waiting=()=>loadErr?empty('inbox',L('Не удалось загрузить задания'),L('Проверьте интернет и попробуйте ещё раз.'),L('<button type="button" class="btn sm ghost" data-act="reload">Повторить</button>')):L`<div class="empty load" role="status" style="grid-column:1/-1">Загружаем задания…</div>`;

function tplCard(t,btn){
  const D=DIR[t.dir],sel=btn&&selTpl===t.id,n=t.checks.length;
  return L`<button type="button" class="tplc tone-${D.c}${sel?' sel':''}" data-tpl="${t.id}"${btn?` aria-pressed="${sel}"`:''}>
    <span class="top"><span><span class="ico">${ic(D.i)}</span>${dirPill(t.dir)}</span></span>
    <h3>${t.title}</h3><p>${t.res}</p>
    <span class="cl">${ic('check','s16')}${n} ${plural(n,L('пункт'),L('пункта'),L('пунктов'))} в чек-листе</span>
    <span class="go">${btn?(sel?L('Выбран'):L('Выбрать шаблон')):L('Использовать шаблон')}${ic(sel?'check':'arrow-right','s16')}</span></button>`;
}
// Пункты своего чек-листа: каждый с новой строки.
const critList=()=>$('c-crit').value.split('\n').map(x=>x.trim()).filter(Boolean);
const critHtml=a=>a.map(c=>`<li>${ic('check','s16')}<span>${c}</span></li>`).join('');
function ownCard(plain){
  const sel=!plain&&selTpl==='own';
  return L`<button type="button" class="tplc tone-stu${sel?' sel':''}" data-tpl="own" aria-pressed="${sel}">
    <span class="top"><span><span class="ico">${ic('pencil-line')}</span><span class="pill tone-stu">Своё</span></span></span>
    <h3>С чистого листа</h3><p>Сами придумаете название, результат и чек-лист оценки.</p>
    <span class="cl">${ic('check','s16')}От 2 до 8 своих пунктов</span>
    <span class="go">${sel?L('Выбрано'):L('Создать своё')}${ic(sel?'check':'arrow-right','s16')}</span></button>`;
}
function taskCard(t){
  const T=tplOf(t),D=DIR[T.dir],n=t.n??subsOf(t.id).length;
  return `<button type="button" class="task tone-${D.c}" data-task="${esc(t.id)}">
    <span class="top"><span><span class="ico">${ic(D.i)}</span>${dirPill(T.dir)}</span><span class="mut" style="font-size:15px">${t.ex?L('Пример'):t.closed?L('Завершено'):L('до ')+fdate(t.dl)}</span></span>
    <h3>${T.title}</h3><span class="co">${esc(t.co)}</span>${suits(t)?L`<span class="fit">${ic('star','s16')}Вам подходит</span>`:''}
    <p>${esc(t.about)}</p>
    <span class="meta"><span class="rew">${ic(RWI[t.rw]||RWI.review)}${rwText(t)}</span><span class="mut">${t.ex?L('для примера'):n+' '+plural(n,L('решение'),L('решения'),L('решений'))}</span></span></button>`;
}

function renderHome(){
  $('home-tpl').innerHTML=TPL.map(t=>tplCard(t,false)).join('');
  const real=S.tasks.filter(live).slice(-3).reverse();
  const open=loaded&&real.length<3?real.concat(EXAMPLES.slice(0,3-real.length)):real;
  $('home-tasks').innerHTML=open.length?open.map(taskCard).join(''):waiting();
  window.reveal?.($('home-tpl'));if(open.length)window.reveal?.($('home-tasks'))
}
