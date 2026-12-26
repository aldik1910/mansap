// Язык сайта: русский или казахский. Ключ словаря (kk.js) это сам русский текст, поэтому без перевода видно русский.
// L('текст') и L`<b>${имя}</b> текст`: переводит только наш текст. Подставленные данные людей не трогает.
{
const CYR=/[А-Яа-яЁё]/,ATTR=/(\s(?:placeholder|title|aria-label|alt)=")([^"]*)"/g,HTML=document.documentElement;
const KK=HTML.lang==='kk'?window.MANSAP_KK||{}:null,norm=s=>s.replace(/\s+/g,' ').trim();
// Кусок текста без тегов. Подстановки внутри него нумеруются заново: {0}, {1}.
const piece=s=>{
  if(!CYR.test(s))return s;
  const ids=[],m=s.replace(/\{(\d+)\}/g,(_,i)=>'{'+(ids.push(i)-1)+'}').match(/^(\s*)([\s\S]*?)(\s*)$/),v=KK[norm(m[2])];
  if(v===undefined){(window.L.miss??=new Set()).add(norm(m[2]));return s}
  return m[1]+v.replace(/\{(\d+)\}/g,(_,i)=>'{'+ids[i]+'}')+m[3];
};
const attrs=s=>s.replace(ATTR,(_,a,v)=>a+piece(v).replace(/"/g,'&quot;')+'"');
const html=s=>s.includes('<')||s.includes('>')?s.replace(/<[^>]*>|[^<]+/g,x=>x[0]==='<'?attrs(x):piece(x)):piece(s);
const memo=new Map();
window.L=(s,...v)=>{
  const tag=Array.isArray(s)&&s.raw;
  if(!KK)return tag?s.reduce((a,x,i)=>a+v[i-1]+x):s;
  if(!tag)return typeof s==='string'?html(s):s;
  let t=memo.get(s);
  if(t===undefined)memo.set(s,t=html(s.reduce((a,x,i)=>a+'{'+(i-1)+'}'+x)));
  return t.replace(/\{(\d+)\}/g,(_,i)=>v[i]);
};
window.L.lang=KK?'kk':'ru';
const btn=document.getElementById('lng');let dirty=false;
// Готовая разметка страницы. Фраза с тегами внутри ищется целиком: в казахском другой порядок слов.
window.L.page=()=>{
  if(!KK)return;
  const go=e=>{
    if(/^(SCRIPT|STYLE)$/.test(e.tagName)||e===btn)return;
    for(const a of ['placeholder','title','aria-label','alt'])if(e.hasAttribute?.(a))e.setAttribute(a,piece(e.getAttribute(a)));
    const all=e.children.length&&KK[norm(e.innerHTML)];
    if(all){e.innerHTML=all;return}
    for(const c of e.childNodes)c.nodeType===3?c.data=piece(c.data):c.nodeType===1&&go(c);
  };
  go(document.body);document.title=piece(document.title);HTML.classList.remove('tr-wait');
};
// Подсказки у незаполненных полей браузер пишет на своём языке. Пишем свои, на языке сайта.
addEventListener('invalid',e=>{
  const f=e.target,v=f.validity;f.setCustomValidity('');
  const m=v.valueMissing?(f.type==='checkbox'?'Отметьте это поле':'Заполните это поле')
    :v.typeMismatch&&f.type==='email'?'Напишите почту полностью, например name@mail.kz'
    :v.typeMismatch&&f.type==='url'?'Напишите ссылку полностью, начиная с https://'
    :v.tooShort?'Слишком коротко':v.rangeUnderflow?'Число или дата меньше допустимых':v.rangeOverflow?'Число или дата больше допустимых':v.valid?'':'Проверьте это поле';
  if(m)f.setCustomValidity(L(m));
},true);
for(const t of ['input','change'])addEventListener(t,e=>e.target.setCustomValidity?.(''),true);
// Переключатель в шапке перезагружает страницу. Если человек уже что-то написал, сначала спрашиваем.
if(btn){
  if(KK){btn.textContent='РУС';btn.lang='ru';btn.title='Перейти на русский';btn.setAttribute('aria-label',btn.title)}
  addEventListener('input',e=>{if(e.target.closest?.('form'))dirty=true});
  btn.addEventListener('click',()=>{
    if(dirty&&[...document.querySelectorAll('form')].some(f=>f.offsetParent)&&!confirm(KK?'Бет қайта ашылады, жазғаныңыз жойылады. Жалғастырасыз ба?':'Страница откроется заново, написанное пропадёт. Продолжить?'))return;
    try{localStorage.setItem('mansap-lang',KK?'ru':'kk')}catch(e){}
    location.reload();
  });
}
}
