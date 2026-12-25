// Стеклянный бегунок: один на группу вкладок, переезжает к активной и слегка тянется, как капля.
// Группы перерисовываются через innerHTML, поэтому прошлое место помним отдельно от элемента.
(()=>{
  const BOX='.links,.filters,.seg,.rank,.tabs',ON='.on:not(.glass),[aria-selected=true]';
  const calm=matchMedia('(prefers-reduced-motion: reduce)'),mem=new WeakMap();
  const size=new ResizeObserver(es=>es.forEach(e=>{place(e.target);show(e.target)}));
  // после смены ширины активная вкладка не должна остаться за краем
  const show=box=>{const p=mem.get(box)?.pos;if(p&&(p[0]<box.scrollLeft||p[0]+p[2]>box.scrollLeft+box.clientWidth))box.scrollLeft=p[0]-(box.clientWidth-p[2])/2};
  function place(box){
    let m=mem.get(box);
    if(!m){
      const el=document.createElement(/^[OU]L$/.test(box.tagName)?'li':'span');
      el.className='glass';el.setAttribute('aria-hidden','true');if(el.tagName==='LI')el.setAttribute('role','presentation');
      mem.set(box,m={el,pos:null,key:''});box.classList.add('has-glass');size.observe(box);
    }
    const {el}=m,on=box.querySelector(ON),lost=el.parentNode!==box;
    if(!on||!on.offsetWidth){if(m.pos||lost)el.classList.remove('on');m.pos=null;m.key='';if(lost&&box.children.length)box.prepend(el);return}
    let x=on.offsetLeft,y=on.offsetTop;
    for(let p=on.offsetParent;p&&p!==box&&box.contains(p);p=p.offsetParent){x+=p.offsetLeft;y+=p.offsetTop}
    const pos=[x,y,on.offsetWidth,on.offsetHeight],key=pos.join();
    if(key===m.key&&!lost)return;
    const from=m.pos,put=p=>{el.style.transform=`translate(${p[0]}px,${p[1]}px)`;el.style.width=p[2]+'px';el.style.height=p[3]+'px'};
    if(lost){box.prepend(el);if(from){el.classList.add('jump','on');put(from);el.offsetWidth}}
    const tone=['tone-stu','tone-biz'].find(t=>on.classList.contains(t))||'';
    el.className='glass on'+(tone?' '+tone:'')+(from?'':' jump');
    el.style.borderRadius=getComputedStyle(on).borderRadius;put(pos);
    if(!from){el.offsetWidth;el.classList.remove('jump')}
    const dx=from?x-from[0]:0,dy=from?y-from[1]:0;m.pos=pos;m.key=key;
    if((Math.abs(dx)>4||Math.abs(dy)>4)&&!calm.matches)
      el.animate([{transform:'none'},{transform:Math.abs(dx)>=Math.abs(dy)?'scale(1.12,.84)':'scale(.94,1.14)',offset:.35},{transform:'scale(.98,1.03)',offset:.7},{transform:'none'}],{duration:550,easing:'ease-out',pseudoElement:'::before'});
    // длинный ряд: активная вкладка всегда на виду
    if(box.scrollWidth>box.clientWidth+1&&(!from||dx))box.scrollTo({left:x-(box.clientWidth-pos[2])/2,behavior:from&&!calm.matches?'smooth':'auto'});
  }
  const scan=root=>{if(root.nodeType!==1)return;if(root.matches(BOX))place(root);root.querySelectorAll(BOX).forEach(place)};
  new MutationObserver(rs=>{
    const boxes=new Set();
    for(const r of rs){
      if(r.target.classList?.contains('glass'))continue; // свои изменения не слушаем, иначе бесконечный круг
      const b=r.target.nodeType===1&&r.target.closest(BOX);
      if(b)boxes.add(b);
      else if(r.type==='childList')r.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches(BOX))boxes.add(n);n.querySelectorAll(BOX).forEach(x=>boxes.add(x))}});
    }
    boxes.forEach(place);
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','aria-selected']});
  scan(document.body);
  document.fonts?.ready.then(()=>document.querySelectorAll(BOX).forEach(place));
})();
