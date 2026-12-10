// ---------- YouTube embed (set data-yt in index.html) ----------
(function(){
  const v=document.querySelector('.video'); if(!v) return;
  const id=v.dataset.yt; if(!id) return;
  v.innerHTML='<iframe src="https://www.youtube.com/embed/'+id+'" allowfullscreen loading="lazy" title="MirR3R video"></iframe>';
})();

// ---------- Bibtex copy ----------
(function(){
  const b=document.getElementById('copy'); if(!b) return;
  b.onclick=function(){
    const t=document.getElementById('bibtext').innerText;
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){
      b.textContent='Copied'; setTimeout(function(){b.textContent='Copy'},1500);
    }).catch(function(){});
  };
})();

// ---------- Before/after: one interactive 3D view in three parts (pretrained | MirR3R on top, ground truth below); the camera is shared ----------
(function(){
  const mbox=document.getElementById('cmp-model'), sbox=document.getElementById('cmp-scenes'), box=document.getElementById('cmp'), cv=document.getElementById('cmp-cv'), st=document.getElementById('cmp-st'),
        L1=document.getElementById('cmp-l1'), L2=document.getElementById('cmp-l2'), WA=document.getElementById('cmp-wa'), WB=document.getElementById('cmp-wb'), WC=document.getElementById('cmp-wc');
  if(!box) return;
  const NAMES={moge2:'MoGe-2',mast3r:'MASt3R',pi3:'π³'}, COL={moge2:'#D193A7',mast3r:'#E7BD2A',pi3:'#9C85C0'};
  const VAR=['pretrained','ours','gt'], BG=[0xf1f4f9,0xf1f4f9,0xe3e8f0], TOG=['real','tran','mirr','refl'];
  let list=[], cur=null, model='mast3r', p1=50, py=70, drag='', token=0;   // p1: vertical divider (%, pretrained | MirR3R); py: horizontal divider (%, everything below is ground truth)
  function hit(e){   // which divider is under the pointer ('' = none: the press orbits the camera)
    const r=cv.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top, X=r.width*p1/100, Y=r.height*py/100, tol=e.pointerType==='touch'?22:12,
          dv=y<=Y+tol?Math.abs(x-X):1e9, dh=Math.abs(y-Y);
    return Math.min(dv,dh)<tol?(dv<=dh?'v':'h'):''; }
  function mv(e){ const r=cv.getBoundingClientRect(); if(drag==='h') py=Math.max(8,Math.min(100,(e.clientY-r.top)/r.height*100)); else p1=Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)); upd(); }
  function grab(e){ const k=hit(e); if(!k) return false; drag=k; cv.setPointerCapture(e.pointerId); mv(e); return true; }
  const view=window.V3D&&V3D.create(cv,3,{grab:grab});
  if(!view){ st.textContent='The 3D comparison needs WebGL.'; return; }
  function upd(){   // labels are wiped in by the same edges as the parts of the canvas
    WA.style.clipPath='inset(0 '+(100-p1)+'% 0 0)'; WB.style.clipPath='inset(0 0 0 '+p1+'%)'; WC.style.clipPath='inset('+py+'% 0 0 0)';
    L1.style.left=p1+'%'; L1.style.height=py+'%'; L2.style.top=py+'%'; view.dirty(); }
  cv.addEventListener('pointermove',function(e){ if(drag){ mv(e); return; } if(!cv.classList.contains('orbiting')) cv.style.cursor=({v:'ew-resize',h:'ns-resize'})[hit(e)]||''; });
  function end(){ drag=''; } cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',end);
  view.draw=function(){ const s=view.size(), W=s[0], H=s[1], X=Math.round(W*p1/100), Y=Math.round(H*py/100);
    view.region(0,0,0,X,Y,BG[0]); view.region(1,X,0,W-X,Y,BG[1]); view.region(2,0,Y,W,H-Y,BG[2]); };
  upd();
  function vis(){ view.groups.forEach(function(g){ g.children.forEach(function(o){ const l=o.userData.layer; o.visible=document.getElementById('c-'+(l==='mixed'?'real':l)).checked; }); }); view.dirty(); }
  TOG.forEach(function(l){ document.getElementById('c-'+l).onchange=vis; });
  document.getElementById('cmp-reset').onclick=view.reset;
  function show(){
    const my=++token, b='data/'+cur.id+'/'+model+'/'; st.textContent='Loading…'; st.hidden=false;
    view.get(b+'meta.json','json').then(function(meta){
      const jobs=[];
      VAR.forEach(function(v,i){ const f=meta.variants[v]||{};
        Object.keys(f).forEach(function(l){ if(['real','tran','mirr','refl','mixed'].indexOf(l)<0) return;
          jobs.push(Promise.all([view.get(b+f[l]),view.get(b+(l==='real'?'real_rgb.bin':'mirror_rgb.bin'))]).then(function(r){ return [i,l,r[0],r[1]]; })); }); });
      return Promise.all(jobs).then(function(res){
        if(my!==token) return;
        view.setMeta(meta); [0,1,2].forEach(function(i){ view.clear(i); });
        res.forEach(function(r){ view.groups[r[0]].add(view.layer(r[1],r[2],r[3])); });
        vis(); st.hidden=true; });
    }).catch(function(e){ st.textContent=location.protocol==='file:'?'Open the page through a web server, not by double-click.':'Could not load data.'; console.error(e); });
  }
  function fillModels(){
    if(cur.models.indexOf(model)<0) model=cur.models[0];
    mbox.innerHTML=Object.keys(NAMES).map(function(m){ const on=cur.models.indexOf(m)>=0;
      return '<button type="button" class="mbtn'+(m===model?' on':'')+'" data-m="'+m+'"'+(on?'':' disabled')+' style="--c:'+COL[m]+'">'+NAMES[m]+'</button>'; }).join('');
    mbox.querySelectorAll('.mbtn').forEach(function(b){ b.onclick=function(){ model=b.dataset.m; fillModels(); show(); }; });
  }
  function fillScenes(){
    let g=null, html='';
    list.forEach(function(o){ if(o.group!==g){ if(g!==null) html+='</div></div>'; g=o.group; html+='<div class="sgroup"><h4>'+g+'</h4><div class="srow">'; }
      html+='<button type="button" class="scard'+(o===cur?' on':'')+'" data-s="'+o.id+'"><span class="thumb"><img src="data/'+o.id+'/'+o.model+'/inputs/0.jpg" alt="'+o.label+'">'+(o.has_mirror?'':'<i class="nomirror">No mirror</i>')+'</span><span>'+o.label+'</span></button>'; });
    sbox.innerHTML=html+'</div></div>';
    sbox.querySelectorAll('.scard').forEach(function(b){ b.onclick=function(){ cur=list.filter(function(o){return o.id===b.dataset.s})[0]; fillScenes(); fillModels(); show(); }; });
  }
  fetch('data/scenes.json').then(function(r){return r.json()}).then(function(l){ list=l; cur=list[0]; fillScenes(); fillModels(); show(); });
})();

