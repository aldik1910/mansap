// ---------- избранное (D4, вариант А): список заданий в браузере ----------
// Зачем файл: один объект fav для ленты, карточки и страницы задания. Если позже избранное уйдёт в базу (вариант Б),
// поменяется только этот файл. Хранилище: localStorage['mansap-fav'] = {"<id пользователя или guest>": ["id задания", …]}.
// Свежие первыми, до 200 штук. Недоступное или испорченное хранилище не ломает страницу: список живёт в памяти.
const fav=(()=>{
  const KEY='mansap-fav',MAX=200;
  let mem={},warm=false;
  // Кто сейчас: функция, а не значение при загрузке файла (S появляется позже и меняется при входе и выходе).
  const who=()=>{try{return S.user?.id||'guest'}catch(e){return'guest'}};
  const clean=a=>[...new Set((Array.isArray(a)?a:[]).filter(x=>typeof x==='string'&&x&&x.length<=64))].slice(0,MAX);
  const read=()=>{
    if(warm)return mem;
    let o={};
    try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&typeof v==='object'&&!Array.isArray(v))o=v}catch(e){}
    mem={};for(const k of Object.keys(o)){const a=clean(o[k]);if(a.length)mem[k]=a}
    warm=true;return mem;
  };
  const write=()=>{try{localStorage.setItem(KEY,JSON.stringify(mem))}catch(e){}};
  const own=()=>read()[who()]||[];
  const put=(uid,a)=>{a=clean(a);if(a.length)mem[uid]=a;else delete mem[uid];write()};
  return {
    has:id=>own().includes(String(id)),
    // Возвращает новое состояние: true, если задание теперь в избранном.
    toggle(id){
      id=String(id);const uid=who(),a=own(),on=!a.includes(id);read();
      put(uid,on?[id,...a]:a.filter(x=>x!==id));return on;
    },
    list:()=>own().slice(),
    count:()=>own().length,
    // После входа: список гостя вливается в список пользователя, дубли убираются, гостевой список удаляется.
    merge(uid){
      uid=String(uid||'');if(!uid||uid==='guest')return;
      const g=read().guest;if(!g)return;
      read();put(uid,[...g,...(mem[uid]||[])]);delete mem.guest;write();
    },
    // Убрать пропавшие задания. ids: все id, которые сейчас известны (настоящие и примеры). Пока задания не загружены, не вызывать.
    prune(ids){
      if(!Array.isArray(ids))return;
      const ok=new Set(ids.map(String)),a=own();
      if(a.some(x=>!ok.has(x)))put(who(),a.filter(x=>ok.has(x)));
    }
  };
})();
