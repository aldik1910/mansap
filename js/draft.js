// ---------- черновик нового задания (D5) ----------
// Зачем файл: мастер создания не теряет введённое при закрытии вкладки. Без DOM: форму в объект превращает вызывающий код.
// localStorage['mansap-draft'] = {uid, savedAt, ...данные формы}. Пишется через 500 мс после последнего save().
// Чужой черновик не отдаётся, срок в прошлом очищается, недоступное хранилище страницу не ломает.
const draft=(()=>{
  const KEY='mansap-draft',WAIT=500,MAXLEN=200000;
  let timer=0,pend=null;
  const who=()=>{try{return S.user?.id||''}catch(e){return''}};
  const today=()=>new Date(Date.now()+5*36e5).toISOString().slice(0,10);
  const raw=()=>{try{const v=JSON.parse(localStorage.getItem(KEY));return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch(e){return null}};
  const put=()=>{
    timer=0;const d=pend;pend=null;if(!d)return;
    try{const s=JSON.stringify(d);if(s.length<=MAXLEN)localStorage.setItem(KEY,s)}catch(e){}
  };
  return {
    // data: объект формы (step, tpl, поля, материалы). Нет пользователя или пустой объект: не пишем.
    save(data){
      const uid=who();
      if(!uid||!data||typeof data!=='object'){return}
      pend={...data,uid,savedAt:Date.now()};
      clearTimeout(timer);timer=setTimeout(put,WAIT);
    },
    // Записать сразу (например, при уходе со страницы).
    flush(){if(timer){clearTimeout(timer);put()}},
    // Черновик этого пользователя или null. Дедлайн в прошлом превращается в пустую строку (ключ 'dl' или 'c-dl').
    load(uid){
      const d=raw();uid=String(uid||'');
      if(!d||!uid||d.uid!==uid||!(d.savedAt>0))return null;
      for(const k of ['dl','c-dl'])if(typeof d[k]==='string'&&d[k]&&d[k]<today())d[k]='';
      return d;
    },
    clear(){clearTimeout(timer);timer=0;pend=null;try{localStorage.removeItem(KEY)}catch(e){}},
    // Сколько миллисекунд назад сохранён черновик (любого пользователя), иначе -1. Дату для плашки берут из load(uid).savedAt.
    age(){const d=pend||raw();return d&&d.savedAt>0?Math.max(0,Date.now()-d.savedAt):-1}
  };
})();
