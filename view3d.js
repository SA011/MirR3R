// Small shared 3D view for the Before/After and Weight Interpolation sections (the main viewer is viewer.js).
// V3D.create(canvas, nScenes, {grab}) -> view or null (no WebGL). One camera, one renderer, nScenes scenes; the host decides which
// scene is drawn in which part of the canvas (view.region), so the cameras of all parts stay identical.
// Camera: same trackball as viewer.js (drag = orbit, right/shift-drag = pan, wheel = zoom once the canvas has focus, double-click = reset).
(function(){
  if(!window.THREE) return;
  const V3=THREE.Vector3, cache={};
  function get(u,t){ if(!cache[u]) cache[u]=fetch(u).then(function(r){ if(!r.ok) throw new Error(u); return t==='json'?r.json():r.arrayBuffer(); }); return cache[u]; }

  function create(cv,n,opts){
    opts=opts||{};
    let R; try{ R=new THREE.WebGLRenderer({canvas:cv,antialias:true}); }catch(e){ return null; }
    R.setPixelRatio(Math.min(window.devicePixelRatio||1,2)); R.autoClear=false;
    const C=new THREE.PerspectiveCamera(40,1,0.01,100), T=new V3(), scenes=[], groups=[];
    for(let i=0;i<n;i++){ const s=new THREE.Scene(), g=new THREE.Group(); g.scale.set(1,-1,-1); s.add(g); scenes.push(s); groups.push(g); }   // image coords (y down, z forward) -> y up
    let home=null, UP=new V3(0,1,0),  rad=1, W=0, H=0, dirty=true, visible=true;
    const view={C:C,scenes:scenes,groups:groups,get:get,canvas:cv,draw:null};
    view.dirty=function(){ dirty=true; };
    view.size=function(){ return [W,H]; };

    function resize(){ const w=cv.clientWidth, h=cv.clientHeight; if(!w||!h||(w===W&&h===H)) return; W=w; H=h; R.setSize(w,h,false); C.aspect=w/h; C.updateProjectionMatrix(); dirty=true; }
    if(window.ResizeObserver) new ResizeObserver(resize).observe(cv); window.addEventListener('resize',resize); resize();
    if(window.IntersectionObserver) new IntersectionObserver(function(es){ visible=es[0].isIntersecting; if(visible){ resize(); dirty=true; } }).observe(cv);

    // layer -> THREE.Points. xyz int16 (x3), rgb uint8 (x3) or null; tint = share of the layer color mixed into the image color
    view.mk=function(xyz,rgb,color,tint,opacity,sizeMul){
      const cnt=xyz.length/3, pos=new Float32Array(cnt*3), col=new Float32Array(cnt*3), c=new THREE.Color(color||0), t=rgb?(tint||0):1; let m=0;
      for(let i=0;i<cnt;i++){ const x=xyz[3*i]; if(x===-32768||xyz[3*i+1]===-32768||xyz[3*i+2]===-32768) continue;
        pos[3*m]=x/32000; pos[3*m+1]=xyz[3*i+1]/32000; pos[3*m+2]=xyz[3*i+2]/32000;
        col[3*m]=(rgb?rgb[3*i]/255:0)*(1-t)+c.r*t; col[3*m+1]=(rgb?rgb[3*i+1]/255:0)*(1-t)+c.g*t; col[3*m+2]=(rgb?rgb[3*i+2]/255:0)*(1-t)+c.b*t; m++; }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.BufferAttribute(pos.subarray(0,3*m),3));
      g.setAttribute('color',new THREE.BufferAttribute(col.subarray(0,3*m),3));
      return new THREE.Points(g,new THREE.PointsMaterial({size:rad*0.02*(sizeMul||1),vertexColors:true,sizeAttenuation:true,transparent:opacity<1,opacity:opacity,depthWrite:opacity>=1}));
    };
    // one layer of a variant, colored like the main viewer: real/mixed = image colors, tran/refl = image colors tinted, mirr = see-through blue
    view.layer=function(l,xb,rb,sizeMul){ const xyz=new Int16Array(xb), rgb=new Uint8Array(rb), K=window.V3D.COL; let o;
      if(l==='real') o=view.mk(xyz,rgb,0,0,1,sizeMul);
      else if(l==='mirr') o=view.mk(xyz,null,K.mirr,1,0.15,sizeMul);
      else o=view.mk(xyz,rgb,K[l]||0,l==='mixed'?0:0.5,1,sizeMul);
      o.userData.layer=l; return o; };
    view.clear=function(i){ const g=groups[i]; while(g.children.length){ const o=g.children.pop(); o.geometry.dispose(); o.material.dispose(); } dirty=true; };

    // start at the first input camera, then the stored auto view (meta.view: yaw, elevation, target, radius, fit), as in viewer.js
    view.setMeta=function(meta){
      resize();
      const c=meta.cam, r=meta.focus_r, m=c.R, v=meta.view; rad=r;
      C.position.fromArray(c.pos);
      C.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(m[0],m[3],m[6]),new V3(m[1],m[4],m[7]),new V3(m[2],m[5],m[8])));
      C.fov=c.fov; T.set(0,0,0);
      const up0=new V3(0,1,0).applyQuaternion(C.quaternion), ua=[Math.abs(up0.x),Math.abs(up0.y),Math.abs(up0.z)], ui=ua.indexOf(Math.max.apply(null,ua));
      UP=new V3(ui===0?Math.sign(up0.x):0,ui===1?Math.sign(up0.y):0,ui===2?Math.sign(up0.z):0);   // scene vertical: first camera up snapped to the nearest axis (turntable axis)
      if(v) T.fromArray(v.t);
      const rr=v?v.r:r; C.near=Math.min(r,rr)*0.01; C.far=Math.max(r,rr)*200; C.updateProjectionMatrix();
      if(v&&v.yaw){ const q=new THREE.Quaternion().setFromAxisAngle(up0,v.yaw*Math.PI/180); C.position.sub(T).applyQuaternion(q).add(T); C.quaternion.premultiply(q); }
      if(v&&v.el){ const ax=new V3(1,0,0).applyQuaternion(C.quaternion), q2=new THREE.Quaternion().setFromAxisAngle(ax,-v.el*Math.PI/180); C.position.sub(T).applyQuaternion(q2).add(T); C.quaternion.premultiply(q2); }
      if(v&&v.fit){ const d=rr*v.fit/Math.sin(Math.min(c.fov,c.fov*C.aspect)*Math.PI/360); C.position.sub(T).setLength(d).add(T); }
      if(v){ C.up.copy(UP); C.lookAt(T); }
      groups.forEach(function(g){ g.position.set(-meta.focus[0],meta.focus[1],meta.focus[2]); });
      home={P:C.position.clone(),q:C.quaternion.clone(),T:T.clone(),d:C.position.distanceTo(T)}; dirty=true;
    };
    view.reset=function(){ if(!home) return; C.position.copy(home.P); C.quaternion.copy(home.q); T.copy(home.T); dirty=true; };

    // draw scene i into a part of the canvas (css px, origin top-left) with its own background
    view.region=function(i,x,y,w,h,bg){ if(w<=0||h<=0) return; R.setScissor(x,H-y-h,w,h); R.setClearColor(bg,1); R.clear(); R.render(scenes[i],C); };

    const dist=function(){ return C.position.distanceTo(T); };
    function rot(dx,dy){   // turntable about T: left-right turns about the scene's vertical, up-down tilts about the camera's right axis (clamped, never flips over)
      const k=0.006, qy=new THREE.Quaternion().setFromAxisAngle(UP,-dx*k);
      C.position.sub(T).applyQuaternion(qy).add(T); C.quaternion.premultiply(qy);
      const off=C.position.clone().sub(T), el=Math.asin(Math.max(-1,Math.min(1,off.dot(UP)/(off.length()||1)))), d=Math.max(-1.45,Math.min(1.45,el+dy*k))-el;
      if(d){ const qp=new THREE.Quaternion().setFromAxisAngle(new V3(1,0,0).applyQuaternion(C.quaternion),-d);
        C.position.sub(T).applyQuaternion(qp).add(T); C.quaternion.premultiply(qp).normalize(); }
      dirty=true; }
    function pan(dx,dy){ const h=2*dist()*Math.tan(C.fov*Math.PI/360)/cv.clientHeight,
        s=new V3(1,0,0).applyQuaternion(C.quaternion).multiplyScalar(-dx*h).addScaledVector(new V3(0,1,0).applyQuaternion(C.quaternion),dy*h);
      C.position.add(s); T.add(s); dirty=true; }
    function rayAt(cx,cy){ const rc=cv.getBoundingClientRect(), nx=((cx-rc.left)/rc.width)*2-1, ny=-(((cy-rc.top)/rc.height)*2-1); return new V3(nx,ny,0.5).unproject(C).sub(C.position).normalize(); }
    function zoomAt(f,cx,cy){ const step=dist()*(1-f), P=C.position.clone().addScaledVector(rayAt(cx,cy),step);
      if(home&&step>0&&P.distanceTo(T)<home.d*0.05) return; if(home&&P.distanceTo(T)>home.d*6) return; C.position.copy(P); dirty=true; }
    const ptr=new Map(); let lastPinch=0, lastMid=null;
    cv.style.touchAction='none'; cv.tabIndex=0;
    cv.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    cv.addEventListener('pointerdown',function(e){ cv.focus({preventScroll:true}); if(opts.grab&&opts.grab(e)) return;   // the host may claim the press (e.g. a divider handle)
      cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId,{x:e.clientX,y:e.clientY,b:e.button,shift:e.shiftKey||e.ctrlKey||e.metaKey}); lastPinch=0; cv.classList.add('orbiting'); });
    function up(e){ ptr.delete(e.pointerId); lastPinch=0; if(!ptr.size) cv.classList.remove('orbiting'); }
    cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
    cv.addEventListener('pointermove',function(e){ const p=ptr.get(e.pointerId); if(!p) return;
      const dx=e.clientX-p.x, dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY;
      if(ptr.size===2){ const a=Array.from(ptr.values()), d2=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y), mx=(a[0].x+a[1].x)/2, my=(a[0].y+a[1].y)/2;
        if(lastPinch){ zoomAt(lastPinch/d2,mx,my); pan(mx-lastMid[0],my-lastMid[1]); } lastPinch=d2; lastMid=[mx,my]; return; }
      if(p.b===2||p.b===1||p.shift) pan(dx,dy); else rot(dx,dy); });
    cv.addEventListener('wheel',function(e){ const pinch=e.ctrlKey; if(!pinch&&document.activeElement!==cv) return; e.preventDefault();   // trackpad pinch (ctrlKey) always zooms; the plain wheel only once the canvas has focus
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1); zoomAt(Math.exp(Math.max(-60,Math.min(60,dy))*(pinch?0.012:0.004)),e.clientX,e.clientY); },{passive:false});   // page scrolling is untouched until the canvas is clicked
    cv.addEventListener('dblclick',view.reset);

    (function loop(){ if(dirty&&visible&&W){ dirty=false; R.setViewport(0,0,W,H); R.setScissorTest(true); if(view.draw) view.draw(); }
      requestAnimationFrame(loop); })();
    return view;
  }
  window.V3D={create:create,get:get,COL:{tran:0xe8782a,mirr:0x3f87b3,refl:0x9aa81f}};
})();