// ---------- Dataset gallery: examples from the supplementary, click to expand ----------
(function(){
  const tabs=document.getElementById('ds-tabs'), grid=document.getElementById('ds-grid'), lead=document.getElementById('ds-lead'),
        modal=document.getElementById('ds-modal'), mt=document.getElementById('ds-mt'), mb=document.getElementById('ds-mb');
  if(!tabs) return;
  const A='assets/ds/';
  const SYN=[['front3d','FRONT-3D'],['matterport3d','Matterport3D'],['scenenet','SceneNet'],['replica','Replica'],['hm3d','HM3D'],['arkitscenes','ARKitScenes']];
  const SYNH=['RGB image','Depth w/ mirror','Transmitted depth','Normal','Instance'];
  const REALH=['Captured RGB','Captured LiDAR depth','Rendered RGB','Rendered depth','LiDAR depth (reprojected)','Mirror mask','Depth error'], RW=[384,384,512,512,512,512,512];
  const LEAD={
    syn:'MirRooms-Syn has 2,108 scenes with mirrors (25,095 scans, 449,969 images) from six sources. Mirrors are placed procedurally on walls, and every pixel in the mirror has a mirror depth and a transmitted depth. ',
    real:'MirRooms-Real has 8 scenes and 15,824 frames with mirrors. Each scene is scanned twice, once with the mirror and once with the mirror covered by a checkerboard, so every mirror pixel has a transmitted depth and a mirror-surface depth. '};
  let kind='syn', items=[], cur=-1;
  function list(k){ return k==='syn'?SYN.map(function(s){return {id:s[0],name:s[1],thumb:A+'syn_'+s[0]+'_thumb.jpg'}}):[1,2,3,4,5,6,7,8].map(function(n){return {id:n,name:'Scene '+n,thumb:A+'real_'+n+'_thumb.jpg?v=cap'}}); }
  function show(k){
    kind=k; items=list(k); lead.innerHTML=LEAD[k]+'<span class="clickhint"><i>\u261b</i> Click '+(k==='syn'?'an example':'a scene')+' for details</span>'; grid.className='dgrid '+k;
    grid.innerHTML=items.map(function(o,i){ return '<button type="button" class="dcard" data-i="'+i+'"><span class="dthumb"><img src="'+o.thumb+'" alt="'+o.name+'" loading="lazy"><i class="dexp">Details &#8599;</i></span><span class="dname">'+o.name+'</span></button>'; }).join('');
    grid.querySelectorAll('.dcard').forEach(function(b){ b.onclick=function(){ open(+b.dataset.i); }; });
  }
  function hdr(h,w,off){ return '<div class="dhead" style="'+(off?'margin-left:26px;':'')+'grid-template-columns:'+w.map(function(x){return x+'fr'}).join(' ')+'">'+h.map(function(t){return '<span>'+t+'</span>'}).join('')+'</div>'; }
  function open(i){
    cur=(i+items.length)%items.length; const o=items[cur];
    if(kind==='syn'){
      mt.textContent='MirRooms-Syn · '+o.name;
      mb.innerHTML='<div class="dwrap">'+hdr(SYNH,[1,1,1,1,1])+'<img class="dstrip" src="'+A+'syn_'+o.id+'.jpg" alt="'+o.name+' example"></div>'+
        '<p class="dcap">Depth with the mirror is the depth to the mirror surface; transmitted depth is the depth of the room seen through the mirror. Each row of the supplementary figure is one source.</p>';
    } else {
      mt.textContent='MirRooms-Real · '+o.name;
      mb.innerHTML='<div class="dwrap">'+hdr(REALH,RW,1)+
        '<div class="drow"><span class="dlab">mirror scan</span><img class="dstrip" src="'+A+'real_'+o.id+'_m.jpg" alt="mirror scan"></div>'+
        '<div class="drow"><span class="dlab">covered scan</span><img class="dstrip" src="'+A+'real_'+o.id+'_c.jpg" alt="covered scan"></div>'+
        '<div class="dbars"><figure><img src="'+A+'real_bar_depth.jpg" alt="depth colour bar"></figure><figure><img src="'+A+'real_bar_error.jpg" alt="error colour bar"></figure></div></div>'+
        '<p class="dcap">One frame from the mirror scan and one from the covered scan. Gray marks pixels without LiDAR depth. The captured image of the covered scan shows the checkerboard wallpaper on the mirror.</p>'+
        '<img class="dpc" src="'+A+'real_'+o.id+'_pc.jpg" alt="point clouds of '+o.name+'">'+
        '<p class="dcap">LiDAR points of the mirror scan, from a top view and an oblique view. The camera trajectory is colored from blue to red over time, and the mirror outline is magenta.</p>';
    }
    modal.hidden=false; document.body.classList.add('noscroll'); modal.querySelector('.dpanel').scrollTop=0;
  }
  function close(){ modal.hidden=true; document.body.classList.remove('noscroll'); }
  document.getElementById('ds-close').onclick=close;
  document.getElementById('ds-prev').onclick=function(){ open(cur-1); };
  document.getElementById('ds-next').onclick=function(){ open(cur+1); };
  modal.addEventListener('click',function(e){ if(e.target===modal) close(); });
  document.addEventListener('keydown',function(e){ if(modal.hidden) return; if(e.key==='Escape') close(); else if(e.key==='ArrowLeft') open(cur-1); else if(e.key==='ArrowRight') open(cur+1); });
  tabs.querySelectorAll('button').forEach(function(b){
    b.onclick=function(){ tabs.querySelectorAll('button').forEach(function(x){x.classList.remove('on')}); b.classList.add('on'); show(b.dataset.k); };
  });
  show('real');
})();

