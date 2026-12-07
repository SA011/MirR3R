// Method section: the figures of the paper shown step by step, like the supplementary video. Each figure (#geo, #pipe) is a stack of frames,
// every frame is the figure with a few more parts; frame i is shown while the current step is >= i, so new parts fade in over the old ones.
// Chapter buttons jump to a step (and stop the autoplay); the autoplay runs while the figure is on screen.
(function(){
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches, DELAY=1400;
  function stepper(root,names,frames){   // frames[i] = how many frames of the stack are shown at step i+1 (default: i+1)
    const imgs=root.querySelectorAll('.xp-stage img'), chap=root.querySelector('.xp-chap');
    let cur=0, timer=null, auto=!reduce, vis=false;
    chap.innerHTML=names.map(function(c,i){ return '<button type="button" data-i="'+(i+1)+'"><span>0'+(i+1)+'</span> '+c+'</button>'; }).join('')+'<button type="button" class="play"></button>';
    const play=chap.querySelector('.play'), btns=chap.querySelectorAll('button[data-i]');
    function set(n){ cur=n; const k=frames?frames[n-1]:n; imgs.forEach(function(im,i){ im.classList.toggle('show',i<k); }); btns.forEach(function(b){ b.classList.toggle('on',+b.dataset.i<=n); }); }
    function tick(){ clearTimeout(timer); if(!auto||!vis) return; timer=setTimeout(function(){ set(cur+1); if(cur===names.length){ auto=false; label(); } else tick(); },DELAY); }   // plays once: at the last step it stops and the button turns into Play
    function label(){ play.innerHTML=auto?'&#10074;&#10074; Pause':'&#9654; Play'; play.setAttribute('aria-label',auto?'pause the animation':'play the animation'); }
    btns.forEach(function(b){ b.onclick=function(){ auto=false; label(); clearTimeout(timer); set(+b.dataset.i); }; });
    play.onclick=function(){ auto=!auto; label(); if(auto) set(cur%names.length+1); tick(); };
    if(window.IntersectionObserver) new IntersectionObserver(function(es){ vis=es[0].isIntersecting; if(vis) tick(); else clearTimeout(timer); },{threshold:0.4}).observe(root);
    else vis=true;
    label(); set(1); tick();
  }
  const geo=document.getElementById('geo'), pipe=document.getElementById('pipe');
  if(pipe) stepper(pipe,['Pass 1','Mirror segmentation','Pass 2','Reflected geometry']);
})();
