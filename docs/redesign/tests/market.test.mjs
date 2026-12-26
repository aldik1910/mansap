// Тест логики ленты: js/fav.js, js/market.js, js/draft.js. Запуск: node docs/redesign/tests/market.test.mjs
// Файлы грузятся как классические скрипты через vm. Порядок «Для вас» сверяется с замороженной копией старого кода из js/feed.js.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const src=f=>fs.readFileSync(path.join(root,f),'utf8');
let ok=0,bad=0;
const t=(name,fn)=>{try{fn();ok++}catch(e){bad++;console.log('ПРОВАЛ:',name,'\n  ',e.message)}};
const eq=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);if(x!==y)throw new Error((m||'')+' ожидали '+y+', получили '+x)};

// Окружение: localStorage, пользователь S и подставные L, Date.
const mkStore=(init={},broken)=>{const m={...init};return {getItem:k=>{if(broken)throw new Error('denied');return k in m?m[k]:null},setItem:(k,v)=>{if(broken)throw new Error('quota');m[k]=String(v)},removeItem:k=>{delete m[k]},m}};
function env({store=mkStore(),user=null,now}={}){
  const sb={localStorage:store,L:(s,...v)=>Array.isArray(s)&&s.raw?s.reduce((a,x,i)=>a+v[i-1]+x):s,console,setTimeout,clearTimeout};
  sb.globalThis=sb;
  if(now!=null){const R=Date;sb.Date=class extends R{constructor(...a){a.length?super(...a):super(now.v)}static now(){return now.v}static parse(x){return R.parse(x)}static UTC(...a){return R.UTC(...a)}}}
  const c=vm.createContext(sb);
  vm.runInContext('let S={user:'+JSON.stringify(user)+'};',c);
  return {c,run:code=>vm.runInContext(code,c),load:f=>vm.runInContext(src(f),c,{filename:f})};
}
const day=n=>new Date(Date.now()+5*36e5+n*864e5).toISOString().slice(0,10);

// ---------- избранное ----------
t('fav: toggle/has/list/count, свежие первыми',()=>{
  const e=env();e.load('js/fav.js');
  eq(e.run('fav.toggle("a")'),true);e.run('fav.toggle("b")');
  eq(e.run('fav.list()'),['b','a']);eq(e.run('fav.has("a")+","+fav.has("z")+","+fav.count()'),'true,false,2');
  eq(e.run('fav.toggle("a")'),false);eq(e.run('fav.list()'),['b']);
});
t('fav: лимит 200',()=>{const e=env();e.load('js/fav.js');e.run('for(let i=0;i<230;i++)fav.toggle("t"+i)');eq(e.run('fav.count()'),200);eq(e.run('fav.has("t229")+","+fav.has("t0")'),'true,false')});
t('fav: вливание гостя после входа, без дублей',()=>{
  const st=mkStore();const e=env({store:st});e.load('js/fav.js');
  e.run('fav.toggle("g1");fav.toggle("both")');
  e.run('S.user={id:"u1"};fav.toggle("both");fav.toggle("u1x")');
  e.run('fav.merge("u1")');
  const l=e.run('fav.list()');eq(l.length,3);eq(new Set(l).size,3);
  eq(JSON.parse(st.m['mansap-fav']).guest,undefined,'гостевой список удалён');
});
t('fav: prune убирает пропавшие',()=>{const e=env();e.load('js/fav.js');e.run('fav.toggle("a");fav.toggle("b")');e.run('fav.prune(["b"])');eq(e.run('fav.list()'),['b']);e.run('fav.prune(null)');eq(e.run('fav.count()'),1)});
t('fav: испорченное хранилище',()=>{
  for(const bad of ['{{{','null','[1,2]','"x"','{"guest":"oops","u":[1,null,"ok"]}']){
    const e=env({store:mkStore({'mansap-fav':bad})});e.load('js/fav.js');
    e.run('fav.toggle("a")');eq(e.run('fav.has("a")'),true,bad);
  }
});
t('fav: хранилище недоступно, работает в памяти',()=>{const e=env({store:mkStore({},true)});e.load('js/fav.js');e.run('fav.toggle("a")');eq(e.run('fav.list()'),['a'])});
t('fav: нет S и нет localStorage',()=>{const c=vm.createContext({});vm.runInContext(src('js/fav.js'),c);eq(vm.runInContext('fav.toggle("a");fav.count()',c),1)});
t('fav: пользователь меняется без перезагрузки',()=>{const e=env();e.load('js/fav.js');e.run('fav.toggle("a")');e.run('S.user={id:"u"}');eq(e.run('fav.count()'),0);e.run('S.user=null');eq(e.run('fav.count()'),1)});