// ---------- Teaser selector (placeholders) ----------
(function(){
  const box=document.getElementById('tz-thumbs'); if(!box) return;
  const inn=document.getElementById('tz-in'), out=document.getElementById('tz-out');
  for(let i=1;i<=6;i++){
    const t=document.createElement('button'); t.className='thumb'+(i===1?' on':''); t.textContent='Ex. '+i;
    t.onclick=function(){
      box.querySelectorAll('.thumb').forEach(function(x){x.classList.remove('on')}); t.classList.add('on');
      inn.textContent='Input image '+i+' (TODO)'; out.textContent='MirR3R output '+i+' (TODO)'; // TODO: swap media
    };
    box.appendChild(t);
  }
})();

// ---------- Weight interpolation (interactive point clouds per alpha, data/interp/ + measured curves) ----------
(function(){
  const r=document.getElementById('ip'); if(!r) return;
  const cv=document.getElementById('ip-cv'), st=document.getElementById('ip-st'), lab=document.getElementById('ip-lab'), svg=document.getElementById('ip-chart'),
        mbox=document.getElementById('ip-model'), kbox=document.getElementById('ip-kind');
  const NAMES={moge2:'MoGe-2',mast3r:'MASt3R',pi3:'π³'}, COL={moge2:'#D193A7',mast3r:'#E7BD2A',pi3:'#9C85C0'};
  const KINDS=[['syn','MirRooms-Syn (mirror)'],['ood','7-Scenes (no mirror)']], KC={syn:'#1f77b4',ood:'#d95f02'};
  const hz=document.getElementById('ip-hz'), box=cv.parentNode, gtw=document.getElementById('ip-gtw');
  const view=window.V3D&&V3D.create(cv,2,{}), SZ=1.6, BG=0xf1f4f9;   // scene 0 = the cloud at alpha (left of the bar), scene 1 = ground truth (right); SZ: points are fewer than in the main viewer, so a bit larger
  if(!view){ st.textContent='The 3D view needs WebGL.'; return; }
  let model='moge2', kind='syn', D=null, idx=0, py=96, IM=null, tok=0, aObjs={};
  function gtpos(){ gtw.style.clipPath='inset(0 0 0 '+py+'%)'; hz.style.left=py+'%'; view.dirty(); }   // the label is wiped in by the same edge as the cloud
  view.draw=function(){ const s=view.size(), W=s[0], H=s[1], X=Math.round(W*py/100); view.region(0,0,0,X,H,BG); view.region(1,X,0,W-X,H,BG); };
  hz.addEventListener('pointerdown',function(e){ hz.setPointerCapture(e.pointerId); e.preventDefault(); });
  hz.addEventListener('pointermove',function(e){ if(!hz.hasPointerCapture(e.pointerId)) return; const b=box.getBoundingClientRect(); py=Math.max(0,Math.min(96,(e.clientX-b.left)/b.width*100)); gtpos(); });
  gtpos();
  const dirOf=function(){ return 'data/interp/'+kind+'_'+model+'/'; }, rgbOf=function(l){ return l==='real'?'real_rgb.bin':'mirror_rgb.bin'; };
  function layers(dir,files){ const ls=Object.keys(files);   // -> Promise of THREE.Points objects
    return Promise.all(ls.map(function(l){ return Promise.all([view.get(dir+files[l]),view.get(dir+rgbOf(l))]); })).then(function(res){ return res.map(function(x,i){ return view.layer(ls[i],x[0],x[1],SZ); }); }); }
  function load(){   // new model or dataset: camera, ground truth, then the alphas (fetched in the background, built when first shown)
    const my=++tok, dir=dirOf(); st.textContent='Loading…'; st.hidden=false;
    view.get(dir+'meta.json','json').then(function(meta){
      const gls=Object.keys(meta.gt);
      return Promise.all(gls.map(function(l){ return Promise.all([view.get(dir+meta.gt[l]),view.get(dir+rgbOf(l))]); })).then(function(res){
        if(my!==tok) return;
        IM=meta; view.setMeta(meta); view.clear(0); view.clear(1);   // setMeta first: the point size comes from this scene's radius
        const gl=res.map(function(x,i){ return view.layer(gls[i],x[0],x[1],SZ); });
        Object.keys(aObjs).forEach(function(a){ aObjs[a].forEach(function(o){ o.geometry.dispose(); o.material.dispose(); }); }); aObjs={};
        gl.forEach(function(o){ view.groups[1].add(o); }); showAlpha();
        meta.alphas.forEach(function(a){ Object.keys(meta.files[a]).forEach(function(l){ view.get(dir+meta.files[a][l]); }); });
      }); }).catch(function(e){ st.textContent=location.protocol==='file:'?'Open the page through a web server, not by double-click.':'Could not load data.'; console.error(e); });
  }
  function showAlpha(){
    if(!IM) return; const my=tok, a=IM.alphas[Math.min(idx,IM.alphas.length-1)];
    (aObjs[a]?Promise.resolve(aObjs[a]):layers(dirOf(),IM.files[a]).then(function(o){ return aObjs[a]=o; })).then(function(os){
      if(my!==tok||IM.alphas[Math.min(idx,IM.alphas.length-1)]!==a) return;
      const g=view.groups[0]; g.children.slice().forEach(function(o){ g.remove(o); }); os.forEach(function(o){ g.add(o); }); st.hidden=true; view.dirty(); });
  }
  const W=360,H=270,L=50,Rr=12,T=12,B=40;
  function fmt(a){ return a.toFixed(1); }
  function fillBtns(){
    mbox.innerHTML=['moge2','mast3r','pi3'].map(function(m){ return '<button type="button" class="mbtn'+(m===model?' on':'')+'" data-m="'+m+'" style="--c:'+COL[m]+'">'+NAMES[m]+'</button>'; }).join('');
    mbox.querySelectorAll('.mbtn').forEach(function(b){ b.onclick=function(){ model=b.dataset.m; fillBtns(); IM=null; load(); show(); }; });
    kbox.innerHTML=KINDS.map(function(k){ return '<button type="button" class="vbtn'+(k[0]===kind?' on':'')+'" data-k="'+k[0]+'">'+k[1]+'</button>'; }).join('');
    kbox.querySelectorAll('.vbtn').forEach(function(b){ b.onclick=function(){ kind=b.dataset.k; fillBtns(); IM=null; load(); show(); }; });
  }
  function chart(){   // styled like figure/weight_interpolation.pdf (one panel per model, chosen with the buttons)
    if(!D) return;
    const al=D.alpha, c=D.curves[model], all=c.mirror.concat(c.ood).concat([0]);
    let lo=Math.min.apply(null,all), hi=Math.max.apply(null,all); const pad=(hi-lo)*0.05; lo-=pad; hi+=pad;
    const x=function(a){return L+(0.04+a*0.92)*(W-L-Rr)}, y=function(v){return T+(hi-v)/(hi-lo)*(H-T-B)};
    const step=(hi-lo)>70?20:10; let g='';
    for(let t=Math.ceil(lo/step)*step;t<=hi;t+=step) g+='<line x1="'+L+'" x2="'+(W-Rr)+'" y1="'+y(t)+'" y2="'+y(t)+'" stroke="#e6e6e6"/><text x="'+(L-6)+'" y="'+(y(t)+4)+'" font-size="11" fill="#333" text-anchor="end">'+t+'</text>';
    for(let t=0;t<=1.001;t+=0.2) g+='<line x1="'+x(t)+'" x2="'+x(t)+'" y1="'+T+'" y2="'+(H-B)+'" stroke="#e6e6e6"/><text x="'+x(t)+'" y="'+(H-B+16)+'" font-size="11" fill="#333" text-anchor="middle">'+t.toFixed(1)+'</text>';
    g+='<line x1="'+L+'" x2="'+(W-Rr)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="#111"/>';
    const a=al[idx];
    g+='<line x1="'+x(a)+'" x2="'+x(a)+'" y1="'+T+'" y2="'+(H-B)+'" stroke="#363636" stroke-dasharray="4 3"/>';
    ['syn','ood'].forEach(function(k){
      const v=c[k==='syn'?'mirror':'ood'];
      let d=''; al.forEach(function(aa,i){ d+=(i?'L':'M')+x(aa).toFixed(1)+' '+y(v[i]).toFixed(1); });
      g+='<path d="'+d+'" fill="none" stroke="'+KC[k]+'" stroke-width="1.8"/>';
      al.forEach(function(aa,i){ const on=i===idx, px=x(aa), py=y(v[i]);
        g+=k==='syn'?'<circle cx="'+px+'" cy="'+py+'" r="'+(on?6:3.2)+'" fill="'+KC[k]+'"/>':'<rect x="'+(px-(on?5.5:3))+'" y="'+(py-(on?5.5:3))+'" width="'+(on?11:6)+'" height="'+(on?11:6)+'" fill="'+KC[k]+'"/>'; });
    });
    g+='<rect x="'+L+'" y="'+T+'" width="'+(W-L-Rr)+'" height="'+(H-T-B)+'" fill="none" stroke="#111"/>';
    g+='<text x="'+((L+W-Rr)/2)+'" y="'+(H-3)+'" font-size="12" fill="#222" text-anchor="middle">α  (0 = pretrained, 1 = ours)</text>';
    g+='<text transform="translate(12 '+((T+H-B)/2)+') rotate(-90)" font-size="12" fill="#222" text-anchor="middle">% improvement vs pretrained (α=0)</text>';
    svg.innerHTML=g;
    document.getElementById('ip-title').innerHTML=NAMES[model]; document.getElementById('ip-title').style.color=COL[model];
    document.getElementById('ip-vals').innerHTML='α = '+a.toFixed(1)+': <b style="color:'+KC.syn+'">'+sg(c.mirror[idx])+'</b> on mirror scenes, <b style="color:'+KC.ood+'">'+sg(c.ood[idx])+'</b> without mirror';
  }
  function sg(v){ return (v>=0?'+':'−')+Math.abs(v).toFixed(1)+'%'; }
  function show(){
    const al=D?D.alpha:[0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,1];
    idx=Math.min(al.length-1,Math.round(+r.value*(al.length-1)));
    const a=fmt(al[idx]);
    showAlpha();
    lab.innerHTML='&alpha; = '+a;
    chart();
  }
  r.addEventListener('input',show);
  fetch('data/interp_curves.json').then(function(x){return x.json()}).then(function(j){ D=j; r.max=1; r.step=0.1; show(); }).catch(function(e){ console.error(e); });
  fillBtns(); load(); show();
})();

