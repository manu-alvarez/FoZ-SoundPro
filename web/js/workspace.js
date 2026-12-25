/* Responsive shell only: original module buttons remain authoritative. */
document.addEventListener('DOMContentLoaded',()=>{
  const body=document.body, menu=document.querySelector('.studio-sidebar'), backdrop=document.querySelector('#workspace-backdrop');
  const mobileButtons=[...document.querySelectorAll('.mobile-workspace-nav button')];
  const navButtons=[...document.querySelectorAll('.nav-button[data-tab]')];
  const workspace=document.querySelector('.studio-workspace');
  const mobile=()=>window.matchMedia('(max-width:900px)').matches;
  const popovers=[...document.querySelectorAll('.transport-popover')];
  let previousFocus=null;
  function closeMenu({restore=false}={}){
    body.classList.remove('workspace-menu-open');
    backdrop.hidden=true;
    menu.querySelectorAll('[data-workspace-group]').forEach(x=>x.hidden=false);
    mobileButtons.forEach(b=>{if(b.dataset.mobileMenu)b.setAttribute('aria-expanded','false');});
    if(restore&&previousFocus?.isConnected)previousFocus.focus();
    previousFocus=null;
  }
  function openMenu(mode,trigger){
    if(!mobile())return;
    if(body.classList.contains('workspace-menu-open')&&trigger.getAttribute('aria-expanded')==='true'){closeMenu({restore:true});return;}
    popovers.forEach(p=>p.open=false);
    previousFocus=trigger;
    body.classList.add('workspace-menu-open');backdrop.hidden=false;
    const groups=mode==='studio'?new Set(['perform','produce']):null;
    menu.querySelectorAll('[data-workspace-group]').forEach(x=>x.hidden=!!groups&&!groups.has(x.dataset.workspaceGroup));
    mobileButtons.forEach(b=>{if(b.dataset.mobileMenu)b.setAttribute('aria-expanded',String(b===trigger));});
    menu.querySelector('.workspace-close')?.focus();
  }
  function sync(selected){
    navButtons.forEach(b=>{if(b===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    const id=selected?.dataset.tab;
    const isStudio=['tab-trackpad','tab-pads','tab-vocal','tab-mixer','tab-dj','tab-synth','tab-live','tab-projects'].includes(id);
    mobileButtons.forEach(b=>{
      const current=b.dataset.mobileTarget===id||(b.dataset.mobileMenu==='studio'&&isStudio)||(b.dataset.mobileMenu==='all'&&!isStudio&&!['tab-ai','tab-sequencer'].includes(id));
      if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
  }
  navButtons.forEach(b=>b.addEventListener('click',()=>{
    sync(b);closeMenu();popovers.forEach(p=>p.open=false);
    workspace.scrollTop=0;
    if(mobile()){const button=mobileButtons.find(x=>x.hasAttribute('aria-current'));button?.focus({preventScroll:true});}
  }));
  mobileButtons.forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.mobileTarget)navButtons.find(x=>x.dataset.tab===b.dataset.mobileTarget)?.click();
    else openMenu(b.dataset.mobileMenu,b);
  }));
  menu.querySelector('.workspace-close').addEventListener('click',()=>closeMenu({restore:true}));
  backdrop.addEventListener('click',()=>closeMenu({restore:true}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu({restore:true});popovers.forEach(p=>p.open=false);}});
  window.matchMedia('(max-width:900px)').addEventListener?.('change',()=>closeMenu());
  popovers.forEach(p=>p.addEventListener('toggle',()=>{if(p.open){closeMenu();popovers.filter(q=>q!==p).forEach(q=>q.open=false);}}));
  document.addEventListener('click',e=>popovers.forEach(p=>{if(p.open&&!p.contains(e.target))p.open=false;}));
  document.querySelectorAll('.export-quick-buttons button').forEach(b=>b.addEventListener('click',()=>{document.querySelector('#transport-export').open=false;}));
  sync(navButtons.find(b=>b.classList.contains('active')));
});
