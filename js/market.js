// ---------- лента заданий: поиск, фильтры, сортировка (без DOM) ----------
// Зачем файл: вся логика выбора заданий для ленты в чистых функциях, чтобы её можно было проверить тестом.
// Порядок «Для вас» перенесён из feed.js (fit, список в обратном порядке и сортировка по fit) без изменений.
// Вход tasks: S.tasks в порядке базы (старые первыми). Все функции возвращают новые массивы и объекты.
//
// f (фильтры): {q:'', dir:'Все'|'Для вас'|<направление>, rw:[]|['money','intern','review'], min:0, due:''|'d3'|'d7'|'more',
//   status:''|'open'|'done'|'todo', saved:false, sort:'for-you'|'new'|'soon'|'sum'|'popular'|'less'}.
// ctx: {tplOf, ints:[], prefs, subs:[{task}], fav, names:dir=>[строки для поиска], now:мс, ex:false, all:false, proj:false}
const MK_MINE='Для вас',MK_RW=['money','intern','review'];

// Сегодня по времени Казахстана (UTC+5), как todayKZ в core.js.
const mkToday=now=>new Date((now??Date.now())+5*36e5).toISOString().slice(0,10);
// Дней до срока; NaN, если срока нет (как в feed.js: сравнения с NaN ложны).
const mkDays=(dl,now)=>dl?Math.round((new Date(dl)-new Date(mkToday(now)))/864e5):NaN;
const mkNorm=s=>String(s??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const mkUnesc=s=>String(s??'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const mkInfo=(t,c)=>c.tplOf?c.tplOf(t):{dir:t.dir||'Другое',title:t.title||'',checks:t.criteria||[]};
const mkFav=c=>c.fav||(typeof fav!=='undefined'?fav:{has:()=>false});
const mkSubbed=c=>new Set((c.subs||[]).map(s=>s.task));

// Задание из старой функции fit (feed.js): награда важнее срока, срок важнее объёма. Примеры и анкета без ответов дают 0.
function mkFit(t,c){
  const p=c.prefs;if(!p||t.ex)return 0;
  const d=mkDays(t.dl,c.now);
  return (p.goal===t.rw?4:0)+(p.pace==='low'&&d>=7||p.pace==='high'&&d<7?2:0)+(p.level==='new'&&mkInfo(t,c).checks.length<=4?1:0);
}
// Метка «Вам подходит»: интерес студента и fit от 4 (suits из feed.js).
const mkSuits=(t,c)=>(c.ints||[]).includes(mkInfo(t,c).dir)&&mkFit(t,c)>=4;

// Фильтры по умолчанию: у студента с интересами «Для вас», иначе «Все» (curFilter из feed.js).
const mkDefault=c=>{const my=!!(c&&c.ints&&c.ints.length);return {q:'',dir:my?MK_MINE:'Все',rw:[],min:0,due:'',status:'',saved:false,sort:my?'for-you':'new'}};
const mkCur=(f,c)=>{const d=f&&f.dir;return !d||(d===MK_MINE&&!(c.ints||[]).length)?((c.ints||[]).length?MK_MINE:'Все'):d};
const mkOpen=(t,c)=>c.all||(!t.closed&&!(t.dl&&!t.ex&&t.dl<mkToday(c.now))&&(c.proj||!t.proj)&&(t.rev||'approved')==='approved');

// Текст для поиска: название, компания, описание, направление (ключ и названия на обоих языках).
function mkText(t,c){
  const T=mkInfo(t,c),names=c.names?c.names(T.dir):[];
  return mkNorm([mkUnesc(T.title),t.co,t.about,T.dir,t.dir,...[].concat(names),...[].concat(c.alt?c.alt(t):[])].join(' '));
}
// Одно условие за раз; skip: имя фильтра, который не применять (для подсчётов).
function mkPass(t,f,c,skip,sub,favs){
  const T=mkInfo(t,c);
  if(skip!=='dir'){const d=mkCur(f,c);if(d!=='Все'&&(d===MK_MINE?!(c.ints||[]).includes(T.dir):T.dir!==d))return false}
  if(skip!=='rw'&&f.rw&&f.rw.length&&!f.rw.includes(t.rw))return false;
  if(skip!=='min'&&f.min>0&&!(t.rw==='money'&&t.amt>=f.min))return false;
  if(skip!=='due'&&f.due){
    const d=mkDays(t.dl,c.now);
    if(!isFinite(d)||(f.due==='d3'?d>3:f.due==='d7'?d>7:f.due==='more'?d<=7:false))return false;
  }
  if(skip!=='status'&&f.status){
    if(f.status==='done'&&!sub.has(t.id)||f.status==='todo'&&sub.has(t.id)||f.status==='open'&&(t.closed||t.dl&&t.dl<mkToday(c.now)))return false;
  }
  if(skip!=='saved'&&f.saved&&!favs.has(t.id))return false;
  if(skip!=='q'){const w=mkNorm(f.q).split(' ').filter(Boolean);if(w.length){const h=mkText(t,c);if(!w.every(x=>h.includes(x)))return false}}
  return true;
}
// Отбор. Порядок входа сохраняется. Закрытые, на проверке, проекты команд и примеры отсекаются, пока ctx не разрешит.
function mkFilter(tasks,f,ctx,skip){
  const c=ctx||{};f=f||{};
  const sub=mkSubbed(c),fv=mkFav(c),favs={has:id=>fv.has(id)};
  return (tasks||[]).filter(t=>t&&(c.ex||!t.ex)&&mkOpen(t,c)&&mkPass(t,f,c,skip,sub,favs));
}
// Задания других направлений под «Для вас» (блок «Другие направления»), новые первыми.
const mkRest=(tasks,f,ctx)=>{
  const c=ctx||{};
  return mkCur(f,c)===MK_MINE?(tasks||[]).filter(t=>t&&!t.ex&&mkOpen(t,c)&&!(c.ints||[]).includes(mkInfo(t,c).dir)).slice().reverse():[];
};
// Примеры: под настоящими, пока их в выдаче меньше 6 и нет фильтров кроме направления (PAGE_STRUCTURE, раздел 2).
function mkExamples(examples,f,ctx,real){
  const c=ctx||{};f=f||{};
  if(real>=6||mkNorm(f.q)||(f.rw&&f.rw.length)||f.min>0||f.due||f.status||f.saved)return [];
  const cur=mkCur(f,c);
  return (examples||[]).filter(t=>cur==='Все'||(cur===MK_MINE?(c.ints||[]).includes(mkInfo(t,c).dir):mkInfo(t,c).dir===cur)).filter(t=>!t.only||cur===mkInfo(t,c).dir);
}

// Сортировка. Сначала обратный порядок (новые первыми), затем устойчивая сортировка по ключу.
function mkSort(tasks,how,ctx){
  const c=ctx||{},a=(tasks||[]).slice().reverse(),k={
    'for-you':t=>-mkFit(t,c),
    soon:t=>t.dl?t.dl:'9999',
    sum:t=>-(t.rw==='money'?t.amt||0:-1),
    popular:t=>-(t.n||0),
    less:t=>t.n||0
  }[how==='fit'?'for-you':how];
  if(!k)return a; // «Новые»: порядок уже обратный
  return a.sort((x,y)=>{const p=k(x),q=k(y);return p<q?-1:p>q?1:0});
}

// Подсчёты для подписей фильтров: у каждого фильтра свои числа при остальных включённых.
function mkCounts(tasks,f,ctx){
  const c=ctx||{};f=f||{};
  const n=(skip,g)=>mkFilter(tasks,f,c,skip).filter(g||(()=>true)).length;
  const dir={},d0=mkFilter(tasks,f,c,'dir');
  d0.forEach(t=>{const d=mkInfo(t,c).dir;dir[d]=(dir[d]||0)+1});
  dir[MK_MINE]=d0.filter(t=>(c.ints||[]).includes(mkInfo(t,c).dir)).length;
  dir['Все']=d0.length;
  const rw={};MK_RW.forEach(r=>rw[r]=n('rw',t=>t.rw===r));
  const due={d3:0,d7:0,more:0},dl=mkFilter(tasks,f,c,'due');
  dl.forEach(t=>{const d=mkDays(t.dl,c.now);if(!isFinite(d))return;if(d<=3)due.d3++;if(d<=7)due.d7++;else due.more++});
  const sub=mkSubbed(c),st=mkFilter(tasks,f,c,'status');
  return {total:mkFilter(tasks,f,c).length,dir,rw,due,
    status:{open:st.filter(t=>!(t.closed||t.dl&&t.dl<mkToday(c.now))).length,done:st.filter(t=>sub.has(t.id)).length,todo:st.filter(t=>!sub.has(t.id)).length},
    saved:n('saved',t=>mkFav(c).has(t.id))};
}

// Выбранные фильтры в виде «чипов»: {k:'rw',v:'money',label}. Направление и сортировка чипами не бывают.
function mkChips(f){
  f=f||{};const out=[],RW={money:L('Оплата'),intern:L('Стажировка'),review:L('Отзыв и кейс')};
  const q=String(f.q??'').replace(/\s+/g,' ').trim();
  if(q)out.push({k:'q',v:q,label:L`Поиск: «${q}»`});
  (f.rw||[]).forEach(r=>out.push({k:'rw',v:r,label:RW[r]||r}));
  if(f.min>0)out.push({k:'min',v:f.min,label:L`Оплата от ${Number(f.min).toLocaleString('ru-RU').replace(/,/g,' ')} ₸`});
  if(f.due)out.push({k:'due',v:f.due,label:{d3:L('До 3 дней'),d7:L('До 7 дней'),more:L('Больше 7 дней')}[f.due]||f.due});
  if(f.status)out.push({k:'status',v:f.status,label:{open:L('Открыто'),done:L('Сдано мной'),todo:L('Не сдано')}[f.status]||f.status});
  if(f.saved)out.push({k:'saved',v:true,label:L('Сохранённые')});
  return out;
}
// Фильтры без одного чипа (кнопка ×).
function mkDrop(f,chip){
  const g={...f};
  if(chip.k==='rw')g.rw=(f.rw||[]).filter(x=>x!==chip.v);
  else g[chip.k]=chip.k==='min'?0:chip.k==='saved'?false:'';
  return g;
}
// «Сбросить всё»: чипы очищены, направление и сортировка остаются.
const mkReset=f=>({...f,q:'',rw:[],min:0,due:'',status:'',saved:false});

// Пустая выдача. st: {loaded, total: настоящих заданий в ленте вообще, shown: найдено, rest: сколько в «Другие направления»}.
// Возвращает null, если показывать нечего. btn: 'reset' (сбросить всё), 'all' (все направления) или ''.
function mkEmpty(f,ctx,st){
  f=f||{};const c=ctx||{},s=st||{};
  if(s.shown>0)return null;
  const cur=mkCur(f,c),chips=mkChips(f);
  if(!s.loaded)return {kind:'wait',icon:'inbox',title:'',text:'',btn:''};
  if(chips.length){
    const fv=mkFav(c);
    if(chips.length===1&&chips[0].k==='saved'&&fv.count&&!fv.count())
      return {kind:'saved',icon:'bookmark',title:L('Вы ещё ничего не сохраняли'),text:L('Нажмите «Сохранить» на карточке'),btn:''};
    return {kind:'search',icon:'search',title:L('Ничего не найдено'),text:L('Попробуйте убрать часть фильтров или изменить запрос.'),btn:'reset'};
  }
  if(cur===MK_MINE)return {kind:'mine',icon:'search',title:L('По вашим интересам пока нет заданий'),
    text:L('Как только появятся, они будут здесь первыми.')+(s.rest?L(' Ниже задания других направлений, их тоже можно брать.'):L(' Ниже примеры.')),btn:''};
  if(cur==='Все')return {kind:'none',icon:'inbox',title:L('Настоящих заданий пока нет'),text:L('Компании Казахстана скоро разместят первые. Ниже примеры: по ним видно, какими будут задания.'),btn:''};
  return {kind:'dir',icon:'search',title:L('В направлении «')+L(cur)+L('» пока нет заданий'),text:L('Загляните в другие направления или посмотрите примеры ниже.'),btn:'all'};
}
