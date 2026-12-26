// ---------- движение: появление, шапка, счётчики, FAQ, дорожки, конфетти ----------
(()=>{
  const M=window.MOTION,vh=()=>innerHeight;
  // Появление при прокрутке: подъём 14px, шаг 60 мс, в очереди не больше 6.
  // Повторяется каждый раз, когда блок снова попадает на экран: когда он целиком ушёл с экрана, анимация сбрасывается.
  const IO='IntersectionObserver' in window;
  const io=M&&IO?new IntersectionObserver(es=>{
    let k=0;es.filter(e=>e.isIntersecting&&!e.target.classList.contains('in')).forEach(e=>{const el=e.target;el.style.setProperty('--d',Math.min(k++,5)*60+'ms');el.classList.add('in');const end=ev=>{if(ev.target!==el||ev.pseudoElement)return;el.removeEventListener('transitionend',end);el.style.removeProperty('--d');if(el.classList.contains('in'))el.classList.add('done')};el.addEventListener('transitionend',end)});
  },{rootMargin:'0px 0px -8% 0px'}):null;
  const out=M&&IO?new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)e.target.classList.remove('in','done')})):null;
  const watch=el=>{if(!io){el.classList.add('in');return}io.observe(el);out.observe(el)};
  document.querySelectorAll('.rv').forEach(watch);
  // Карточки, которые рисует скрипт: анимируем только при первом заполнении блока.
  // Вызывается после каждой отрисовки блока: новые карточки тоже анимируются, а уже видимые на экране не мигают.
  window.reveal=box=>{if(!box||!io)return;const r=box.getBoundingClientRect(),seen=r.top<innerHeight&&r.bottom>0;
    [...box.children].forEach(c=>{if(c.classList.contains('rv'))return;c.classList.add('rv');if(seen&&box.dataset.rvd)c.classList.add('in','done');watch(c)});box.dataset.rvd='1'};
  ['home-tpl','home-tasks'].forEach(id=>window.reveal(document.getElementById(id)));
  // Счётчики чисел в блоке выгод: 800 мс.
  const cnt=M&&io?new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const el=e.target,to=+el.dataset.count,t0=performance.now();
    const f=t=>{const k=Math.min(1,(t-t0)/800);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(f)};el.textContent='0';requestAnimationFrame(f);setTimeout(()=>el.textContent=to,900)}),{threshold:.6}):null;
  if(cnt)document.querySelectorAll('[data-count]').forEach(el=>cnt.observe(el));
  // Шапка: компактнее и с тенью при прокрутке вниз.
  const nav=document.getElementById('nav');let tk=false;
  const onScroll=()=>{nav.classList.toggle('compact',scrollY>24);if(tk||!M)return;tk=true;requestAnimationFrame(()=>{tk=false;tracks()})};
  // Дорожки «Как это работает»: линия прорисовывается, шаги загораются по очереди.
  const tr=[...document.querySelectorAll('.track')];
  const tracks=()=>tr.forEach(t=>{const r=t.getBoundingClientRect();if(!r.height)return;const line=vh()*.72;
    if(r.bottom<0||r.top>vh()){t.style.setProperty('--p',0);t.querySelectorAll('.step.lit').forEach(st=>st.classList.remove('lit'));return}
    const p=Math.max(+t.style.getPropertyValue('--p')||0,Math.min(1,(line-r.top)/r.height));t.style.setProperty('--p',p.toFixed(3));
    t.querySelectorAll('.step').forEach(st=>{if(st.getBoundingClientRect().top+22<line)st.classList.add('lit')})});
  addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onScroll);onScroll();if(M)tracks();
  // Переключатель «Я компания / Я студент» на телефоне.
  const paths=document.getElementById('paths');
  paths?.addEventListener('click',e=>{const b=e.target.closest('[data-path]');if(!b)return;paths.dataset.show=b.dataset.path;
    paths.querySelectorAll('[data-path]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});onScroll()});
  // FAQ: плавное открытие и закрытие, плюс поворачивается в крестик.
  document.querySelectorAll('details').forEach(d=>{const sm=d.querySelector('summary'),a=d.querySelector('.ans');if(!a)return;
    sm.addEventListener('click',e=>{if(!M)return;e.preventDefault();
      if(d.open){a.classList.add('hide');d.classList.add('closing');setTimeout(()=>{d.open=false;a.classList.remove('hide');d.classList.remove('closing')},250)}
      else{a.classList.add('hide');d.open=true;requestAnimationFrame(()=>requestAnimationFrame(()=>a.classList.remove('hide')))}})});
  // Конфетти при выборе победителя: своё, на canvas, меньше секунды.
  window.confetti=()=>{if(!M)return;const c=document.createElement('canvas');c.className='confetti';c.setAttribute('aria-hidden','true');document.body.append(c);
    const W=c.width=innerWidth,H=c.height=innerHeight,x=c.getContext('2d'),cs=getComputedStyle(document.documentElement);
    const col=['--accent-student','--accent-business','--ink'].map(v=>cs.getPropertyValue(v).trim());
    const P=Array.from({length:90},()=>({x:W/2,y:H*.45,vx:(Math.random()-.5)*14,vy:-Math.random()*13-4,s:Math.random()*6+4,r:Math.random()*6,c:col[Math.random()*3|0]}));
    const t0=performance.now();
    const f=t=>{const k=(t-t0)/900;x.clearRect(0,0,W,H);if(k>=1){c.remove();return}x.globalAlpha=1-k*k;
      P.forEach(p=>{p.vy+=.45;p.x+=p.vx;p.y+=p.vy;p.r+=.2;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()});requestAnimationFrame(f)};
    requestAnimationFrame(f);setTimeout(()=>c.remove(),1100)};
  // Кабинет: оценка и звёзды обновляются, пока отмечают пункты чек-листа.
  document.addEventListener('change',e=>{const f=e.target.closest('form[data-eval]');if(!f||!/^c\d+$/.test(e.target.name))return;
    const box=[...f.querySelectorAll('input[name^=c]')],v=Math.round(box.filter(b=>b.checked).length/box.length*50)/10;
    const el=f.querySelector('[data-live]'),st=f.querySelectorAll('.live .stars .i');
    st.forEach((s,k)=>s.classList.toggle('on',k<Math.round(v)));f.querySelector('.live .stars').setAttribute('aria-label',v+L(' из 5'));
    const from=+el.dataset.live||0;el.dataset.live=v;const put=n=>el.firstChild.textContent=(Math.round(n*10)/10).toString();
    if(!M)return put(v);const t0=performance.now();const g=t=>{const k=Math.min(1,(t-t0)/300);put(from+(v-from)*k);if(k<1)requestAnimationFrame(g)};requestAnimationFrame(g);setTimeout(()=>{if(el.dataset.live==v)put(v)},350)});
})();

// Карусель экранов в телефоне на главной
(()=>{
  const pc=document.getElementById('pc');if(!pc)return;
  const slides=[...pc.querySelectorAll('.pcs')],dots=[...document.getElementById('pcd').children],btn=document.getElementById('pcp');
  const M=window.MOTION;let i=-1,timer=null,paused=!M,hover=false,run=0;
  const later=(ms,fn,id)=>setTimeout(()=>{if(id===run)fn()},ms*.5); // сценки вдвое быстрее, чтобы успеть за 1,3 с
  // Сценки внутри экранов
  const scene=(s,id)=>{
    const ins=[...s.querySelectorAll('.slide-in')];ins.forEach(e=>e.classList.remove('on'));ins.forEach((e,k)=>later(120+k*140,()=>e.classList.add('on'),id));
    const fld=s.querySelector('[data-type]');if(fld){const txt=fld.dataset.type,b=s.querySelector('.fakebtn');fld.innerHTML='<span class="cur"></span>';
      [...txt].forEach((ch,k)=>later(250+k*32,()=>{fld.firstChild.nodeType===3?fld.firstChild.textContent+=ch:fld.prepend(ch)},id));
      later(250+txt.length*32+200,()=>b.classList.add('press'),id);later(250+txt.length*32+350,()=>b.classList.remove('press'),id)}
    const num=s.querySelector('[data-to]');if(num){const li=[...s.querySelectorAll('.chk li')],st=[...s.querySelectorAll('.mstars .i')],w=s.querySelector('.winb');
      li.forEach(e=>e.classList.remove('on'));st.forEach(e=>e.classList.remove('on'));w.classList.remove('on');num.textContent='0';
      li.forEach((e,k)=>later(200+k*150,()=>e.classList.add('on'),id));
      const t0=200+li.length*150;later(t0,()=>{const a=performance.now();const f=t=>{if(id!==run)return;const k=Math.min(1,(t-a)/250);num.textContent=(4.8*k).toFixed(1);if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f);later(600,()=>num.textContent='4.8',id)},id);
      st.forEach((e,k)=>later(t0+k*80,()=>e.classList.add('on'),id));later(t0+600,()=>w.classList.add('on'),id)}
  };
  const go=n=>{n=(n+slides.length)%slides.length;if(n===i)return;const old=slides[i];i=n;run++;
    slides.forEach((s,k)=>{const on=k===i;s.classList.toggle('on',on);s.classList.toggle('out',s===old);s.setAttribute('aria-hidden',on?'false':'true');s.inert=!on});
    if(old)setTimeout(()=>old.classList.remove('out'),360);
    dots.forEach((d,k)=>d.setAttribute('aria-current',k===i?'true':'false'));if(M)scene(slides[i],run)};
  const tick=()=>{clearInterval(timer);timer=null;if(!paused&&!hover&&!document.hidden)timer=setInterval(()=>go(i+1),1300)};
  const setPaused=v=>{paused=v;pc.classList.toggle('paused',v);btn.setAttribute('aria-label',v?L('Запустить показ'):L('Остановить показ'));tick()};
  btn.onclick=()=>setPaused(!paused);
  dots.forEach((d,k)=>d.onclick=()=>{go(k);tick()});
  const hold=v=>{hover=v;tick()};
  pc.addEventListener('mouseenter',()=>hold(true));pc.addEventListener('mouseleave',()=>{if(!pc.contains(document.activeElement))hold(false)});
  pc.addEventListener('focusin',()=>hold(true));pc.addEventListener('focusout',e=>{if(!pc.contains(e.relatedTarget)&&!pc.matches(':hover'))hold(false)});
  document.addEventListener('visibilitychange',tick);
  let x0=null;const v=pc.querySelector('.pcv');
  v.addEventListener('pointerdown',e=>{x0=e.clientX});
  v.addEventListener('pointerup',e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>40){go(i+(dx<0?1:-1));tick()}});
  pc.classList.add('ready');go(0);setPaused(paused);
})();
