'use strict'
// Model space is east, north, metres NAVD88. No link to a campus or a lot.
window.look=(()=>{
 const radians=Math.PI/180
 const colors={ground:'#a1e1bf',other:'#ffc876',model:'#a5cdff',axis:'#f4fbff'}
 const tangent=([x,y],[u,v])=>[(x-u)*75720,(y-v)*111180]
 const label=(c,text,x,y,align='left')=>{
  c.save()
  c.font='600 12px "Segoe UI",sans-serif'
  c.textAlign=align;c.lineWidth=4;c.lineJoin='round';c.strokeStyle='#06121eef'
  c.strokeText(text,x,y);c.fillStyle=colors.axis;c.fillText(text,x,y)
  c.restore()
 }
 function plot(c,points,stroke,fill){
  c.beginPath()
  for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p)
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  c.strokeStyle=stroke;c.stroke()
 }
 function surface(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,k=Math.min(2,devicePixelRatio)
  canvas.width=Math.round(w*k);canvas.height=Math.round(h*k)
  const c=canvas.getContext('2d')
  c.scale(k,k)
  return {c,w,h}
 }
 function decode(v){
  const bytes=Uint8Array.from(atob(v.cloud.replace(/-/g,'+').replace(/_/g,'/')),s=>s.charCodeAt(0))
  const values=new DataView(bytes.buffer)
  const samples=[]
  for(let i=0;i<bytes.length;i+=6){
   const z=values.getInt16(i+4,true)
   samples.push([values.getInt16(i,true)/100,values.getInt16(i+2,true)/100,
    v.ground+(z>10000?z-20000:z)/100,z>10000?1:2])
  }
  return samples
 }
 // Return the interval in which a ray crosses the convex model on plan.
 function clip(ring,[ox,oy],dx,dy){
  let near=0,far=Infinity
  for(let i=1;i<ring.length;i++){
   const [x,y]=ring[i-1],[a,b]=ring[i]
   const u=a-x,v=b-y,d=u*dy-v*dx,t=v*(ox-x)-u*(oy-y)
   if(Math.abs(d)<1e-10){if(t>0)return null}
   else if(d>0)near=Math.max(near,t/d)
   else far=Math.min(far,t/d)
   if(far<near)return null
  }
  return [near,far]
 }
 function model(f,view){
  const ring=f.polys[0][0].map(p=>tangent(p,f.point))
  const area=ring.slice(1).reduce((s,[x,y],i)=>s+ring[i][0]*y-x*ring[i][1],0)
  if(area<0)ring.reverse()
  const [x,y]=view.offset,d=Math.hypot(x,y)
  const span=clip(ring,view.offset,-x/d,-y/d)
  if(!span||span[0]<2||span[1]>view.length||view.base>=view.top)throw Error('Invalid section')
  return {...view,span,ring,axis:Math.atan2(-x,-y),distance:d}
 }
 function hatch(c){
  c.save();c.clip()
  c.strokeStyle='#d9eaff44';c.lineWidth=1
  const {clientWidth:w,clientHeight:h}=c.canvas
  c.beginPath()
  for(let a=-h;a<w;a+=10){c.moveTo(a,0);c.lineTo(a+h,h)}
  c.stroke();c.restore()
 }
 function eye(canvas,v,cloud,{height,yaw,fov,mesh,dots}){
  const {c,w,h}=surface(canvas)
  const [ox,oy]=v.offset
  const a=Math.sin(yaw),b=Math.cos(yaw),z=v.ground+height
  const scale=w/2/Math.tan(fov/2)
  // Shift the lens vertically to frame the top and base without changing scale.
  const horizon=h/2+scale*((v.top+v.base)/2-z)/v.span[0]
  const xy=([x,y,u])=>{
   const depth=(x-ox)*a+(y-oy)*b
   if(depth<.5)return null
   return [w/2+((x-ox)*b-(y-oy)*a)*scale/depth,horizon-(u-z)*scale/depth,depth]
  }
  const sky=c.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,'#12293c');sky.addColorStop(.55,'#324f60');sky.addColorStop(1,'#18333c')
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  c.fillStyle='#0a1a2377';c.fillRect(0,horizon,w,Math.max(0,h-horizon))
  c.setLineDash([5,5]);plot(c,[[0,horizon],[w,horizon]],'#c8e7ff88');c.setLineDash([])
  if(mesh){
   for(let i=1;i<v.ring.length;i++){
    const [x,y]=v.ring[i-1],[u,t]=v.ring[i]
    const facing=((u-x)*(oy-y)-(t-y)*(ox-x))/Math.hypot(u-x,t-y)
    if(facing>=0)continue
    const points=[[x,y,v.base],[u,t,v.base],[u,t,v.top],[x,y,v.top]].map(xy)
    if(!points.every(Boolean))continue
    const shade=31+14*Math.abs(t-y)/Math.hypot(u-x,t-y)
    plot(c,points,'#93b4cd','hsl(207 28% '+shade+'%)')
    hatch(c)
    c.lineWidth=2;plot(c,points.slice(2),colors.model);c.lineWidth=1
   }
   if(z>v.top){
    const top=v.ring.map(([x,y])=>xy([x,y,v.top]))
    if(top.every(Boolean))plot(c,top,colors.model,'#7199af')
   }
  }
  // Occlude samples only with the assumed solid. Its front and rear
  // intersections bracket every possible ray height inside the model.
  if(dots){
   const visible=[]
   for(const p of cloud){
    const screen=xy(p)
    if(!screen||screen[0]<0||screen[0]>w||screen[1]<0||screen[1]>h)continue
    if(mesh){
     const hit=clip(v.ring,v.offset,p[0]-ox,p[1]-oy)
     if(hit&&hit[0]<1){
      const start=z+(p[2]-z)*hit[0],end=z+(p[2]-z)*Math.min(1,hit[1])
      if(Math.min(start,end)<v.top&&Math.max(start,end)>v.base)continue
     }
    }
    visible.push([...screen,p[3]])
   }
   visible.sort((a,b)=>b[2]-a[2])
   for(const [x,y,d,cls] of visible){
    c.fillStyle=cls===1?colors.other:colors.ground
    const size=Math.min(4,Math.max(1,scale*.13/d))
    c.fillRect(x-size/2,y-size/2,size,size)
   }
  }
  label(c,'VIRTUAL VIEW',12,20)
  label(c,'Level eye',12,Math.min(h-8,Math.max(39,horizon-6)))
 }
 function plan(canvas,v,cloud,{yaw,fov,pos}){
  const {c,w,h}=surface(canvas)
  const [x,y]=v.offset
  const path=d=>[x*(1-d/v.distance),y*(1-d/v.distance)]
  const points=[v.offset,path(v.length),...v.ring]
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
  const k=Math.min((w-48)/(Math.max(...xs)-Math.min(...xs)),(h-55)/(Math.max(...ys)-Math.min(...ys)))
  const xy=([u,t])=>[w/2+(u-cx)*k,h/2-(t-cy)*k]
  const tile=$('image').checked&&quincy.photoAt?.(v.origin)
  const photo=tile?.image instanceof HTMLImageElement&&tile.image.naturalWidth>0
  if(photo){
   const [l,b,r,t]=tile.bounds,[u,a]=xy(tangent([l,t],v.origin)),[j,g]=xy(tangent([r,b],v.origin))
   c.globalAlpha=.73;c.drawImage(tile.image,u,a,j-u,g-a);c.globalAlpha=1
  }else{
   c.globalAlpha=.6
   for(const p of cloud){
    c.fillStyle=p[3]===1?colors.other:colors.ground
    c.fillRect(...xy(p),.9,.9)
   }
   c.globalAlpha=1
  }
  const ray=a=>xy([x+v.length*Math.sin(a),y+v.length*Math.cos(a)])
  plot(c,[ray(yaw-fov/2),xy(v.offset),ray(yaw+fov/2)],'#ffe3ad','#f7cc7240')
  c.lineWidth=2
  plot(c,v.ring.map(xy),colors.model,'#6badff60')
  plot(c,[xy(v.offset),xy(path(v.length))],'#102e3e')
  c.setLineDash([6,4]);plot(c,[xy(v.offset),xy(path(v.length))],colors.axis);c.setLineDash([])
  for(const [d,fill] of [[0,colors.axis],[pos,colors.other]]){
   c.beginPath();c.arc(...xy(path(d)),5,0,Math.PI*2)
   c.fillStyle=fill;c.fill();c.strokeStyle='#081722';c.stroke()
  }
  label(c,'N ↑',12,20);label(c,'Eye',...xy(path(0)).map((u,i)=>i?u-10:u),'center')
  label(c,photo?'NAIP · 25 Jun 2023':'Lidar · 2021–22',10,h-10)
  const metre=k>4?5:10
  plot(c,[[w-14-k*metre,h-12],[w-14,h-12]],colors.axis)
  label(c,metre+' m',w-14,h-19,'right')
 }
 function section(canvas,v,{height,pos}){
  const low=Math.floor(Math.min(v.ground,v.base,...v.profile.map(p=>p[1])))-1
  const high=Math.ceil(Math.max(v.ground+height,v.top,...v.profile.map(p=>p[1])))+1
  const maxH=Math.max(150,Math.min(255,innerHeight*.27))
  canvas.style.height=Math.min(maxH,Math.max(126,52+(canvas.clientWidth-68)*(high-low)/v.length))+'px'
  const {c,w,h}=surface(canvas)
  // A single factor for both axes, including at narrow viewport widths.
  const k=Math.min((w-62)/v.length,(h-48)/(high-low))
  const x=d=>(w-k*v.length)/2+12+k*d
  const y=z=>(h-k*(high-low))/2+k*(high-z)
  const interval=[1,2,5,10,20,25,50].find(d=>k*d>37)||50
  const tick=[1,2,5,10].find(d=>k*d>16)||10
  for(let t=0;t<=v.length;t+=interval){
   plot(c,[[x(t),y(high)],[x(t),y(low)]],'#294453')
   label(c,t+' m',x(t),y(low)+18,'center')
  }
  for(let z=Math.ceil(low/tick)*tick;z<=high;z+=tick){
   plot(c,[[x(0),y(z)],[x(v.length),y(z)]],'#294453')
   label(c,z,x(0)-8,y(z)+4,'right')
  }
  const [near,far]=v.span
  c.lineWidth=1.5
  plot(c,[[x(near),y(v.base)],[x(near),y(v.top)],[x(far),y(v.top)],[x(far),y(v.base)]],
   colors.model,'#6da3da32')
  hatch(c)
  for(const [d,z,cls] of v.profile){
   c.fillStyle=cls===1?colors.other:colors.ground
   c.fillRect(x(d)-1.5,y(z)-1.5,3,3)
  }
  const eyeY=y(v.ground+height)
  c.setLineDash([4,4]);plot(c,[[x(0),eyeY],[x(v.length),eyeY]],'#d9f4ffaf');c.setLineDash([])
  c.lineWidth=2
  plot(c,[[x(0),y(v.ground)],[x(0),eyeY]],colors.axis)
  c.beginPath();c.arc(x(0),eyeY,3,0,2*Math.PI);c.fillStyle=colors.axis;c.fill()
  plot(c,[[x(pos),y(high)],[x(pos),y(low)]],colors.other)
  label(c,'Eye',x(0),y(high)-7,'center')
  return pointerX=>Math.max(0,Math.min(v.length,(pointerX-x(0))/k))
 }
 function controls(v){
  return '<div class="lookViews"><figure><canvas id="lookEye" role="img" aria-label="Perspective of simplified form and selected lidar samples"></canvas>'+
   '<figcaption id="lookPose"></figcaption></figure>'+
   '<figure><canvas id="lookPlan" role="img" aria-label="North-up plan, field of view and section line"></canvas>'+
   '<figcaption>Plan · gold field of view, dashed section</figcaption></figure></div>'+
   '<div class="lookControls"><label>Eye height <output id="lookHeightText"></output><input type="range" id="lookHeight" min="1" max="4" value="1.6" step=".1"></label>'+
   '<label>Turn <input type="range" id="lookYaw" min="-24" max="24" value="0" step="1"></label>'+
   '<label>Field of view <select id="lookFov"><option>60°</option><option selected>88°</option><option>105°</option></select></label>'+
   '<label><input type="checkbox" id="lookMesh" checked>Form</label>'+
   '<label><input type="checkbox" id="lookDots" checked>Returns</label></div>'+
   '<figure><figcaption>Section · equal scales · metres NAVD88 · 1.5 m band through center</figcaption>'+
   '<canvas id="lookSection" role="img" aria-label="Ground and upper returns compared with the simplified profile"></canvas></figure>'+
   '<div class="lookControls"><label>Inspect section <input id="lookProbe" type="range" min="0" max="'+v.length+'" step=".5" value="'+Math.round(v.span[0]*2)/2+'"></label>'+
   '<output id="lookRange" class="lookReadout"></output></div>'+
   '<p>Mint points show ground. Amber points are unclassified. Hatching marks assumed sides. Gaps have no displayed samples.</p>'
 }
 function describe(v){
  const height=(v.top-v.base).toFixed(2)
  return '<p>From the virtual eye to the near edge, '+v.span[0].toFixed(1)+' m. The fitted top is '+v.top+
   ' m above NAVD88, about '+height+' m above nearby ground ('+v.base+' m).'+
   (v.key.endsWith('02')?' A higher central cluster rises above this flat top. Its shape is unresolved. The difference reaches 3.59 m at the 95th percentile of absolute errors in the test strip.':'')+'</p>'+
   '<details><summary>Measurements, gaps and sources</summary><p>Eye ground is '+v.ground+' m NAVD88 using class 2 points within 1 m. '+
   'GEOID18 offset '+v.geoid+' m puts that ground near '+(v.ground+v.geoid).toFixed(2)+' m on the globe’s ellipsoid. The section stays in NAVD88.</p>'+
   '<p>USGS 3DEP North Central 1, fall 2021 and spring 2022. Median samples in 1 m cubes, half-metre intervals in section. '+
   'Class 1 does not identify objects. The top and base each use a median outside a reserved test strip. The main map uses a different sample and its local terrain mesh.</p>'+
   '<p>Only this form screens points in the eye view. Turn off Form to inspect the samples behind it. Sparse observations can miss obstructions. The section stays on the dashed centerline as you turn.</p>'+
   '<p>USDA NAIP, June 25, 2023, 60 cm. The inset uses the photo when loaded in 2D. Modified public data, no agency endorsement. '+
   link('credits.html#terrain-models','Sources and limits')+'</p></details>'
 }
 function render(panel,f,view){
  const v=model(f,view)
  const cloud=decode(v)
  $('lookContent').innerHTML=controls(v)+describe(v)
  if(v.key.endsWith('03'))$('lookFov').value='105°'
  let project
  function draw(){
   if(!panel.open)return
   const height=Number($('lookHeight').value),yaw=v.axis+radians*Number($('lookYaw').value)
   const fov=parseInt($('lookFov').value,10)*radians,pos=Number($('lookProbe').value)
   const settings={height,yaw,fov,pos,mesh:$('lookMesh').checked,dots:$('lookDots').checked}
   $('lookHeightText').textContent=height.toFixed(1)+' m'
   $('lookPose').textContent='Heading '+((yaw/radians+360)%360).toFixed(1)+'° · eye '+(v.ground+height).toFixed(2)+' m NAVD88'
   const here=v.profile.filter(([d])=>Math.abs(d-pos)<=.25)
   $('lookRange').textContent=pos.toFixed(1)+' m from eye · '+[2,1].map(cls=>{
    const levels=here.filter(p=>p[2]===cls).map(p=>p[1])
    return (cls===2?'ground ':'unclassified ')+(levels.length?Math.max(...levels).toFixed(2)+' m max':'gap')
   }).join(' · ')
   eye($('lookEye'),v,cloud,settings)
   plan($('lookPlan'),v,cloud,settings)
   project=section($('lookSection'),v,settings)
  }
  panel.oninput=ev=>{
   if(!$('lookMesh').checked&&!$('lookDots').checked){
    $(ev.target.id==='lookMesh'?'lookDots':'lookMesh').checked=true
   }
   draw()
  }
  $('lookSection').onclick=ev=>{$('lookProbe').value=project(ev.offsetX);draw()}
  draw()
  const observer=new ResizeObserver(draw)
  observer.observe($('lookPlan'));observer.observe($('lookEye'))
  panel.addEventListener('close',()=>observer.disconnect(),{once:true})
 }
 async function open(f,button){
  if($('lookPanel')||!window.structures.features.includes(f))return
  const panel=document.createElement('dialog')
  panel.id='lookPanel';panel.setAttribute('aria-labelledby','lookTitle')
  panel.innerHTML='<div class="lookBar"><h2 id="lookTitle">'+esc(f.name)+'</h2>'+
   '<button type="button" autofocus id="lookBack">Back to map</button></div>'+
   '<div class="lookBody"><p class="lookLimit">Virtual viewpoint · access and visibility unknown. Walls and obstructions are uncertain.</p>'+
   '<div id="lookContent" aria-live="polite">Loading local samples…</div>'+
   '<p class="lookKey">USGS 3DEP 2021–22 · '+esc(f.claim)+' · WA-Q-LOOK · Model only. Use and operator unknown.</p></div>'
  ;($('map').getRootNode()===document?document.body:$('map').getRootNode()).append(panel)
  panel.onkeydown=event=>event.stopPropagation()
  panel.onclose=()=>{panel.remove();if(button?.isConnected)button.focus({preventScroll:true})}
  $('lookBack').onclick=()=>panel.close()
  panel.showModal()
  try{
   await loadScript('look-data.js')
   if(!panel.open)return
   const v=window.lookData?.views.find(r=>r.key===f.key)
   if(!v||window.lookData.tier!=='T0'||Math.hypot(...tangent(f.point,v.origin))>.1)throw Error('Missing model')
   render(panel,f,v)
  }catch{
   if(!panel.open)return
   $('lookContent').innerHTML='<p>Section unavailable. No verified eye height here. '+esc(f.sample)+' Heights are in NAVD88. '+
    'The map form is about '+esc(f.height)+' m above nearby ground.</p>'+link('credits.html#terrain-models','Sources and limits')
  }
 }
 return {open}
})()
