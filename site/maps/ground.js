'use strict'
// Use the archive's WGS 84 Albers grid. Positive column and row run east and north.
// The same geographic vertices and analytic inverse serve both map projections.
window.groundYears=Object.create(null)
window.ground=(()=>{
 const size=200, step=5, a=6378137, f=1/298.257223563, ecc=Math.sqrt(f*(2-f))
 const rad=Math.PI/180
 function authalic(phi){
  const s=Math.sin(phi),v=ecc*s
  return (1-ecc**2)*(s/(1-v*v)-Math.log((1-v)/(1+v))/(2*ecc))
 }
 const m2=phi=>Math.cos(phi)**2/(1-(ecc*Math.sin(phi))**2)
 const lat1=29.5*rad,lat2=45.5*rad
 const n=(m2(lat1)-m2(lat2))/(authalic(lat2)-authalic(lat1))
 const k=m2(lat1)+n*authalic(lat1)
 const radius=phi=>a*Math.sqrt(k-n*authalic(phi))/n
 const rho0=radius(23*rad)
 function projectCell([lon,lat]){
  const theta=n*(lon+96)*rad,r=radius(lat*rad)
  return [r*Math.sin(theta),rho0-r*Math.cos(theta)]
 }
 function geographic(x,y){
  const r=Math.hypot(x,rho0-y),q=(k-(r*n/a)**2)/n
  let phi=Math.asin(q/2)
  for(let i=0;i<4;i++){
   const derivative=2*(1-ecc**2)*Math.cos(phi)/(1-(ecc*Math.sin(phi))**2)**2
   phi+=(q-authalic(phi))/derivative
  }
  return [Math.atan2(x,rho0-y)/n/rad-96,phi/rad]
 }
 // Snap submicrometre projection noise only, then assign shared edges east and north.
 const index=pt=>projectCell(pt).map(v=>Math.floor(Math.round(v*1e6)/(size*1e6)))
 function ring(i,j){
  const x=i*size,y=j*size
  return [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]].map(p=>geographic(...p))
 }
 const source='credits.html#grid-source'
 const classes={11:['Open water','466b9f'],21:['Developed open space','dec5c5'],
  22:['Low intensity development','d99282'],23:['Medium intensity development','eb0000'],
  24:['High intensity development','ab0000'],52:['Shrub / scrub','ccb879'],
  71:['Grassland','dfdfc2'],82:['Cultivated crops','ab6c28'],
  90:['Woody wetlands','b8d9eb'],95:['Emergent wetlands','6c9fb8']}
 const grid=$('grid'),button=$('ground'),info=$('groundInfo')
 const hasCover=state==='wa'||state==='nw'
 info.innerHTML='<div class="bar"><strong>Land-use grid</strong><button class="text" id="inspectCell">Inspect center</button></div>'+
  '<small>White lines mark 200 m squares at 5 m per pixel or closer. Gold marks your selection. Click a cell or press G for the center.</small>'+
  '<label class="item">Cover year <select id="cellYear" aria-label="Grid cover year">'+
  Array.from({length:10},(_,i)=>'<option>'+(2025-i)+'</option>').join('')+'</select></label>'+
  '<small>USGS cover estimates in the Quincy square only. Elsewhere use the lines as a guide.</small>'
 const year=$('cellYear')
 year.parentElement.hidden=!hasCover
 const legend=document.createElement('div')
 $('legend').append(legend)
 let saved=null,chosen=null,near=false
 const center=()=>viewer?pickGlobe(W/2,H/2):[cx,cy]
 function resolution(){
  if(!viewer)return 111200/scale
  const p=pickGlobe(W/2-10,H/2),q=pickGlobe(W/2+10,H/2)
  if(!p||!q)return Infinity
  const [x,y]=projectCell(p),[u,v]=projectCell(q)
  return Math.hypot(u-x,v-y)/20
 }
 function intersectsPilot(i,j){
  return hasCover&&!!window.quincy&&intersects(boundsOf(ring(i,j)),quincy.box)
 }
 function at(pt){
  if(!pt||!grid.checked||!near)return null
  return cell(...index(pt))
 }
 function cellFromKey(key){
  const m=/^albers:(-\d{4,5}),(\d{4,5})$/.exec(key)
  if(!m)return null
  const i=Number(m[1]),j=Number(m[2])
  const [lon,lat]=geographic((i+.5)*size,(j+.5)*size)
  if(!(lon>=-130&&lon<=-106&&lat>=38&&lat<=53))return null
  return cell(i,j)
 }
 function cell(i,j){
  const ref=i+','+j
  const pilot=intersectsPilot(i,j)
  return {key:'albers:'+ref,ref,state:pilot?'wa':state,name:'Grid cell '+ref,kind:'Cell',
   point:geographic((i+.5)*size,(j+.5)*size),polys:[[ring(i,j)]],
   precision:'200 m Albers reference cell',purpose:'Land cover comparison',source,
   date:'2026-06-30',effective:year.value,claim:'WA-NLCD-'+year.value,
   status:pilot?'Check coverage':'Outside coverage',limit:'No land use, activity or title inference.',
   rights:'USGS Annual NLCD Collection 1.2',pilot}
 }
 function draw(c,xy){
  if(!grid.checked){
   if(legend.textContent)legend.textContent=''
   near=false
   return
  }
  near=resolution()<=step
  const note=near?'200 m grid · G inspects center':'Grid · zoom to 5 m/px or closer'
  if(legend.textContent!==note)legend.textContent=note
  if(!near)return
  const origin=center()
  if(!origin)return
  const [i,j]=index(origin)
  const limits=[]
  for(const x of [0,W/2,W])for(const y of [0,H/2,H]){
   const p=viewer?pickGlobe(x,y):unproject(x,y)
   if(p)limits.push(index(p))
  }
  const east=limits.map(p=>p[0]),north=limits.map(p=>p[1])
  // Exclude the horizon. Keep the near field bounded while tilting the camera.
  const x0=Math.max(i-48,Math.min(...east)-1),x1=Math.min(i+48,Math.max(...east)+2)
  const y0=Math.max(j-48,Math.min(...north)-1),y1=Math.min(j+48,Math.max(...north)+2)
  c.save()
  const path=new Path2D()
  let above=[]
  for(let y=y0;y<=y1;y++){
   const row=[]
   for(let x=x0;x<=x1;x++){
    const p=xy(geographic(x*size,y*size))
    if(Number.isFinite(p[0]+p[1])){
     for(const q of [row.at(-1),above[x-x0]])if(q){path.moveTo(...q);path.lineTo(...p)}
     row.push(p)
    }else row.push(null)
   }
   above=row
  }
  c.strokeStyle='#00142188';c.lineWidth=2.3;c.stroke(path)
  c.strokeStyle='#ffffffaa';c.lineWidth=.9;c.stroke(path)
  if(chosen){
   const vertices=chosen.polys[0][0].map(xy)
   if(vertices.every(([x,y])=>isFinite(x+y))){
    c.beginPath()
    for(const [x,y] of vertices)c.lineTo(x,y)
    c.closePath()
    c.fillStyle='#ffd5613d';c.fill()
    c.strokeStyle='#091921';c.lineWidth=5;c.stroke()
    c.strokeStyle='#ffd561';c.lineWidth=3;c.stroke()
   }
  }
  c.restore()
 }
 // Clip a shell and every hole separately. Point or line contact has zero area.
 function overlap(ring,x,y){
  let points=ring.map(p=>{const [u,v]=projectCell(p);return [u-x,v-y]})
  for(const axis of [0,1])for(const edge of [0,size]){
   const inside=p=>edge?p[axis]<=edge:p[axis]>=edge
   const next=[]
   let prev=points.at(-1)
   for(const p of points){
    if(inside(prev)!==inside(p)){
     const t=(edge-prev[axis])/(p[axis]-prev[axis])
     next.push(p.map((value,d)=>prev[d]+t*(value-prev[d])))
    }
    if(inside(p))next.push(p)
    prev=p
   }
   points=next
  }
  return Math.abs(points.reduce((a,[u,v],i)=>{
   const [x,y]=points[(i+1)%points.length]
   return a+u*y-v*x
  },0))/2
 }
 function related(cell){
  const [x,y]=cell.ref.split(',').map(v=>Number(v)*size)
  const bounds=boundsOf(cell.polys[0][0])
  return (window.evidence?.features||[]).filter(f=>['Lot','Plan'].includes(f.kind)&&
   (!f.bounds||intersects(f.bounds,bounds))&&
   f.polys?.some(([shell,...holes])=>overlap(shell,x,y)-holes.reduce((s,h)=>s+overlap(h,x,y),0)>.001))
 }
 function report(row){
  if(!row)return '<p>Outside the Quincy cover area. No local classification is available.</p>'
  const valid=row.reduce((s,v,i)=>i%2?s+v:s,0)
  if(!valid)return '<p>No valid cover samples. Unknown area 100%.</p>'
  const unknown=Math.max(0,1-valid/(size*size))
  const percent=v=>v>0&&v<.0001?'&lt;0.01%':v>.9999&&v<1?'&gt;99.99%':(v*100).toFixed(2)+'%'
  const parts=[]
  for(let i=0;i<row.length;i+=2)parts.push([row[i],row[i+1]])
  return '<div class="meta">'+(valid<1?'&lt;1':Math.round(valid).toLocaleString('en-US'))+
   ' m² classified · '+percent(unknown)+' unknown or outside coverage</div>'+
   parts.sort((a,b)=>b[1]-a[1]).map(([code,area])=>{
    const [name,color]=classes[code]
    return '<div class="bar"><span><i class="swatch" style="--c:#'+color+'"></i>'+name+'</span><strong>'+percent(area/valid)+'</strong></div>'
   }).join('')+'<small>Shares of classified area by overlap with 30 m samples. Only classes above zero appear. Shares are rounded.</small>'
 }
 function updateReport(){
  const target=$('cellReport')
  if(!target||!chosen||target.dataset.key!==chosen.key)return
  const current=year.value,key=chosen.key
  const paint=()=>{
   if(chosen?.key===key&&current===year.value&&target===$('cellReport')){
    target.innerHTML=report(window.groundYears[current]?.[chosen.ref])
   }
  }
  if(!chosen.pilot||window.groundYears[current])return paint()
  loadScript('ground-'+current+'.js').then(()=>{
   if(!window.groundYears[current])throw Error('Missing grid')
   paint()
  }).catch(()=>{
   if(chosen?.key===key&&current===year.value&&target===$('cellReport'))
    target.textContent='Cover summary unavailable for '+current+'.'
  })
 }
 function html(f){
  const matches=related(f)
  queueMicrotask(updateReport)
  return '<div class="eyebrow">Land-use grid · 200 m square</div><h2>'+esc(f.name)+'</h2>'+
   '<h3>Classified land cover'+(f.pilot?' · '+year.value:'')+'</h3><div role="status" id="cellReport" data-key="'+esc(f.key)+'">Checking coverage…</div>'+
   (f.pilot?'<div class="links">'+link(source,'USGS Annual NLCD 1.2')+' · WA-NLCD-'+year.value+'<br>June 2026 release · Estimated. Local accuracy unknown.</div>':'')+
   '<h3>County land use and plans</h3>'+
   (matches.length?'<small>Overlapping public records only. Check each date and boundary type.</small>'+
    matches.map(p=>'<button class="result" data-feature="'+esc(p.key)+'">'+esc(p.kind)+' · '+esc(p.name)+'</button>').join(''):
    '<small>No reviewed lot or plan overlap available. County coverage is incomplete.</small>')+
   '<p>Sales and permits unavailable. No reviewed activity summaries for this map. Missing or withheld data cannot establish zero activity.</p>'+
   '<small>Cover does not establish use, activity, ownership or a relationship.</small>'
 }
 function select(f){
  chosen=f?.kind==='Cell'?f:null
  requestMap()
 }
 function pointForEntry(){
  const point=window.activePoint?.()
  if(point)return point
  const here=center()
  if(here&&resolution()<80)return here
  if(hasCover)return [-119.85,47.232]
  const sample=land.find(a=>a.kind==='Commercial')
  if(!sample)return here
  const [l,b,r,t]=sample.bounds
  return [(l+r)/2,(b+t)/2]
 }
 function enter(point=pointForEntry(),previousGrid=grid.checked){
  if(!point)return
  const camera=viewer?.camera
  if(!saved){
   const fields=['focus','search','type','status','as-of','areaSearch','browse','opacity','detail','coverYear','cellYear']
   const flags=['county','image','cover','lots']
   saved={cx,cy,scale,selected,focusArea,other:window.activeFeature?.(),grid:previousGrid,
    pane:['sites','areas','layers'].find(id=>!$(id).hidden),
    fields:fields.map($).filter(Boolean).map(el=>[el,el.value]),
    flags:[...checks,...overlays,...flags.map($).filter(Boolean)].map(el=>[el,el.checked]),
    camera:camera&&{destination:camera.positionWC.clone(),orientation:{direction:camera.directionWC.clone(),up:camera.upWC.clone()}}}
  }
  button.textContent='Back to map'
  grid.checked=true
  closeCard()
  ;[cx,cy]=point
  scale=55600
  if(camera){
   camera.cancelFlight()
   const height=viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(...point))||0
   camera.setView({destination:Cesium.Cartesian3.fromDegrees(cx,cy,height+Math.max(600,Math.max(W,H)*1.74))})
  }
  requestMap()
 }
 function exit(){
  if(!saved)return
  const prior=saved
  saved=null
  button.textContent='Ground level'
  closeCard()
  grid.checked=prior.grid
  for(const [el,value] of prior.fields){
   if(el.value===value)continue
   el.value=value
   if(el.id==='coverYear'||el.id==='detail')el.dispatchEvent(new Event('change'))
  }
  for(const [el,value] of prior.flags){
   if(el.checked===value)continue
   el.checked=value
   if(el.id==='cover'||el.id==='image')el.dispatchEvent(new Event('change'))
  }
  cx=prior.cx;cy=prior.cy;scale=prior.scale
  if(viewer){
   viewer.camera.cancelFlight()
   if(prior.camera)viewer.camera.setView(prior.camera)
   else{
    const dx=W/(2*scale*aspect),dy=H/(2*scale)
    viewer.camera.setView({destination:Cesium.Rectangle.fromDegrees(cx-dx,cy-dy,cx+dx,cy+dy)})
   }
  }
  filter();areaList();updateLand();tab(prior.pane||'sites')
  if(prior.selected)show(prior.selected)
  else if(prior.focusArea)showArea(prior.focusArea)
  else if(prior.other)openFeature(prior.other)
  requestMap()
 }
 function inspect(){
  if(!grid.checked&&resolution()<=step){grid.checked=true;near=true;requestMap()}
  if(!near)enter()
  requestAnimationFrame(()=>{
   near=resolution()<=step
   const f=at(center())
   if(f){$('inspectCell').textContent='Inspect center';openFeature(f)}
   else $('inspectCell').textContent='Zoom in to inspect'
  })
 }
 button.onclick=()=>saved?exit():enter()
 grid.onchange=()=>{
  if(grid.checked&&resolution()>step)enter(pointForEntry(),false)
  else if(!grid.checked&&chosen)closeCard()
  requestMap()
 }
 function refreshCard(){
  if(chosen&&$('cellReport'))openFeature(at(chosen.point)||chosen)
 }
 year.onchange=()=>{
  if($('coverYear')){
   $('coverYear').value=year.value
   $('coverYear').dispatchEvent(new Event('change'))
  }else refreshCard()
 }
 $('coverYear')?.addEventListener('change',()=>{
  year.value=$('coverYear').value
  refreshCard()
 })
 $('inspectCell').onclick=inspect
 document.addEventListener('keydown',ev=>{
  if(ev.composedPath()[0].closest('dialog'))return
  if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat||ev.composedPath()[0].closest('input,select,textarea,[contenteditable]'))return
  if(ev.key.toLowerCase()==='g'){ev.preventDefault();inspect()}
 })
 return {draw,at,cellFromKey,html,enter,exit,select,get active(){return !!saved},index,geographic,related}
})()