// ---------- черновик ----------
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await (async()=>{
  const e=env({user:{id:'u1'}});e.load('js/draft.js');
  e.run('draft.save({step:2,tpl:"smm",dl:"2999-01-01",about:"x"})');
  try{eq(e.c.localStorage.m['mansap-draft'],undefined,'до 500 мс не пишется')}catch(x){bad++;console.log('ПРОВАЛ: draft ранняя запись')}
  await sleep(650);
  t('draft: запись через 500 мс, load своего',()=>{const d=e.run('draft.load("u1")');eq(d.step,2);eq(d.uid,'u1');eq(e.run('draft.age()>=0&&draft.age()<5000'),true)});
  t('draft: чужой не отдаётся',()=>{eq(e.run('draft.load("u2")'),null);eq(e.run('draft.load("")'),null)});
  t('draft: срок в прошлом очищается',()=>{
    const e2=env({user:{id:'u1'},store:mkStore({'mansap-draft':JSON.stringify({uid:'u1',savedAt:1,dl:'2020-01-01','c-dl':'2020-01-01',about:'a'})})});e2.load('js/draft.js');
    const d=e2.run('draft.load("u1")');eq([d.dl,d['c-dl'],d.about],['','','a']);
  });
  const e3=env({user:{id:'u1'}});e3.load('js/draft.js');e3.run('draft.save({a:1});draft.clear()');await sleep(650);
  t('draft: clear отменяет запись и удаляет',()=>{eq(e3.c.localStorage.m['mansap-draft'],undefined);eq(e3.run('draft.age()'),-1)});
  t('draft: без пользователя не пишет',()=>{const e4=env();e4.load('js/draft.js');e4.run('draft.save({a:1});draft.flush()');eq(e4.c.localStorage.m['mansap-draft'],undefined)});
  t('draft: flush пишет сразу',()=>{const e4=env({user:{id:'u'}});e4.load('js/draft.js');e4.run('draft.save({a:1});draft.flush()');eq(JSON.parse(e4.c.localStorage.m['mansap-draft']).a,1)});
  t('draft: испорченное и недоступное хранилище',()=>{
    for(const b of ['{{','[]','null','5']){const x=env({user:{id:'u'},store:mkStore({'mansap-draft':b})});x.load('js/draft.js');eq(x.run('draft.load("u")'),null,b);eq(x.run('draft.age()'),-1)}
    const x=env({user:{id:'u'},store:mkStore({},true)});x.load('js/draft.js');x.run('draft.save({a:1});draft.flush();draft.clear()');eq(x.run('draft.load("u")'),null);
  });
})();

// ---------- лента ----------
const e=env();e.load('js/data.js');e.load('js/market.js');
const ev=code=>vm.runInContext(code,e.c);
const tz=ev('todayKZ=()=>new Date(Date.now()+5*36e5).toISOString().slice(0,10)');void tz;
const mk=(o)=>({id:'i'+Math.random().toString(36).slice(2,8),at:'2026-12-01',n0:'2026-12-01T10:00:00Z',co:'Кофейня «Уют»',tpl:'smm',dir:null,about:'Нужны посты',dl:day(10),rw:'money',amt:10000,rev:'approved',closed:false,n:0,proj:null,...o});
const tpl=tt=>ev('tplOf')(tt);
const names=d=>[ev('INTL')[d]||d];
const base={tplOf:tpl,ints:[],prefs:null,subs:[],names,fav:{has:()=>false,count:()=>0}};
const F=(o={})=>({...ev('mkDefault')({}),...o});
const ids=a=>a.map(x=>x.id);
const J=o=>JSON.parse(JSON.stringify(o));
const filt=(tasks,f,c)=>ids(ev('mkFilter')(tasks,f,{...base,...c}));
const A=mk({id:'A',title:'Лого',tpl:'own',dir:'Дизайн',res:'r',criteria:['1','2'],about:'Логотип для ЁЛКИ  магазина',dl:day(2),rw:'money',amt:20000,n:5,n0:'2026-12-02T00:00:00Z'});
const B=mk({id:'B',tpl:'site',dl:day(6),rw:'intern',n:1,n0:'2026-12-03T00:00:00Z'});
const C=mk({id:'C',tpl:'table',dl:day(30),rw:'review',n:9,n0:'2026-12-04T00:00:00Z',co:null,about:null});
const D=mk({id:'D',tpl:'photo',dl:day(0),rw:'money',amt:50000,n:0,n0:'2026-12-05T00:00:00Z'});
const X=mk({id:'X',closed:true}),P=mk({id:'P',proj:'p1'}),R=mk({id:'R',rev:'pending'});
const ALL=[A,B,C,D,X,P,R];

