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
  const schematic=connections.layer(r).purpose==='Schematic corridor'
  ctx.setLineDash(gas?[6/scale,4/scale]:schematic?[10/scale,5/scale]:[])
  const weight=gas?2:r[11]==='kV'&&r[10]>=345?2.6:mapped?1.55:2.2
  ctx.lineWidth=(weight+(selected===r?4:1.6))/scale
  ctx.globalAlpha=selected===r?1:mapped?.8:.95
  ctx.strokeStyle=selected===r?'white':ink.case
  ctx.stroke(lines.get(r))
  ctx.lineWidth=weight/scale
  ctx.strokeStyle=gas?colors[r[2]]:ink.power
  ctx.stroke(lines.get(r))
 }
 ctx.restore()
 scaleBar(scale/111200)
}
function scaleBar(pixels){
 const el=$('scale')
 el.hidden=!(pixels>0)
 if(el.hidden)return
 const km=.095/pixels
 const magnitude=10**Math.floor(Math.log10(km))
 const value=[5,2,1].find(v=>v*magnitude<=km)*magnitude
 const width=value*1000*pixels+'px'
 const caption=(viewer?'≈ ':'')+(value>=1?value+' km':Math.round(value*1000)+' m')
 if(el.style.width!==width)el.style.width=width
 if(el.textContent!==caption)el.textContent=caption
}
// Symbol size is independent of geographic extent. Show stage cues even
// when stage colors are indistinguishable.
function campusMark(c,r,x,y,count){
 c.save()
 c.translate(x,y-9)
 c.fillStyle=ink.case
 c.lineWidth=r===selected?3:1.8
 c.strokeStyle=r===selected?'white':ink.digital
 c.beginPath();c.roundRect(-13,-8,26,16,3);c.fill();c.stroke()
 c.fillStyle=ink.digital
 c.font='bold 11px "Segoe UI",sans-serif';c.textAlign='center'
 if(count>1)c.fillText(count,0,4)
 else{
  c.strokeStyle=ink.digital;c.lineWidth=1.6;c.lineJoin='round'
  c.beginPath()
  switch(r[2]){
   case 'Operating':c.arc(1,0,3,0,2*Math.PI);c.fill();break
   case 'Construction':for(const dx of [-2,1,4])c.fillRect(dx,-4,1.5,8);break
   case 'Approved':c.moveTo(-3,0);c.lineTo(0,3);c.lineTo(5,-3);c.stroke();break
   case 'Proposed':c.moveTo(1,-4);c.lineTo(5,0);c.lineTo(1,4);c.lineTo(-3,0);c.closePath();c.stroke();break
   case 'Mapped':c.strokeRect(-2,-3,6,6);break
   default:c.fillText('?',1,4)
  }
 }
 if(count===1){
  c.fillStyle=colors[r[2]];c.fillRect(-10,-5,3,10)
 }
 c.restore()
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
 c.fillStyle=kind==='Substation'?ink.power:kind==='Phase'?ink.digital:colors[r[2]];c.fill()
 c.strokeStyle=selected===r?'white':'#0a1b26';c.lineWidth=selected===r?2:1.15;c.stroke()
}
// Municipal paths are already generalized at source. Use the same projected
// strokes for the flat map and globe, with a fresh hit path on every render.
const fiberPaths=new Map()
const municipalBounds=boundsOf(rows.filter(isMunicipal).flatMap(r=>parts(r).flat()))
function drawFiber(c,xy,inRange){
 fiberPaths.clear()
 if(viewer?viewer.camera.positionCartographic.height>135000:scale<600)return
 c.save()
 const segments=visible.filter(isMunicipal).sort((a,b)=>Number(a===selected)-Number(b===selected))
 for(const r of segments){
  const path=new Path2D()
  for(const line of parts(r)){
   let previousPixel=null
   for(const p of line){
    if(!inRange(p)){previousPixel=null;continue}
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
  c.strokeStyle=ink.digital
  c.lineWidth=3
  c.stroke(path)
 }
 c.restore()
}
// USPVDB footprints describe the plant's arrays, never individual units or
// surrounding land. Only substitute a point with the same EIA plant ID.
const solarSites=new Map()
for(const r of rows)if(r[17]==='Solar Photovoltaic'&&r[16]){
 const shapes=land.filter(a=>a.kind==='Solar'&&a.eia===r[16])
 if(shapes.length)solarSites.set(r,shapes)
}
const expandedSolar=new Map()
function drawArrays(c,xy,inRange){
 expandedSolar.clear()
 if(!enabled('Solar')||Number($('opacity').value)===0)return
 for(const [r,shapes] of solarSites){
  if(!inRange(r[3])||!visible.includes(r))continue
  const shown=shapes.filter(a=>{
   const [l,b,u,t]=a.bounds,[x,y]=xy([l,b]),[i,j]=xy([u,t])
   return Math.hypot(x-i,y-j)>=28&&Math.min(x,i)<W&&Math.min(y,j)<H&&Math.max(x,i)>0&&Math.max(y,j)>0
  })
  if(!shown.length)continue
  expandedSolar.set(r,shown)
  if(selected!==r)continue
  const path=new Path2D()
  for(const a of shown)for(const ring of a.polys.flat()){
   const pts=ring.map(xy)
   if(!pts.every(([x,y])=>Number.isFinite(x+y)))continue
   path.moveTo(...pts[0])
   for(const p of pts)path.lineTo(...p)
   path.closePath()
  }
  c.save()
  c.lineWidth=4;c.strokeStyle=ink.case;c.stroke(path)
  c.lineWidth=2;c.strokeStyle='white';c.stroke(path)
  c.restore()
 }
}
function drawMarks(){
 const c=marks
 c.setTransform(dpi,0,0,dpi,0,0);c.clearRect(0,0,W,H)
 hits=[]
 const cities=[]
 const xy=viewer?projectGlobe:project
 // Reject distant overlay marks projected onto the skyline. For the few
 // remaining oblique candidates compare the first terrain intersection.
 const tilted=viewer&&viewer.camera.pitch> -1.2
 const eye=viewer?.camera.positionCartographic
 // The same loose radius also rejects distant candidates before height
 // lookup in plan view. Keep a generous margin for relief and wide windows.
 const limit=viewer?Math.max(7000,eye.height*9):Infinity
 const lon=viewer&&Cesium.Math.toDegrees(eye.longitude),lat=viewer&&Cesium.Math.toDegrees(eye.latitude)
 function inRange([x,y]){
  return !viewer||Math.hypot((x-lon)*75720,(y-lat)*111180)<limit
 }
 function obscured(p,x,y){
  if(!tilted)return false
  const q=pickGlobe(x,y)
  return !q||Math.hypot((p[0]-q[0])*75720,(p[1]-q[1])*111180)>Math.max(30,eye.height*.006)
 }
 window.places?.draw(c,xy)
 window.ground?.draw(c,xy,[])
 const view=quincy.viewBounds()
 inspection.draw(c,xy,view)
 const fiberKey=$('fiber-key')
 const outside=!view||!intersects(view,municipalBounds)
 if(outside)fiberPaths.clear()
 else drawFiber(c,xy,inRange)
 if(fiberKey.hidden!==outside)fiberKey.hidden=outside
 drawArrays(c,xy,inRange)
 for(const r of visible.slice().reverse()){
  if(geometryType(r)!=='point'||expandedSolar.has(r))continue
  const anchor=window.quincy?.anchor(r)
  if(!inRange(anchor||r[3]))continue
  const [x,y]=xy(anchor||r[3])
  if(!(x>=-20&&x<W+20&&y>=-15&&y<H+45))continue
  if(obscured(anchor||r[3],x,y))continue
  if(r[1]==='Campus'){
   const group=cities.find(g=>!!g.anchor===!!anchor&&Math.abs(g.x-x)<31&&Math.abs(g.y-y)<22)
   if(group)group.records.unshift(r)
   else cities.push({x,y,records:[r],anchor})
  }else{
   point(c,r,x,y)
   hits.push({x,y,records:[r],radius:7})
  }
 }
 const boxes=cities.map(g=>[g.x-15,g.y-19,g.x+15,g.y+2])
 if(!$('card').hidden){
  const b=$('map').getBoundingClientRect(),r=$('card').getBoundingClientRect()
  boxes.push([r.left-b.left,r.top-b.top,r.right-b.left,r.bottom-b.top])
 }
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
  campusMark(c,r,x,y,records.length)
  const towns=[...new Set(records.map(item=>item[0].split(' · ')[0]))]
  if(towns.length<=2)label(towns.join(' / '),x,y,12)
  hits.push({x,y:y-9,records,radius:16})
 }
 if(enabled('Tribal'))for(const a of areas){
  if(a.kind!=='Tribal'||!a.geoid.endsWith('R'))continue
  const [l,b,r,t]=a.bounds
  if(!inRange(a.anchor))continue
  const [x,y]=xy(a.anchor)
  if(obscured(a.anchor,x,y))continue
  if(Math.abs(xy([r,t])[0]-xy([l,b])[0])>56&&isFinite(x+y))label(a.name.replace(/ Indian Reservation$| Reservation$/,''),x,y,12,true)
 }
 window.quincy?.marks(xy,label,boxes,(p,x,y)=>inRange(p)&&!obscured(p,x,y))
 if($('county').checked&&(viewer?viewer.camera.positionCartographic.height<420000:scale>base*1.8)){
  for(const [name,p] of countyLabels){
   if(!inRange(p))continue
   const [x,y]=xy(p)
   if(isFinite(x+y)&&!obscured(p,x,y))label(name+' Co.',x,y,11,true)
  }
 }
}
// A lot hover changes only the overlay. If the camera, data or filters
// change before the callback the normal redraw takes precedence.
let hoverFrame=0
function requestHover(){
 if(frame||hoverFrame)return
 hoverFrame=requestAnimationFrame(()=>{
  hoverFrame=0
  if(!frame)drawMarks()
 })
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
 connections.clear()
 if($('placeStatus'))window.places?.clear()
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
function zoomBy(k,x,y){
 if(viewer){zoomTerrain(k);return}
 const p=window.activePoint?.()
 if(x===undefined&&p){
  const [u,v]=project(p)
  if(u>=0&&u<W&&v>=0&&v<H){x=u;y=v}
 }
 x??=W/2;y??=H/2
 const before=unproject(x,y)
 const close=quincy.boundsFor(before)||quincy.towns.some(t=>intersects(t.bounds,[...before,...before]))
 // Keep sub-metre zoom for the air photo. Outside it allow lot and grid inspection.
 const lots=samples.some(a=>a.state==='or'&&intersects(a.bounds,[...before,...before]))
 const cap=close?285000:lots||ground.active||$('grid').checked?90000:12000
 scale=Math.max(base*.75,Math.min(cap,scale*k))
 const after=unproject(x,y)
 cx+=before[0]-after[0];cy+=before[1]-after[1]
 requestMap()
}
function findAt(x,y,tolerance=0){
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
 for(const [r,shapes] of expandedSolar)if(shapes.some(a=>areasHere.includes(a)))records.push(r)
 const features=inspection.at(pt,x,y,tolerance)
 return {records:[...records,...picked],area:areasHere[0],areasHere,features}
}
function pick(x,y,tolerance=2){
 const {records,areasHere=[],features=[]}=findAt(x,y,tolerance)
 if(records.length)show(records[0],records)
 else if(features.length)openFeature(features[0])
 else if(areasHere.length)showArea(areasHere[0])
 else return closeCard()
 inspection.overlap(areasHere,features)
}
function hover(x,y){
 const {records,area:a,features}=findAt(x,y),r=records?.[0],tip=$('tip'),area=features?.[0]||a
 inspection.hoverLot(area)
 tip.hidden=!r&&!area
 ;(viewer?viewer.canvas:canvas).style.cursor=tip.hidden?'grab':'pointer'
 if(tip.hidden)return
 tip.textContent=r?r[0]+' · '+nameOf(r)+(records.length>1?' · +'+(records.length-1)+' nearby':''):area.name+(area.geoid?' · '+area.geoid:'')
 const room=$('card').hidden||W<=700?W:W-$('card').offsetWidth-20
 tip.style.left=Math.max(3,Math.min(room-tip.offsetWidth-4,x+15))+'px'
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
 if(!dragging&&ev.type==='pointerup')pick(ev.offsetX,ev.offsetY,ev.pointerType==='touch'?5:2)
 dragging=false
}
canvas.onpointerleave=()=>{$('tip').hidden=true;inspection.hoverLot(null)}
canvas.onwheel=ev=>{
 ev.preventDefault()
 $('tip').hidden=true
 const dy=ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?H:1)
 // Wheel offsets round a fractional sidebar width to whole pixels.
 const box=canvas.getBoundingClientRect()
 zoomBy(Math.exp(-Math.min(300,Math.max(-300,dy))*.0025),ev.clientX-box.left,ev.clientY-box.top)
}
canvas.ondblclick=ev=>zoomBy(2,ev.offsetX,ev.offsetY)
$('home').onclick=home
$('plus').onclick=()=>zoomBy(1.55)
$('minus').onclick=()=>zoomBy(1/1.55)
root.addEventListener('keydown',ev=>{
 if(ev.target.closest('dialog')||ev.ctrlKey||ev.metaKey||ev.altKey)return
 if(ev.key==='Escape'){if(!$('returnTrip').hidden)connections.back();else closeCard()}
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
 if(viewer&&!viewer.isDestroyed()){
  viewer.scene.destroyForAtlas?.()
  viewer.destroy()
 }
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