// ---------- disabled buttons do nothing on click ----------
document.querySelectorAll('.btn[aria-disabled="true"]').forEach(function(b){
  b.addEventListener('click',function(e){e.preventDefault()});
});

// ---------- scene rows: one row, slides sideways (arrows, drag, wheel) ----------
(function(){
  ['scenes','cmp-scenes'].forEach(function(id){
    const el=document.getElementById(id); if(!el) return;
    const w=document.createElement('div'); w.className='sl'; el.parentNode.insertBefore(w,el); w.appendChild(el);
    const L=document.createElement('button'), R=document.createElement('button');
    L.type=R.type='button'; L.className='sarr l'; R.className='sarr r'; L.innerHTML='&#8249;'; R.innerHTML='&#8250;'; L.setAttribute('aria-label','scroll left'); R.setAttribute('aria-label','scroll right');
    w.appendChild(L); w.appendChild(R);
    function arr(){ L.hidden=el.scrollLeft<4; R.hidden=el.scrollLeft+el.clientWidth>=el.scrollWidth-4; }
    L.onclick=function(){ el.scrollBy({left:-el.clientWidth*0.8,behavior:'smooth'}); }; R.onclick=function(){ el.scrollBy({left:el.clientWidth*0.8,behavior:'smooth'}); };
    el.addEventListener('scroll',arr); window.addEventListener('resize',arr);
    new MutationObserver(function(){ arr(); }).observe(el,{childList:true,subtree:true}); setTimeout(arr,300); setTimeout(arr,1500);
    let down=false,x0=0,s0=0,moved=false;
    el.addEventListener('pointerdown',function(e){ if(e.pointerType==='touch') return; down=true; moved=false; x0=e.clientX; s0=el.scrollLeft; });
    window.addEventListener('pointermove',function(e){ if(!down) return; const dx=e.clientX-x0; if(Math.abs(dx)>5){ moved=true; el.classList.add('drag'); } if(moved) el.scrollLeft=s0-dx; });
    window.addEventListener('pointerup',function(){ down=false; el.classList.remove('drag'); });
    el.addEventListener('click',function(e){ if(moved){ e.stopPropagation(); e.preventDefault(); moved=false; } },true);
  });
})();

