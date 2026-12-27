/* Responsive presentation only: original module buttons remain authoritative. */
document.addEventListener('DOMContentLoaded',()=>{
  const body=document.body, menu=document.querySelector('.studio-sidebar'), backdrop=document.querySelector('#workspace-backdrop');
  const mobileButtons=[...document.querySelectorAll('.mobile-workspace-nav button')];
  const navButtons=[...document.querySelectorAll('.nav-button[data-tab]')];
  const groups=[...menu.querySelectorAll('.nav-collection details')];
  const workspace=document.querySelector('.studio-workspace');
  const mobile=()=>window.matchMedia('(max-width:900px)').matches;
  const popovers=[...document.querySelectorAll('.transport-popover')];
  let previousFocus=null;
  function closeMenu({restore=false}={}){
    body.classList.remove('workspace-menu-open');
    backdrop.hidden=true;
    mobileButtons.forEach(b=>{if(b.dataset.mobileMenu)b.setAttribute('aria-expanded','false');});
    if(restore&&previousFocus?.isConnected)previousFocus.focus();
    previousFocus=null;
  }
  function openMenu(trigger){
    if(!mobile())return;
    if(body.classList.contains('workspace-menu-open')){closeMenu({restore:true});return;}
    popovers.forEach(p=>p.open=false);
    previousFocus=trigger;
    body.classList.add('workspace-menu-open');backdrop.hidden=false;
    trigger.setAttribute('aria-expanded','true');
    menu.querySelector('.workspace-close')?.focus();
  }
  function sync(selected){
    navButtons.forEach(b=>{if(b===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    const group=selected?.closest('.nav-collection details');
    if(group) group.open=true;
    const id=selected?.dataset.tab;
    const direct=mobileButtons.some(b=>b.dataset.mobileTarget===id);
    mobileButtons.forEach(b=>{
      const current=b.dataset.mobileTarget===id||(!direct&&b.dataset.mobileMenu==='all');
      if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
  }
  navButtons.forEach(b=>b.addEventListener('click',()=>{
    sync(b);closeMenu();popovers.forEach(p=>p.open=false);
    workspace.scrollTop=0;
    if(mobile()){const button=mobileButtons.find(x=>x.hasAttribute('aria-current'));button?.focus({preventScroll:true});}
    requestAnimationFrame(updateSteps);
  }));
  groups.forEach(g=>g.addEventListener('toggle',()=>{if(g.open)groups.filter(other=>other!==g).forEach(other=>other.open=false);}));
  mobileButtons.forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.mobileTarget)navButtons.find(x=>x.dataset.tab===b.dataset.mobileTarget)?.click();
    else openMenu(b);
  }));
  menu.querySelector('.workspace-close').addEventListener('click',()=>closeMenu({restore:true}));
  backdrop.addEventListener('click',()=>closeMenu({restore:true}));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){closeMenu({restore:true});popovers.forEach(p=>p.open=false);}
    if(e.key==='Tab'&&mobile()&&body.classList.contains('workspace-menu-open')){
      const focusables=[...menu.querySelectorAll('button,summary')].filter(el=>el.getClientRects().length);
      if(!focusables.length)return;
      if(e.shiftKey&&document.activeElement===focusables[0]){e.preventDefault();focusables.at(-1).focus();}
      if(!e.shiftKey&&document.activeElement===focusables.at(-1)){e.preventDefault();focusables[0].focus();}
    }
  });
  window.matchMedia('(max-width:900px)').addEventListener?.('change',()=>closeMenu());
  popovers.forEach(p=>p.addEventListener('toggle',()=>{if(p.open){closeMenu();popovers.filter(q=>q!==p).forEach(q=>q.open=false);}}));
  document.addEventListener('click',e=>popovers.forEach(p=>{if(p.open&&!p.contains(e.target))p.open=false;}));
  document.querySelectorAll('.export-quick-buttons button').forEach(b=>b.addEventListener('click',()=>{document.querySelector('#transport-export').open=false;}));
  const drawers=[...document.querySelectorAll('.beat-toolbar > details')];
  drawers.forEach(d=>d.addEventListener('toggle',()=>{if(d.open)drawers.filter(other=>other!==d).forEach(other=>other.open=false);}));
  // One scrolling lane keeps the track names and timeline aligned at every pattern length.
  const scroller=document.querySelector('.sequencer-scroll-wrap');
  const navigation=document.querySelector('.step-navigation');
  const stepPrev=document.querySelector('#steps-prev'), stepNext=document.querySelector('#steps-next');
  const stepRange=document.querySelector('#steps-range');
  function updateSteps(){
    if(!scroller.clientWidth)return;
    const markers=[...document.querySelectorAll('#steps-timeline .timeline-marker')];
    if(!markers.length)return;
    const clip=scroller.getBoundingClientRect();
    const left=document.querySelector('.track-header-spacer').getBoundingClientRect().right;
    const visible=markers.map((m,i)=>({i,rect:m.getBoundingClientRect()})).filter(m=>m.rect.right>left+3&&m.rect.left<clip.right-3);
    navigation.hidden=scroller.scrollWidth<=scroller.clientWidth+1;
    if(visible.length)stepRange.textContent=`Pasos ${visible[0].i+1}–${visible.at(-1).i+1} / ${markers.length}`;
    stepPrev.disabled=scroller.scrollLeft<=1;
    stepNext.disabled=scroller.scrollLeft+scroller.clientWidth>=scroller.scrollWidth-1;
  }
  function moveSteps(direction){
    const markers=document.querySelectorAll('#steps-timeline .timeline-marker');
    if(markers.length<2)return;
    const stepWidth=markers[1].getBoundingClientRect().left-markers[0].getBoundingClientRect().left;
    scroller.scrollBy({left:direction*stepWidth*4,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  stepPrev.addEventListener('click',()=>moveSteps(-1));
  stepNext.addEventListener('click',()=>moveSteps(1));
  scroller.addEventListener('scroll',updateSteps,{passive:true});
  window.addEventListener('foz-sequencer-layout',()=>requestAnimationFrame(updateSteps));
  if(window.ResizeObserver)new ResizeObserver(updateSteps).observe(scroller);
  else window.addEventListener('resize',updateSteps);
  sync(navButtons.find(b=>b.classList.contains('active')));
  requestAnimationFrame(updateSteps);
});
