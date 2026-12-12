'use strict'
// Use the same geographic paths for flat rendering, globe tiles and hit testing.
const boundsOf=points=>points.reduce(([l,b,r,t],[x,y])=>[Math.min(l,x),Math.min(b,y),Math.max(r,x),Math.max(t,y)],[180,90,-180,-90])
const [w,s,e,n]=boundsOf(rings.flat())
const [west,north,east,south]=[-125.15625,50,-109.6875,41]
const aspect=Math.cos((n+s)*Math.PI/360)
const canvas=$('flat'),ctx=canvas.getContext('2d'),marks=$('marks').getContext('2d')
const tester=document.createElement('canvas').getContext('2d')
const marble=new Image(),region=new Image()
const backdrop=[-140.625,34,-95.625,56]
let W=1,H=1,dpi=1,base=1,scale=1,cx=(w+e)/2,cy=(s+n)/2
let hits=[],frame=0
function route(lines,closed=false){
 const path=new Path2D()
 for(const l of lines){
  l.forEach(([x,y],i)=>i?path.lineTo(x,-y):path.moveTo(x,-y))
  if(closed)path.closePath()
 }
 return path
}
const outlines=route(rings,true)
const lines=new Map(rows.filter(isLine).map(r=>[r,route(parts(r))]))
const countyLabels=counties.map(([name,,start,end])=>{
 const [l,b,r,t]=boundsOf(rings.slice(start,end).flat())
 return [name,[(l+r)/2,(b+t)/2]]
})
for(const a of land){
 a.bounds=boundsOf(a.polys.flat(2))
 a.pieces=a.polys.map(p=>({path:route(p,true),bounds:boundsOf(p[0])}))
}
const intersects=([l,b,r,t],[x,y,z,v])=>l<=z&&r>=x&&b<=v&&t>=y
function drawLand(c,bounds,scaleY){
 window.quincy?.cover(c,bounds)
 if($('county').checked){
  c.strokeStyle='#bfd7e078';c.lineWidth=.72/scaleY;c.stroke(outlines)
 }
 const alpha=Number($('opacity').value)/100
 for(const a of land){
  if(!enabled(a.kind)||!intersects(a.bounds,bounds))continue
  c.fillStyle=landColors[a.kind];c.strokeStyle=a.kind==='Tribal'?'#ff80d1':c.fillStyle
  c.lineWidth=(a.kind==='Tribal'?1.2:.65)/scaleY
  for(const p of a.pieces){
   if(!intersects(p.bounds,bounds))continue
   c.globalAlpha=alpha;c.fill(p.path,'evenodd')
   c.globalAlpha=Math.min(.96,alpha*2.2);c.stroke(p.path)
  }
 }
 c.globalAlpha=1
}
function project([x,y]){return [W/2+(x-cx)*scale*aspect,H/2+(cy-y)*scale]}
function unproject(x,y){return [cx+(x-W/2)/(scale*aspect),cy-(y-H/2)/scale]}
function drawFlat(){
 ctx.setTransform(dpi,0,0,dpi,0,0)
 ctx.fillStyle='#102f40';ctx.fillRect(0,0,W,H)
 ctx.save()
 ctx.translate(W/2,H/2);ctx.scale(scale*aspect,scale);ctx.translate(-cx,cy)
 if($('image').checked&&marble.naturalWidth){
  if(region.naturalWidth)ctx.drawImage(region,backdrop[0],-backdrop[3],45,22)
  ctx.drawImage(marble,west,-north,east-west,north-south)
  ctx.fillStyle='#09223840';ctx.fillRect(backdrop[0],-backdrop[3],45,22)
 }
 ctx.fillStyle='#19374b42';ctx.fill(outlines)
 window.quincy?.draw(ctx)
 drawLand(ctx,[...unproject(0,H),...unproject(W,0)],scale)
 for(const r of visible.filter(r=>isLine(r)&&!isMunicipal(r)).sort((a,b)=>Number(b[2]==='Mapped')-Number(a[2]==='Mapped'))){
  const gas=r[1]==='Gas corridor',mapped=r[2]==='Mapped'
  ctx.setLineDash(gas?[6/scale,4/scale]:[])
  ctx.lineWidth=(selected===r?5:mapped?1.25:2.5)/scale
  ctx.globalAlpha=selected===r?1:mapped?.46:.88
  ctx.strokeStyle=selected===r?'#fff':colors[r[2]]
  ctx.stroke(lines.get(r))
 }
 ctx.restore()
 const km=111.2/scale*95
 const magnitude=10**Math.floor(Math.log10(km))
 const value=[5,2,1].find(v=>v*magnitude<=km)*magnitude
 $('scale').style.width=(value/111.2*scale)+'px'
 $('scale').textContent=value>=1?value+' km':Math.round(value*1000)+' m'
}
// Isometric server hall with a beveled roof, condenser fans, lit racks and a stage stripe.
const icons={}
function building(stage){
 if(icons[stage])return icons[stage]
 const tile=document.createElement('canvas')
 tile.width=144;tile.height=144
 const c=tile.getContext('2d')
 c.scale(3,3)
 const gradient=(a,b)=>{const g=c.createLinearGradient(0,8,0,37);g.addColorStop(0,a);g.addColorStop(1,b);return g}
 const poly=(d,fill,edge='#07131e')=>{
  const p=new Path2D(d);c.fillStyle=fill;c.fill(p);c.strokeStyle=edge;c.lineWidth=1;c.lineJoin='round';c.stroke(p)
 }
 c.shadowColor='#06131b';c.shadowBlur=9;c.shadowOffsetY=5
 poly('M3 28L23 19L45 28L23 43Z','#102738')
 c.shadowBlur=c.shadowOffsetY=0
 poly('M4 14L27 22V39L4 30Z',gradient('#a1c1ce','#335269'))
 poly('M27 22L44 13V29L27 39Z',gradient('#517793','#102536'))
 poly('M4 14L21 5L44 13L27 23Z',gradient('#f7fbff','#9aafc3'),'#edf9ff')
 poly('M7 14L21 7L40 13L27 20Z','#839eaf','#6b8798')
 for(const [x,y] of [[17,13],[24,10.5],[24,15.5],[31,13]]){
  c.fillStyle='#2c4556';c.beginPath();c.ellipse(x,y,3.1,1.65,0,0,Math.PI*2);c.fill()
  c.strokeStyle='#e6f0f5';c.stroke()
 }
 for(let i=0;i<5;i++){
  c.fillStyle='#122b40';c.fillRect(6+4*i,19+1.5*i,2.6,8)
  c.fillStyle='#a4edf5';c.fillRect(6+4*i,20+1.5*i,2,.9)
 }
 for(let i=0;i<3;i++){
  c.fillStyle='#90baca';c.fillRect(30+i*4,25-i*2,2,7)
 }
 poly('M4 15L27 23L44 14V18L27 27L4 19Z',colors[stage])
 poly('M17 37L24 46L31 37Z',colors[stage])
 return icons[stage]=tile
}
function point(c,r,x,y){
 const kind=r[1],size=r===selected?8:kind==='Substation'?3.2:kind==='Gas generation'?5:4
 c.beginPath()
 if(kind==='Substation')c.rect(x-size,y-size,size*2,size*2)
 else if(kind==='Gas generation')c.arc(x,y,size,0,Math.PI*2)
 else{
  const sides=kind==='Storage'?3:kind==='Phase'?4:5
  for(let j=0;j<sides;j++)c.lineTo(x+size*Math.sin(j*2*Math.PI/sides),y-size*Math.cos(j*2*Math.PI/sides))
  c.closePath()
 }
 c.fillStyle=colors[r[2]];c.fill()
 c.strokeStyle=selected===r?'white':'#0a1b26';c.lineWidth=selected===r?2:1.15;c.stroke()
}
// Municipal paths are already generalized at source. Use the same projected
// strokes for the flat map and globe, with a fresh hit path on every render.
const fiberPaths=new Map()
function drawFiber(c,xy){
 fiberPaths.clear()
 if(viewer?viewer.camera.positionCartographic.height>135000:scale<600)return
 c.save()
 const segments=visible.filter(isMunicipal).sort((a,b)=>Number(a===selected)-Number(b===selected))
 for(const r of segments){
  const path=new Path2D()
  for(const line of parts(r)){
   let previousPixel=null
   for(const p of line){
    const [x,y]=xy(p)
    if(!Number.isFinite(x+y)){previousPixel=null;continue}
    // Drop subpixel interior vertices only. Never join separate paths.
    if(previousPixel&&p!==line.at(-1)&&Math.hypot(x-previousPixel[0],y-previousPixel[1])<.75)continue
    if(previousPixel)path.lineTo(x,y)
    else path.moveTo(x,y)
    previousPixel=[x,y]
   }
  }
  fiberPaths.set(r,path)
  c.setLineDash([])
  c.strokeStyle=selected===r?'#fff':'#08202f'
  c.lineWidth=selected===r?7:5
  c.stroke(path)
  c.setLineDash(r[2]==='Planned'?[3,5]:[10,3,2,3])
  c.strokeStyle=colors[r[2]]
  c.lineWidth=3
  c.stroke(path)
 }
 c.restore()
}
function drawMarks(){
 const c=marks
 c.setTransform(dpi,0,0,dpi,0,0);c.clearRect(0,0,W,H)
 hits=[]
 const cities=[]
 const xy=viewer?projectGlobe:project
 window.ground?.draw(c,xy,[])
 inspection.draw(c,xy)
 drawFiber(c,xy)
 for(const r of visible.slice().reverse()){
  if(geometryType(r)!=='point')continue
  const anchor=window.quincy?.anchor(r)
  const [x,y]=xy(anchor||r[3])
  if(!(x>=-20&&x<W+20&&y>=-15&&y<H+45))continue
  if(r[1]==='Campus'){
   const group=cities.find(g=>g.anchor===anchor&&Math.abs(g.x-x)<36&&Math.abs(g.y-y)<36)
   if(group)group.records.unshift(r)
   else cities.push({x,y,records:[r],anchor})
  }else{
   point(c,r,x,y)
   hits.push({x,y,records:[r],radius:7})
  }
 }
 const boxes=cities.map(g=>[g.x-21,g.y-42,g.x+21,g.y+3])
 window.structures?.draw(c,xy,boxes)
 function label(text,x,y,size,area=false){
  c.font='600 '+size+'px "Segoe UI",sans-serif'
  c.textAlign='center'
  const half=c.measureText(text).width/2+4
  for(const [dx,dy] of (area?[[0,0],[0,19]]:[[0,14],[0,-47],[half+22,-13],[-half-22,-13]])){
   const px=x+dx,py=y+dy,rect=[px-half,py-size-2,px+half,py+4]
   if(rect[0]<4||rect[2]>W-4||rect[1]<7||rect[3]>H-10||boxes.some(b=>intersects(b,rect)))continue
   boxes.push(rect)
   c.lineJoin='round';c.strokeStyle='#091b29';c.lineWidth=3.5;c.strokeText(text,px,py)
   c.fillStyle=area?'#f5d8eb':'#fff';c.fillText(text,px,py)
   break
  }
 }
 for(const g of cities){
  const {x,y,records}=g
  const r=records.includes(selected)?selected:records[0]
  if(window.quincy?.approximate(c,r,x,y,records,boxes))continue
  if(r===selected){
   c.beginPath();c.arc(x,y-18,23,0,2*Math.PI);c.fillStyle='#63ebd452';c.fill()
   c.lineWidth=2;c.strokeStyle='#fff';c.stroke()
  }
  c.drawImage(building(r[2]),x-20,y-38,40,40)
  if(records.length>1){
   c.fillStyle='#edf9ff';c.beginPath();c.arc(x+14,y-30,9,0,Math.PI*2);c.fill()
   c.font='bold 12px "Segoe UI"';c.textAlign='center';c.fillStyle='#081d28';c.fillText(records.length,x+14,y-26)
  }
  const towns=[...new Set(records.map(item=>item[0].split(' · ')[0]))]
  label(towns.length>2?records.length+' sites':towns.join(' / '),x,y,12)
  hits.push({x,y:y-17,records,radius:22})
 }
 if(enabled('Tribal'))for(const a of areas){
  if(a.kind!=='Tribal'||!a.geoid.endsWith('R'))continue
  const [l,b,r,t]=a.bounds
  const [x,y]=xy(a.anchor)
  if(Math.abs(xy([r,t])[0]-xy([l,b])[0])>56&&isFinite(x+y))label(a.name.replace(/ Indian Reservation$| Reservation$/,''),x,y,12,true)
 }
 window.quincy?.marks(xy,label,boxes)
 if($('county').checked&&(viewer?viewer.camera.positionCartographic.height<420000:scale>base*1.8)){
  for(const [name,p] of countyLabels){
   const [x,y]=xy(p)
   if(isFinite(x+y))label(name+' Co.',x,y,11,true)
  }
 }
}
function requestMap(){
 if(frame)return
 frame=requestAnimationFrame(()=>{
  frame=0
  if(viewer)viewer.scene.requestRender()
  else {drawFlat();drawMarks()}
 })
}
function resize(){
 const box=$('map').getBoundingClientRect(),zoom=scale/base
 W=box.width;H=box.height;dpi=Math.min(devicePixelRatio,2)
 for(const el of [canvas,$('marks')]){
  el.width=Math.round(W*dpi);el.height=Math.round(H*dpi)
 }
 base=Math.max(1,Math.min((W-68)/((e-w)*aspect),(H-(H<490?145:193))/(n-s)))
 scale=base*zoom
 requestMap()
}
function home(){
 if(window.ground?.active)ground.exit()
 closeCard()
 if(viewer){globeHome();return}
 scale=base;cx=(w+e)/2;cy=(s+n)/2-(H>480?8:0)/scale
 requestMap()
}
function fit(points){
 const [l,b,r,t]=boundsOf(points)
 const z=Math.min((W*.7)/(aspect*Math.max(.05,r-l)),(H*.64)/Math.max(.05,t-b),base*48)
 if(viewer){globeFocus((l+r)/2,(b+t)/2,z);return}
 scale=Math.max(base,z)
 cx=(l+r)/2+(W>700?110:0)/(scale*aspect);cy=(b+t)/2
 requestMap()
}
function zoomArea(a){fit(a.polys.flat(2))}
function zoomRecord(r){
 if(marketLink(r))return
 if(isLine(r))return fit(parts(r).flat())
 if(r[1]==='Campus'&&r[4]==='City'&&quincy.townZoom(r[0].split(' · ')[0]))return
 if(r.state==='wa'&&r[1]==='Campus'&&r[0].startsWith('Quincy · ')){
  quincy.autoZoom(true)
  return
 }
 const [x,y]=r[3],radius=r[16]?.08:.2
 fit([[x-radius,y-radius],[x+radius,y+radius]])
}
function zoomBy(k,x=W/2,y=H/2){
 if(viewer){viewer.camera.zoomIn(viewer.camera.positionCartographic.height*(1-1/k));return}
 const before=unproject(x,y)
 const close=quincy.boundsFor(before)||quincy.towns.some(t=>intersects(t.bounds,[...before,...before]))
 // Keep sub-metre zoom for the air photo. Outside it allow lot and grid inspection.
 const lots=samples.some(a=>a.state==='or'&&intersects(a.bounds,[...before,...before]))
 const cap=close?185000:lots||ground.active||$('grid').checked?90000:12000
 scale=Math.max(base*.75,Math.min(cap,scale*k))
 const after=unproject(x,y)
 cx+=before[0]-after[0];cy+=before[1]-after[1]
 requestMap()
}
function findAt(x,y){
 const nearby=hits.filter(h=>h.half?Math.abs(h.x-x)<=h.half&&Math.abs(h.y-y)<=h.radius:Math.hypot(h.x-x,h.y-y)<=h.radius)
 nearby.sort((a,b)=>Number(b.radius>a.radius)-Number(b.radius<a.radius)||Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))
 const records=nearby.flatMap(h=>h.records)
 tester.lineWidth=10
 for(const [r,path] of fiberPaths)if(visible.includes(r)&&tester.isPointInStroke(path,x,y))records.push(r)
 const pt=viewer?pickGlobe(x,y):unproject(x,y)
 if(!pt)return {records}
 const [lon,lat]=pt
 tester.lineWidth=viewer?8*viewer.camera.positionCartographic.height/(H*111200):9/scale
 const picked=visible.filter(r=>isLine(r)&&!isMunicipal(r)&&tester.isPointInStroke(lines.get(r),lon,-lat))
 const areasHere=land.filter(a=>enabled(a.kind)&&intersects(a.bounds,[lon,lat,lon,lat])&&
  a.pieces.some(p=>intersects(p.bounds,[lon,lat,lon,lat])&&tester.isPointInPath(p.path,lon,-lat,'evenodd'))).reverse()
 const features=inspection.at(pt,x,y)
 return {records:[...records,...picked],area:areasHere[0],areasHere,features}
}
function pick(x,y){
 const {records,areasHere=[],features=[]}=findAt(x,y)
 if(records.length)show(records[0],records)
 else if(features.length)openFeature(features[0])
 else if(areasHere.length)showArea(areasHere[0])
 else return closeCard()
 inspection.overlap(areasHere,features)
}
function hover(x,y){
 const {records,area:a,features}=findAt(x,y),r=records?.[0],tip=$('tip'),area=features?.[0]||a
 tip.hidden=!r&&!area
 ;(viewer?viewer.canvas:canvas).style.cursor=tip.hidden?'grab':'pointer'
 if(tip.hidden)return
 tip.textContent=r?r[0]+' · '+nameOf(r)+(records.length>1?' · +'+(records.length-1)+' nearby':''):area.name+(area.geoid?' · '+area.geoid:'')
 tip.style.left=Math.max(3,Math.min(W-tip.offsetWidth-4,x+15))+'px'
 tip.style.top=(y>tip.offsetHeight+20?y-tip.offsetHeight-13:y+19)+'px'
}
const pointers=new Map()
let dragging=false,start,previous
function touchInfo(){
 const [[x,y],[x2,y2]=[x,y]]=[...pointers.values()]
 return [(x+x2)/2,(y+y2)/2,Math.hypot(x2-x,y2-y)]
}
canvas.onpointerdown=ev=>{
 if(ev.button!==0)return
 $('tip').hidden=true
 canvas.setPointerCapture(ev.pointerId)
 pointers.set(ev.pointerId,[ev.offsetX,ev.offsetY])
 start=previous=touchInfo();dragging=pointers.size>1
}
canvas.onpointermove=ev=>{
 const {offsetX:x,offsetY:y}=ev
 if(!pointers.has(ev.pointerId)){if(!pointers.size)hover(x,y);return}
 pointers.set(ev.pointerId,[x,y])
 const next=touchInfo()
 if(!dragging&&Math.hypot(start[0]-x,start[1]-y)<4)return
 dragging=true;canvas.style.cursor='grabbing'
 cx-=(next[0]-previous[0])/(scale*aspect);cy+=(next[1]-previous[1])/scale
 if(previous[2]&&next[2])zoomBy(next[2]/previous[2],next[0],next[1])
 previous=next;requestMap()
}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=ev=>{
 if(!pointers.delete(ev.pointerId))return
 if(pointers.size){previous=touchInfo();return}
 canvas.style.cursor='grab'
 if(!dragging&&ev.type==='pointerup')pick(ev.offsetX,ev.offsetY)
 dragging=false
}
canvas.onpointerleave=()=>$('tip').hidden=true
canvas.onwheel=ev=>{
 ev.preventDefault()
 $('tip').hidden=true
 const dy=ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?H:1)
 zoomBy(Math.exp(-Math.min(300,Math.max(-300,dy))*.0025),ev.offsetX,ev.offsetY)
}
canvas.ondblclick=ev=>{closeCard();zoomBy(2,ev.offsetX,ev.offsetY)}
$('home').onclick=home
$('plus').onclick=()=>zoomBy(1.55)
$('minus').onclick=()=>zoomBy(1/1.55)
root.addEventListener('keydown',ev=>{
 if(ev.key==='Escape')closeCard()
 if(ev.target.closest('input,select,button'))return
 if(ev.key==='Enter'&&ev.target===$('map'))pick(W/2,H/2)
 if(ev.key==='Home')home()
 if(ev.key==='+'||ev.key==='=')zoomBy(1.5)
 if(ev.key==='-')zoomBy(1/1.5)
 if(!viewer&&ev.key.startsWith('Arrow')){
  ev.preventDefault()
  cx+=((ev.key==='ArrowRight')-(ev.key==='ArrowLeft'))*65/(scale*aspect)
  cy+=((ev.key==='ArrowUp')-(ev.key==='ArrowDown'))*65/scale
  requestMap()
 }
})
const flatHelp=$('help').textContent
function fallback(reason){
 window.structures?.detach()
 if(viewer&&!viewer.isDestroyed())viewer.destroy()
 viewer=null;$('earth').hidden=true;canvas.hidden=false;$('scale').hidden=false
 window.quincy?.detach()
 $('msg').textContent='Flat terrain · '+reason
 $('mode').textContent='3D relief';$('help').textContent=flatHelp
 requestMap()
}
const scripts=new Map()
function loadScript(src){
 if(!scripts.has(src))scripts.set(src,new Promise((resolve,reject)=>{
  const node=document.createElement('script')
  node.onload=resolve
  node.onerror=()=>{scripts.delete(src);node.remove();reject(new Error(src))}
  node.src=src;document.head.append(node)
 }))
 return scripts.get(src)
}
$('msg').textContent=disk?'Flat terrain · 3D requires local HTTP':'Flat terrain · satellite composite'
$('mode').onclick=async()=>{
 if(disk){$('msg').textContent='Flat fallback · Open the hosted map for 3D';return}
 if(viewer)return fallback('2D selected')
 $('mode').disabled=true;$('msg').textContent='Loading local elevation…'
 try{
  window.CESIUM_BASE_URL=new URL('cesium/',document.baseURI).href
  for(const src of ['cesium/Cesium.js','globe.js'])await loadScript(src)
  await startGlobe()
 }catch(err){console.error(err);fallback('3D unavailable. Check WebGL and local assets.')}
 finally{$('mode').disabled=false}
}
marble.onload=region.onload=requestMap
marble.onerror=()=>{$('image').checked=false;$('msg').textContent='Flat terrain · satellite image unavailable'}
region.src='region.jpg';marble.src='marble.jpg'
resize();home();new ResizeObserver(resize).observe($('map'))
filter();updateLand()
inspection.start()