t('пустой список и null',()=>{eq(filt([],F()),[]);eq(filt(null,F()),[]);eq(ids(ev('mkSort')([],'new',base)),[]);eq(filt(ALL,null),['A','B','C','D'])});
t('закрытые, проекты, непроверенные скрыты; ctx.all открывает',()=>{eq(filt(ALL,F()),['A','B','C','D']);eq(filt(ALL,F(),{all:true}).length,7);eq(filt([P],F(),{proj:true}),['P'])});
t('поиск: регистр, ё=е, пробелы, все слова',()=>{
  eq(filt(ALL,F({q:'  ЕЛКИ   логотип '})),['A']);eq(filt(ALL,F({q:'уют'})),['A','B','D']);eq(filt(ALL,F({q:'уют несуществует'})),[]);
  eq(filt(ALL,F({q:'сайт-визитка'})),['B']);   // название шаблона
});
t('поиск по направлению (ключ и перевод), null-поля не падают',()=>{
  eq(filt(ALL,F({q:'дизайн'})),['A']);eq(filt(ALL,F({q:'логотипы'})),['A']);   // «Дизайн и логотипы» из INTL
  eq(filt(ALL,F({q:'smm'})),[]);
  eq(filt(ALL,F({q:'x'}),{names:d=>['тест-'+d]}),[]);eq(filt([C],F({q:'табл'})),['C']);
  eq(filt(ALL,F({q:'әлеум'}),{names:d=>d==='Фото'?['Фото әлеуметтік']:[]}),['D']);
});
t('поиск казахского названия направления через names',()=>{eq(filt([A],F({q:'логотип'}),{names:()=>[]}),['A']);eq(filt([A],F({q:'бағыт'}),{names:()=>['Дизайн бағыт']}),['A'])});
t('награда и минимальная сумма',()=>{
  eq(filt(ALL,F({rw:['money']})),['A','D']);eq(filt(ALL,F({rw:['intern','review']})),['B','C']);
  eq(filt(ALL,F({min:30000})),['D']);eq(filt(ALL,F({min:10000,rw:['intern']})),[]);
});
t('срок: до 3, до 7, больше',()=>{eq(filt(ALL,F({due:'d3'})),['A','D']);eq(filt(ALL,F({due:'d7'})),['A','B','D']);eq(filt(ALL,F({due:'more'})),['C'])});
t('статус и сохранённые',()=>{
  const c={subs:[{task:'A'}],fav:{has:id=>id==='B',count:()=>1}};
  eq(filt(ALL,F({status:'done'}),c),['A']);eq(filt(ALL,F({status:'todo'}),c),['B','C','D']);eq(filt(ALL,F({status:'open'}),c),['A','B','C','D']);
  eq(filt(ALL,F({saved:true}),c),['B']);
});
t('направление и «Для вас»',()=>{
  eq(filt(ALL,F({dir:'Дизайн'})),['A']);eq(filt(ALL,F({dir:'Для вас'}),{ints:['Сайт','Фото']}),['B','D']);
  eq(filt(ALL,F({dir:'Для вас'})),['A','B','C','D'],'без интересов «Для вас» это «Все»');
});
t('смена дня по времени Казахстана',()=>{
  const T=mk({id:'T',dl:'2026-12-27'}),f=F({due:'d3'}),k={tplOf:tpl};
  const run=ms=>ids(ev('mkFilter')([T],f,{...base,now:ms}));
  eq(ev('mkToday')(Date.UTC(2026,11,26,18,59)),'2026-12-26');eq(ev('mkToday')(Date.UTC(2026,11,26,19,0)),'2026-12-27');
  eq(run(Date.UTC(2026,11,26,18,59)),['T']);eq(run(Date.UTC(2026,11,27,18,59)),['T'],'27-го срок ещё сегодня');
  eq(run(Date.UTC(2026,11,27,19,0)),[],'28-го по Казахстану задание закрыто');void k;
  eq(ev('mkDays')('2026-12-30',Date.UTC(2026,11,26,19,0)),3);
});
t('сортировки',()=>{
  const S2=(how,c)=>ids(ev('mkSort')(ev('mkFilter')(ALL,F(),{...base,...c}),how,{...base,...c}));
  eq(S2('new'),['D','C','B','A']);eq(S2('soon'),['D','A','B','C']);eq(S2('sum'),['D','A','C','B']);
  eq(S2('popular'),['C','A','B','D']);eq(S2('less'),['D','B','A','C']);
  eq(ev('mkSort')([A,B],'new',base).length,2);eq(ids(ev('mkSort')([A,B],'нет-такой',base)),['B','A']);
});
t('«Для вас» совпадает со старой функцией feed.js',()=>{
  const o=env();
  // Старая логика из js/feed.js до переноса в js/market.js, замороженная копия (сам feed.js теперь работает с DOM и в vm не грузится).
  const feed="const ints=()=>S.user?.role==='student'&&S.user.interests||[];\nconst daysTo=d=>Math.round((new Date(d)-new Date(todayKZ()))/864e5);\nconst fit=t=>{if(!prefs||t.ex)return 0;const d=daysTo(t.dl);return (prefs.goal===t.rw?4:0)+(prefs.pace==='low'&&d>=7||prefs.pace==='high'&&d<7?2:0)+(prefs.level==='new'&&tplOf(t).checks.length<=4?1:0)};\nconst suits=t=>ints().includes(tplOf(t).dir)&&fit(t)>=4;";
  o.load('js/data.js');o.run('const todayKZ=()=>new Date(Date.now()+5*36e5).toISOString().slice(0,10)');
  o.run('S={user:{role:"student",interests:["Сайт","Фото","Дизайн","SMM","Таблицы"]}};let filter=null');
  // feed.js: функции fit, ints, daysTo; prefs берём как в data.js (let prefs)
  vm.runInContext(feed,o.c,{filename:'feed.js (старая логика)'});o.load('js/market.js');
  let seed=7;const rnd=n=>(seed=(seed*16807)%2147483647)%n;
  const RW=['money','intern','review'],TP=['smm','logo','site','table','text','photo'];
  const tasks=Array.from({length:60},(_,i)=>mk({id:'t'+i,tpl:TP[rnd(6)],rw:RW[rnd(3)],dl:day(rnd(25)),n:rnd(9),n0:'2026-12-'+String(1+i%28).padStart(2,'0')+'T10:00:00Z'}));
  tasks.push(mk({id:'o1',tpl:'own',dir:'Видео',title:'v',res:'r',criteria:['a','b','c'],dl:day(3),rw:'money'}),mk({id:'o2',tpl:'own',dir:'Дизайн',title:'d',res:'r',criteria:['a','b'],dl:day(9),rw:'review'}));
  for(const p of [{goal:'money',pace:'high',level:'new'},{goal:'review',pace:'low',level:'some'},{goal:'intern',pace:'mid',level:'pro'},{pace:'low',level:'new'},null]){
    o.run('prefs='+JSON.stringify(p));
    const old=o.run('(()=>{const my=ints(),forMe=t=>my.includes(tplOf(t).dir);const l=('+JSON.stringify(tasks)+').filter(t=>live(t)&&forMe(t)).slice().reverse();l.sort((a,b)=>fit(b)-fit(a));return l.map(t=>t.id)})()'.replace('live(t)','!t.closed&&!t.proj'));
    const mine=o.run('(()=>{const c={tplOf,ints:ints(),prefs,names:()=>[]};return mkSort(mkFilter('+JSON.stringify(tasks)+',{dir:"Для вас"},c),"for-you",c).map(t=>t.id)})()');
    eq(mine,old,'prefs='+JSON.stringify(p));
    eq(old.length>5,true,'тест не пустой');
    // fit и suits
    const fitsOld=o.run('('+JSON.stringify(tasks)+').map(t=>fit(t)+":"+suits(t))'),fitsNew=o.run('('+JSON.stringify(tasks)+').map(t=>{const c={tplOf,ints:ints(),prefs};return mkFit(t,c)+":"+mkSuits(t,c)})');
    eq(fitsNew,fitsOld,'fit/suits');
  }
});
t('примеры EXAMPLES: исключены из фильтра, показ по правилам',()=>{
  const ex=ev('EXAMPLES'),c={...base};
  eq(ev('mkFilter')(ex,F(),c).length,0);eq(ev('mkFilter')(ex,F(),{...c,ex:true}).length>0,true);
  eq(ev('mkExamples')(ex,F(),c,0).filter(x=>x.only).length,0,'only-примеры только внутри направления');
  eq(ev('mkExamples')(ex,F({dir:'Тесты'}),c,0).length,0);
  const own=ex.find(x=>x.only);eq(ev('mkExamples')(ex,F({dir:own.dir}),c,0).some(x=>x.id===own.id),true);
  eq(ev('mkExamples')(ex,F(),c,6),[]);eq(ev('mkExamples')(ex,F({q:'a'}),c,0),[]);eq(ev('mkExamples')(ex,F({dir:'Для вас'}),{...c,ints:['SMM']},0).every(x=>tpl(x).dir==='SMM'),true);
  eq(ev('mkFit')(ex[0],{...c,prefs:{goal:'money'}}),0,'у примеров fit 0');
});
t('счётчики',()=>{
  const k=ev('mkCounts')(ALL,F({rw:['money']}),base);
  eq(k.total,2);eq(k.rw,{money:2,intern:1,review:1});eq(k.dir.Все,2);
  eq(k.due,{d3:2,d7:2,more:0});eq(k.dir.Дизайн,1);
  eq(ev('mkCounts')([],F(),base).total,0);
});
t('чипы, снятие, сброс',()=>{
  const f=F({q:' кофе ',rw:['money','intern'],min:5000,due:'d7',status:'done',saved:true,dir:'Дизайн'});
  const ch=ev('mkChips')(f);eq(ch.map(x=>x.k),['q','rw','rw','min','due','status','saved']);eq(ch[0].label,'Поиск: «кофе»');
  eq(ev('mkChips')(null),[]);eq(ev('mkChips')(F()),[]);
  const g=ev('mkDrop')(f,ch[1]);eq(g.rw,['intern']);eq(ev('mkDrop')(f,ch[3]).min,0);
  const r=ev('mkReset')(f);eq([ev('mkChips')(r).length,r.dir],[0,'Дизайн']);
});
t('пустые состояния',()=>{
  const E=(f,s,c)=>ev('mkEmpty')(f,{...base,...c},s);
  eq(E(F(),{loaded:true,shown:3}),null);eq(E(F(),{loaded:false,shown:0}).kind,'wait');
  eq(E(F(),{loaded:true,shown:0}).kind,'none');eq(E(F({q:'я'}),{loaded:true,shown:0}).btn,'reset');
  eq(E(F({saved:true}),{loaded:true,shown:0}).kind,'saved');eq(E(F({saved:true}),{loaded:true,shown:0},{fav:{has:()=>true,count:()=>2}}).kind,'search');
  eq(E(F({dir:'SMM'}),{loaded:true,shown:0}).btn,'all');eq(E(F({dir:'Для вас'}),{loaded:true,shown:0,rest:2},{ints:['SMM']}).kind,'mine');
});
t('fav из ctx по умолчанию: глобальный fav',()=>{
  const o=env();o.load('js/fav.js');o.load('js/data.js');o.load('js/market.js');o.run('fav.toggle("A")');
  eq(o.run('mkFilter([{id:"A",tpl:"smm",dl:"2999-01-01"},{id:"B",tpl:"smm",dl:"2999-01-01"}],{saved:true},{tplOf}).map(t=>t.id)'),['A']);
});
console.log(`Прошло: ${ok}, провалов: ${bad}`);process.exit(bad?1:0);
