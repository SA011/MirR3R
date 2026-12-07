// Interactive 3D viewer: loads data/<scene>/<model>/ (see DATA_SPEC.md, tools/export_scene.py)
(function(){
  const cv=document.getElementById('gl'); if(!cv||!window.THREE) return;
  let R;
  try{ R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); }
  catch(e){ cv.outerHTML='<div class="ph" style="height:300px">3D viewer needs WebGL.</div>'; return; }
  let SCENES={}, GROUPS=[];   // filled from data/scenes.json (tools/build_all.py)
  const VMAIN=[['pretrained','Pretrained'],['ours','MirR3R'],['gt','Ground truth']],
        VMORE=[['pre2pass','Pretrained + 2-pass'],['ft_tran','FT: transmitted only'],['ft_mirr','FT: mirror only']],
        DESC={pretrained:'The original model in one pass. It places the mirror region as a portal or as a poster.',
              ours:'MirR3R with two passes: transmitted, mirror and reflected points.',
              gt:'Ground truth: transmitted, mirror and reflected points.',
              pre2pass:'The original model run with the same two passes, without fine-tuning.',
              ft_tran:'FT = fine-tuned. Fine-tuned with only the transmitted target. It sees through the mirror, but gives no mirror surface or reflected points.',
              ft_mirr:'FT = fine-tuned. Fine-tuned with only the mirror-surface target. It gives the mirror surface, but not what is behind it.'};
  const MODELS={moge2:'MoGe-2',mast3r:'MASt3R',pi3:'π³'};
  const COL={tran:0xe8782a,mirr:0x3f87b3,refl:0x9aa81f,mixed:0x7a5cc0};
  const TINT=0.5;
  const LAY=['real','tran','mirr','refl','mixed'], TOG=['real','tran','mirr','refl'];
  const $=function(i){return document.getElementById(i)};
  const S=new THREE.Scene(), C=new THREE.PerspectiveCamera(40,1,0.01,100), G=new THREE.Group(); S.add(G);
  G.scale.set(1,-1,-1);   // image coords (y down, z forward) -> y up
  let cur=null,objs={},rad=1;

  const vrBox=$('variant'), vr={value:'ours'}, mdBox=$('model'), md={value:'mast3r'}, sc={value:null};
  const scBox=$('scenes');   // scene list below the viewer: one card per scene, preview = first input view
  function fillScenes(){   // grouped by dataset; scenes without a mirror are marked
    scBox.innerHTML=GROUPS.map(function(g){
      return '<div class="sgroup"><h4>'+g+'</h4><div class="srow">'+Object.keys(SCENES).filter(function(k){return SCENES[k].group===g}).map(function(k){ const o=SCENES[k];
        return '<button type="button" class="scard'+(k===sc.value?' on':'')+'" data-s="'+k+'"><span class="thumb"><img src="data/'+k+'/'+o.models[0]+'/inputs/0.jpg" alt="'+o.label+'">'+(o.has_mirror?'':'<i class="nomirror">No mirror</i>')+'</span><span>'+o.label+'</span></button>'; }).join('')+'</div></div>'; }).join('');
    const on=scBox.querySelector('.scard.on'); if(on) scBox.scrollLeft=on.offsetLeft-scBox.clientWidth/2+on.offsetWidth/2;   // keep the selected card in view (horizontal only)
    scBox.querySelectorAll('.scard').forEach(function(b){ b.onclick=function(){ if(sc.value===b.dataset.s) return; sc.value=b.dataset.s;
      scBox.querySelectorAll('.scard').forEach(function(x){x.classList.toggle('on',x===b)}); fillModels(); load(); }; });
  }
  function fillVariants(){
    const btn=function(v,small){return '<button type="button" class="vbtn'+(small?' small':'')+(v[0]===vr.value?' on':'')+'" data-v="'+v[0]+'" title="'+DESC[v[0]]+'">'+v[1]+'</button>'};
    vrBox.innerHTML=VMAIN.map(function(v){return btn(v,0)}).join('')+'<span class="vsep"></span>'+VMORE.map(function(v){return btn(v,1)}).join('');
    vrBox.querySelectorAll('.vbtn').forEach(function(b){ b.onclick=function(){ if(vr.value===b.dataset.v) return; vr.value=b.dataset.v;
      vrBox.querySelectorAll('.vbtn').forEach(function(x){x.classList.toggle('on',x===b)}); load(); }; });
  }
  const MCOL={moge2:'#D193A7',mast3r:'#E7BD2A',pi3:'#9C85C0'};
  function fillModels(){   // three colored buttons; a model without data for this scene is greyed out
    const have=SCENES[sc.value].models; if(have.indexOf(md.value)<0) md.value=have[0];
    mdBox.innerHTML=Object.keys(MODELS).map(function(m){ const on=have.indexOf(m)>=0;
      return '<button type="button" class="mbtn'+(m===md.value?' on':'')+'" data-m="'+m+'"'+(on?'':' disabled')+' style="--c:'+MCOL[m]+'">'+MODELS[m]+'</button>'; }).join('');
    mdBox.querySelectorAll('.mbtn').forEach(function(b){ b.onclick=function(){ if(md.value===b.dataset.m) return; md.value=b.dataset.m;
      mdBox.querySelectorAll('.mbtn').forEach(function(x){x.classList.toggle('on',x===b)}); load(); }; });
  }

  const cache={};
  function get(u,t){ if(!cache[u]) cache[u]=fetch(u).then(function(r){if(!r.ok) throw u; return t==='json'?r.json():r.arrayBuffer()}); return cache[u]; }
  const base=function(){ const s=new URLSearchParams(location.search).get('src'); return s?'_tmp_interp/'+s+'/':'data/'+sc.value+'/'+md.value+'/'; };   // ?src=<dir> only for tools/build_interp.py renders

  function mk(xyz,rgb,n,color,size,tint,opacity){
    const pos=new Float32Array(n*3), col=new Float32Array(n*3), k=[]; let m=0;
    const c=new THREE.Color(color||0);
    for(let i=0;i<n;i++){ const x=xyz[3*i];
      if(x===-32768||xyz[3*i+1]===-32768||xyz[3*i+2]===-32768) continue;
      pos[3*m]=x/32000; pos[3*m+1]=xyz[3*i+1]/32000; pos[3*m+2]=xyz[3*i+2]/32000;
      const t=rgb?(tint||0):1;   // tint: share of the layer color mixed into the image color
      col[3*m]=(rgb?rgb[3*i]/255:0)*(1-t)+c.r*t; col[3*m+1]=(rgb?rgb[3*i+1]/255:0)*(1-t)+c.g*t; col[3*m+2]=(rgb?rgb[3*i+2]/255:0)*(1-t)+c.b*t;
      m++; }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos.subarray(0,3*m),3));
    g.setAttribute('color',new THREE.BufferAttribute(col.subarray(0,3*m),3));
    return new THREE.Points(g,new THREE.PointsMaterial({size:size,vertexColors:true,sizeAttenuation:true,transparent:opacity<1,opacity:opacity,depthWrite:opacity>=1}));
  }

  let token=0;
  function load(){
    const my=++token, b=base(), st=$('v-status'); st.textContent='Loading…'; if($('v-desc')) $('v-desc').textContent=DESC[vr.value]||'';
    get(b+'meta.json','json').then(function(meta){
      rad=meta.focus_r;
      if(cur!==b){ cur=b; setHome(meta); }
      vrBox.querySelectorAll('.vbtn').forEach(function(b){ b.disabled=!meta.variants[b.dataset.v]; });
      const files=meta.variants[vr.value]||{};
      TOG.forEach(function(l){ const on=!!files[l]||(l==='real'&&!!files.mixed), cb=$('l-'+l); cb.disabled=!on; cb.parentNode.style.opacity=on?1:0.35; });
      const hasMixed=!!files.mixed;
      const jobs=LAY.filter(function(l){return files[l]}).map(function(l){
        const rgbF=l==='real'?'real_rgb.bin':'mirror_rgb.bin';
        return Promise.all([get(b+files[l]),get(b+rgbF)]).then(function(r){
          const xyz=new Int16Array(r[0]), n=xyz.length/3, rgb=new Uint8Array(r[1]);
          const sz=rad*0.02;
          if(l==='real') return [l,mk(xyz,rgb,n,0,sz,0,1)];
          if(l==='mirr') return [l,mk(xyz,null,n,COL.mirr,sz,1,0.15)];                // mirror surface: see-through blue
          return [l,mk(xyz,rgb,n,COL[l],sz,l==='mixed'?0:TINT,1)];                    // tran / refl: image color + tint; mixed (pretrained): plain image color
        });
      });
      return Promise.all(jobs).then(function(res){
        if(my!==token) return;
        Object.keys(objs).forEach(function(k){G.remove(objs[k]); objs[k].geometry.dispose();}); objs={};
        res.forEach(function(r){objs[r[0]]=r[1]; G.add(r[1]);});
        G.position.set(-meta.focus[0],meta.focus[1],meta.focus[2]); apply(); st.textContent='';
      });
    }).catch(function(e){ $('v-status').textContent=location.protocol==='file:'?'Open the page through a web server (see README), not by double-click.':'Could not load data.'; console.error(e); });
  }
  function apply(){ LAY.forEach(function(l){ if(objs[l]) objs[l].visible=$(l==='mixed'?'l-real':'l-'+l).checked; }); }
  TOG.forEach(function(l){ $('l-'+l).onchange=apply; });

  // ---- free camera: explicit pose (C.position, C.quaternion) + pivot T (scene center) ----
  const T=new THREE.Vector3(), V3=THREE.Vector3, RC=new THREE.Raycaster();
  let home=null, UP=new V3(0,1,0);   // UP: the scene vertical (first camera up, snapped to the nearest axis), the turntable axis
  function snapUp(v){ const a=[Math.abs(v.x),Math.abs(v.y),Math.abs(v.z)], i=a.indexOf(Math.max.apply(null,a)); return new V3(i===0?Math.sign(v.x):0,i===1?Math.sign(v.y):0,i===2?Math.sign(v.z):0); }
  const dist=function(){return C.position.distanceTo(T)};
  function inputs(meta){   // one column per view: the input view with its mirror mask right below it; the row scrolls sideways
    const box=$('v-inputs'), b=base(); let h='';
    for(let v=0;v<meta.V;v++) h+='<div class="icol"><figure><img src="'+b+'inputs/'+v+'.jpg" alt="input view '+(v+1)+'"></figure>'
      +(meta.has_mirror?'<figure><img class="mask" src="'+b+'inputs/mask'+v+'.png" alt="mirror mask '+(v+1)+'"></figure>':'')+'</div>';
    box.className='v-inputs';
    box.innerHTML='<div class="irow">'+h+'</div>'+(meta.has_mirror?'':'<p class="nomirror-note">No mirror in this scene, so there is no mask and only real points.</p>');
  }
  function setHome(meta){
    // start exactly at the first input camera (pose and FOV recovered from GT, see tools/export_scene.py);
    // pivot = scene center (median of the GT real + mirror points = origin of the viewer space)
    const c=meta.cam, r=meta.focus_r, m=c.R;
    C.position.fromArray(c.pos);
    C.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(m[0],m[3],m[6]),new V3(m[1],m[4],m[7]),new V3(m[2],m[5],m[8])));
    C.fov=c.fov; T.set(0,0,0);
    const QS=new URLSearchParams(location.search), auto=QS.get('view')==='auto'&&meta.view, up0=new V3(0,1,0).applyQuaternion(C.quaternion);
    UP=snapUp(up0);
    if(auto) T.fromArray(meta.view.t);   // auto view (tools/auto_view.py): side-on, from above, aimed at the real + transmitted points
    const rr=auto?meta.view.r:r; C.near=Math.min(r,rr)*0.01; C.far=Math.max(r,rr)*200; C.updateProjectionMatrix();
    const o=auto?meta.view.yaw:parseFloat(QS.get('orbit')||0);   // ?orbit=deg: start rotated about the pivot
    if(o){ const q=new THREE.Quaternion().setFromAxisAngle(up0,o*Math.PI/180); C.position.sub(T).applyQuaternion(q).add(T); C.quaternion.premultiply(q); }
    const el=auto?meta.view.el:parseFloat(QS.get('el')||0);   // ?el=deg: raise the camera
    if(el){ const ax=new V3(1,0,0).applyQuaternion(C.quaternion), q2=new THREE.Quaternion().setFromAxisAngle(ax,-el*Math.PI/180); C.position.sub(T).applyQuaternion(q2).add(T); C.quaternion.premultiply(q2); }
    const ft=parseFloat(QS.get('fit')||(auto?meta.view.fit:0));   // ?fit=1.3: distance so that the scene radius x1.3 fills the frame
    if(ft){ const d=rr*ft/Math.sin(Math.min(c.fov,c.fov*C.aspect)*Math.PI/360); C.position.sub(T).setLength(d).add(T); }
    if(auto){ C.up.copy(UP); C.lookAt(T); }
    const zf=parseFloat(QS.get('zoom')||1); if(zf!==1) C.position.sub(T).multiplyScalar(zf).add(T);
    home={P:C.position.clone(),q:C.quaternion.clone(),T:T.clone(),d:dist()};
    inputs(meta);
  }
  function resetView(){ if(!home) return; C.position.copy(home.P); C.quaternion.copy(home.q); T.copy(home.T); }
  function rot(dx,dy){   // turntable about T: left-right turns about the scene's vertical, up-down tilts about the camera's right axis (clamped, never flips over)
    const k=0.006, qy=new THREE.Quaternion().setFromAxisAngle(UP,-dx*k);
    C.position.sub(T).applyQuaternion(qy).add(T); C.quaternion.premultiply(qy);
    const off=C.position.clone().sub(T), el=Math.asin(Math.max(-1,Math.min(1,off.dot(UP)/(off.length()||1)))), d=Math.max(-1.45,Math.min(1.45,el+dy*k))-el;
    if(d){ const qp=new THREE.Quaternion().setFromAxisAngle(new V3(1,0,0).applyQuaternion(C.quaternion),-d);   // drag down = camera up = the scene follows the cursor down
      C.position.sub(T).applyQuaternion(qp).add(T); C.quaternion.premultiply(qp).normalize(); }
  }
  function pan(dx,dy){
    const h=2*dist()*Math.tan(C.fov*Math.PI/360)/cv.clientHeight,
          s=new V3(1,0,0).applyQuaternion(C.quaternion).multiplyScalar(-dx*h).addScaledVector(new V3(0,1,0).applyQuaternion(C.quaternion),dy*h);
    C.position.add(s); T.add(s);
  }
  function rayAt(cx,cy){
    const rc=cv.getBoundingClientRect(), nx=((cx-rc.left)/rc.width)*2-1, ny=-(((cy-rc.top)/rc.height)*2-1);
    return new V3(nx,ny,0.5).unproject(C).sub(C.position).normalize();
  }
  function zoomAt(f,cx,cy){   // dolly toward the point under the cursor; pivot T stays
    const dd=dist(), step=dd*(1-f), P=C.position.clone().addScaledVector(rayAt(cx,cy),step);
    if(home && step>0 && P.distanceTo(T)<home.d*0.02) return;
    if(home && P.distanceTo(T)>home.d*40) return;
    C.position.copy(P);
  }
  function recenter(cx,cy){   // double-click: make the clicked surface point the pivot
    RC.params.Points.threshold=rad*0.02; RC.set(C.position,rayAt(cx,cy));
    const vis=Object.keys(objs).map(function(k){return objs[k]}).filter(function(o){return o.visible});
    G.updateMatrixWorld(true);
    const hit=RC.intersectObjects(vis,false).sort(function(a,b){return a.distance-b.distance})[0];
    if(hit) T.copy(hit.point);
  }
  const ptr=new Map(); let lastPinch=0,lastMid=null;
  cv.style.touchAction='none'; cv.tabIndex=0;
  cv.addEventListener('contextmenu',function(e){e.preventDefault()});
  cv.addEventListener('pointerdown',function(e){ cv.focus(); cv.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId,{x:e.clientX,y:e.clientY,b:e.button,shift:e.shiftKey||e.ctrlKey||e.metaKey}); lastPinch=0; });
  cv.addEventListener('pointerup',function(e){ptr.delete(e.pointerId); lastPinch=0;});
  cv.addEventListener('pointercancel',function(e){ptr.delete(e.pointerId); lastPinch=0;});
  cv.addEventListener('pointermove',function(e){ const p=ptr.get(e.pointerId); if(!p) return;
    const dx=e.clientX-p.x, dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY;
    if(ptr.size===2){ const a=Array.from(ptr.values()), dist2=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),
        mx=(a[0].x+a[1].x)/2,my=(a[0].y+a[1].y)/2;
      if(lastPinch){ zoomAt(lastPinch/dist2,mx,my); pan(mx-lastMid[0],my-lastMid[1]); } lastPinch=dist2; lastMid=[mx,my]; return; }
    if(p.b===2||p.b===1||p.shift) pan(dx,dy); else rot(dx,dy); });
  cv.addEventListener('wheel',function(e){ e.preventDefault(); zoomAt(Math.exp(e.deltaY*0.0015),e.clientX,e.clientY); },{passive:false});
  cv.addEventListener('dblclick',function(e){recenter(e.clientX,e.clientY)});
  const keys={}; window.addEventListener('keydown',function(e){ if(document.activeElement===cv) keys[e.key.toLowerCase()]=1; });
  window.addEventListener('keyup',function(e){ delete keys[e.key.toLowerCase()]; });
  function fly(){ if(!home) return; const s=dist()*0.02, m=new V3();
    if(keys.w||keys.arrowup) m.z-=1; if(keys.s||keys.arrowdown) m.z+=1; if(keys.a||keys.arrowleft) m.x-=1; if(keys.d||keys.arrowright) m.x+=1;
    if(keys.e) m.y+=1; if(keys.q) m.y-=1;
    if(m.lengthSq()){ const t=m.applyQuaternion(C.quaternion).multiplyScalar(s); C.position.add(t); T.add(t); } }

  function resize(){ const w=cv.clientWidth,h=cv.clientHeight; R.setSize(w,h,false); C.aspect=w/h; C.updateProjectionMatrix(); }
  window.addEventListener('resize',resize); resize();
  (function loop(){ fly(); R.render(S,C); requestAnimationFrame(loop); })();
  $('v-reset').onclick=resetView;
  const Q=new URLSearchParams(location.search);   // ?scene=s03&var=gt&refl=1&tran=0&orbit=30&clean=1
  if(Q.get('clean')) document.body.classList.add('clean');
  if(Q.get('refl')==='0') $('l-refl').checked=false; if(Q.get('tran')==='0') $('l-tran').checked=false;
  if(Q.get('var')) vr.value=Q.get('var'); if(Q.get('model')) md.value=Q.get('model');
  fetch('data/scenes.json').then(function(r){return r.json()}).then(function(list){
    list.forEach(function(o){ SCENES[o.id]={label:o.label,group:o.group,models:o.models||[o.model],has_mirror:o.has_mirror,V:o.V}; if(GROUPS.indexOf(o.group)<0) GROUPS.push(o.group); });
    sc.value=(Q.get('scene')&&SCENES[Q.get('scene')])?Q.get('scene'):list[0].id;
    fillScenes(); fillModels(); fillVariants(); load();
  }).catch(function(e){ $('v-status').textContent=location.protocol==='file:'?'Open the page through a web server, not by double-click.':'Could not load data.'; console.error(e); });
})();