// ---------- scene categories: one pill per dataset above each scene row; only the chosen category's scenes are listed ----------
(function(){
  ['scenes','cmp-scenes'].forEach(function(id){
    const el=document.getElementById(id); if(!el) return;
    const bar=document.createElement('div'); bar.className='cats'; el.closest('.sl').parentNode.insertBefore(bar,el.closest('.sl'));
    let cat=null;
    function groups(){ return Array.prototype.slice.call(el.querySelectorAll('.sgroup')); }
    function apply(){
      const gs=groups(); if(!gs.length) return;
      const names=gs.map(function(g){ return g.querySelector('h4').textContent; });
      const on=el.querySelector('.scard.on'), cur=on?on.closest('.sgroup').querySelector('h4').textContent:names[0];
      if(cat===null||names.indexOf(cat)<0||(on&&cat!==cur&&!bar.dataset.pick)) cat=cur; delete bar.dataset.pick;
      if(bar.children.length!==names.length){ bar.innerHTML=names.map(function(n){ return '<button type="button" data-c="'+n+'">'+n+'</button>'; }).join('');
        bar.querySelectorAll('button').forEach(function(b){ b.onclick=function(){ cat=b.dataset.c; bar.dataset.pick='1'; const g=groups().filter(function(x){ return x.querySelector('h4').textContent===cat; })[0];
          const first=g&&g.querySelector('.scard'); if(first) first.click(); apply(); el.scrollLeft=0; }; }); }
      gs.forEach(function(g,i){ g.hidden=names[i]!==cat; g.querySelector('h4').hidden=true; });
      bar.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',b.dataset.c===cat); });
    }
    new MutationObserver(apply).observe(el,{childList:true}); apply();
  });
})();
