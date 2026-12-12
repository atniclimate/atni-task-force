'use strict'
// Place cards and both projections use the same reviewed public summaries.
// No building, service, food use or habitat assignment is made by intersection.
window.places=(()=>{
 const sources=window.sitingSources||{}
 const features=[],byKey=new Map()
 function record(id,name,kind,precision,date,source,limits,rights='Public agency summary and link'){
  const f={id,name,kind,precision,date,source:sources[source]||'credits.html#puyallup',limits,rights,state:'wa',aliases:[],
   key:'wa:place:'+id,claim:'WA-PUY-'+id.toUpperCase(),purpose:'Planning context',
   coverage:precision,status:'Published context'}
  byKey.set(f.key,f)
  return f
 }
 features.push(
  record('city','Puyallup · city and neighborhoods','Planning','City and nearby tracts','2025','water','Plan statements do not establish actual land use or service.'),
  record('crossing','I-5 · Tacoma to Fife','Highway','Puyallup River crossing','July 2023','crossing','Corridor description only. No drainage paths or outlets.'),
  record('water','Puyallup · water systems','Utilities','Municipal context','2025','water','Customer, service limits and capacity unknown.'),
  record('basin','Puyallup–White watershed','Watershed','USGS hydrologic unit','2024-10-29','basin','HUC 17110014 is a reference basin. WRIA 10 boundaries may differ.','USGS National Map · public domain'),
  record('foods','Salmon and traditional foods','Regional evidence','Watershed and Puget Sound','2021 and 2025','salmon','Food use, access, habitat and impacts at individual sites are unknown.')
 )
 function get(key){
  if(byKey.has(key))return byKey.get(key)
  if(!/^wa:place:53053[0-9]{6}$/.test(key))return
  const code=key.slice(-11)
  return record(code,'Pierce County · tract '+code.slice(5),'Tract','Whole tract','2020 and 2025','census',
    'Results describe the full tract, including portions outside the city.','U.S. Census Bureau and USGS · public domain')
 }
 const owns=f=>!!f&&byKey.get(f.key)===f
 const isBasin=id=>id==='basin'||id==='foods'
 const origin={city:[-122.293,47.192,.102],water:[-122.293,47.192,.102],crossing:[-122.40057,47.24073,.075],
  basin:[-121.94,47.105,.91],foods:[-121.94,47.105,.91]}
 const palettes={housing:['#253b50','#405c83','#7989bd','#c7bde7'],paving:['#51373b','#916053','#cf8661','#ffe1a4']}
 const breaks={housing:[250,700,1200],paving:[30,50,70]}
 let current='',measure='housing',data,busy=false,failed=false,restoring=false
 let stack=[]
 const visit=id=>openFeature(get('wa:place:'+id),true)
 function remember(f){
  if(!owns(f)||restoring||!$('returnTrip').hidden)return
  if(!activeFeature()&&!selected&&!focusArea&&current===f.id)return
  snapshot()
 }
 function snapshot(){
  const camera=viewer?.camera
  stack.push({current,measure,cx,cy,scale,selected,focusArea,active:activeFeature(),scroll:$('card').scrollTop,
   camera:camera&&{destination:camera.positionWC.clone(),orientation:{direction:camera.directionWC.clone(),up:camera.upWC.clone()}}})
 }
 function back(){
  if(!$('returnTrip').hidden)return connections.back()
  const last=stack.pop()
  if(!last){clear();closeCard();return}
  restoring=true
  try{
   closeCard()
   ;({cx,cy,scale,current,measure}=last)
   if(viewer){
    viewer.camera.cancelFlight()
    if(last.camera)viewer.camera.setView(last.camera)
    else globeFocus(cx,cy,scale)
   }
   if(last.active)openFeature(last.active)
   else if(last.selected&&visible.includes(last.selected))show(last.selected)
   else if(last.focusArea&&enabled(last.focusArea.kind))showArea(last.focusArea)
   $('card').scrollTop=last.scroll
   sync()
  }finally{restoring=false}
 }
 function save(){return {stack:stack.slice(),current,measure}}
 function restore(saved){({stack,current,measure}=saved||{stack:[],current:'',measure:'housing'});sync()}
 function clear(){restore(null)}
 function sync(){
  const status=$('placeStatus')
  if(!status)return
  for(const el of $('placeControls').querySelectorAll('[aria-pressed]'))
   el.setAttribute('aria-pressed',el.dataset.place===current)
  status.hidden=!current
  $('placeBack').hidden=!current
  status.textContent=failed?'Local geometry unavailable. Open the card for sources.':busy?'Loading local map…':
   isBasin(current)?'Red dashes · USGS basin only, no habitat mapping':
   measure==='housing'?'2020 housing units/km² of land · light is denser':'2025 impervious cover · light is higher'
  const key=$('placeKey')
  key.hidden=!current||failed||busy
  key.innerHTML=isBasin(current)?'USGS · Puyallup basin · 2024':
   (measure==='housing'?'Housing/km² · 2020 ':'Impervious % · 2025 ')+swatches()+
   '<br>White dots · city limits · blue · waterways · Census 2020'
  requestMap()
 }
 function swatches(){
  const [a,b,d]=breaks[measure]
  return '<span id="placeSwatches">'+['&lt;'+a,a+'–&lt;'+b,b+'–&lt;'+d,d+'+'].map((v,i)=>
   '<span><i style="background:'+palettes[measure][i]+'"></i>'+v+'</span>').join('')+'</span>'
 }
 async function load(){
  if(data||busy)return
  failed=false;busy=true
  try{
   await loadScript('places-data.js')
   const d=window.pierceComparison
   if(d?.tier!=='T0'||d.tracts.length!==71)throw Error('Unavailable comparison')
   for(const t of d.tracts){
    t.bounds=boundsOf(t.polys.flat(2))
    const f=get('wa:place:'+t.geoid)
    f.name='Pierce County · tract '+t.name
    f.tract=t
   }
   data=d
  }catch{failed=true}
  finally{busy=false}
  sync()
  const f=activeFeature()
  if(owns(f)&&$('placeLoading')){
   if(f.tract)focus(f)
   $('placeLoading').outerHTML=detail(f)
  }
 }
 function focus(f){
  let target=origin[f.id]
  if(f.tract){
   const [l,b,r,t]=f.tract.bounds
   target=[(l+r)/2,(b+t)/2,Math.max((r-l)*aspect,t-b,.045)*1.45]
  }
  if(!target)return
  const [x,y,span]=target,k=Math.min(W>700?W-320:W,H*.95)/span
  cx=x+(W>700?Math.min(168,W*.17)/(k*aspect):0)
  cy=y-(W>700?0:H*.105/k)
  scale=k
  if(viewer)globeFocus(x,cy,k)
 }
 function button(id,text){return '<button data-place="'+id+'" aria-pressed="'+(current===id)+'">'+text+'</button>'}
 function choices(){
  return '<div class="placeLinks">'+button('city','Puyallup')+button('crossing','I-5')+button('basin','Watershed')+
   '<button data-place="back">Back</button></div>'
 }
 function metrics(){
  return '<div class="placeLinks"><button data-measure="housing" aria-pressed="'+(measure==='housing')+'">Housing · 2020</button>'+
   '<button data-measure="paving" aria-pressed="'+(measure==='paving')+'">Impervious · 2025</button></div>'
 }
 const citation=(id,label)=>link(sources[id]||'credits.html#puyallup',label)
 function detail(f){
  if(failed)return '<p>Local geometry unavailable.</p><button data-place="'+f.id+'">Retry</button>'
  if(!data)return '<p id="placeLoading">Loading local comparison…</p>'
  if(f.kind!=='Tract')return ''
  const t=f.tract
  if(!t)return '<p>Outside the reviewed tract sample.</p>'
  const s=t.surface
  const num=x=>x.toLocaleString('en-US')
  const value=t.density===null?'Suppressed':num(t.density)
  const built=s?.percent==null?'Unavailable':s.percent+'%'
  return '<div class="placeFacts"><div>2020 units/km²<b>'+value+'</b></div><div>2025 impervious<b>'+built+'</b></div></div>'+
   '<p>'+num(t.units)+' units including vacant units, divided by '+num(t.land)+' m² of Census land converted to km².</p>'+
   (s?'<p>Valid land '+num(s.valid)+' m² · open water masked '+num(s.water)+' m² · missing '+num(s.missing)+' m². '+
    'Land coverage '+(s.valid+s.missing?(100*s.valid/(s.valid+s.missing)).toFixed(2)+'%':'unknown')+'.</p>':'<p>Surface outside coverage.</p>')
 }
 function body(f){
  if(f.id==='crossing')return '<p>WSDOT reports upgrades to stormwater collection and water quality treatment on the Portland Avenue to Port of Tacoma Road project. The southbound bridge project was operational in July 2023.</p>'+
   '<p>'+citation('crossing','WSDOT completion report')+' · '+citation('project','Bridge project')+'</p>'+
   '<p>The marker uses the 2020 road and river intersection. The bridge has since changed.</p>'
  if(f.id==='water')return '<p>Drinking water has multiple providers. The city describes its own supply system, sanitary sewer service and stormwater program separately. A water provider cannot identify a sewer customer.</p>'+
   '<p>'+citation('water','2025 utilities chapter')+' · '+citation('storm','City stormwater planning')+'</p>'+
   '<p>Light blue traces surface water. No pipes, reuse routes, outfalls or service areas are shown.</p>'
  if(isBasin(f.id))return '<p>The red dashes trace the USGS Puyallup hydrologic unit for orientation. The state uses WRIA 10 for planning. Its boundary may differ.</p>'+
   '<h3>Salmon · watershed</h3><p>The June 2021 plan discusses Puyallup River fall and White River spring Chinook. '+
   citation('salmon','Ecology · section 2')+'</p>'+
   '<h3>Other foods · Puget Sound</h3><p>The 2025 Sound-wide indicator reports a net decline in acreage classified for commercial shellfish harvest. '+
   citation('foods','Puget Sound Partnership')+'</p>'+
   '<p>Neither source establishes local harvest safety, access, Tribal uses, priorities, jurisdiction, consultation, consent or impact.</p>'+
   '<details class="placeDetails"><summary>Why no habitat lines?</summary><p>Excluded areas remain in the NOAA geometry. No sensitive or harvest locations are mapped.</p>'+
   citation('limits','NOAA · limitations')+citation('basin','USGS WBD · HUC 17110014, loaded October 2024')+'</details>'
  const cases=visible.filter(r=>r[0]==='Puyallup · South Hill'||r[0]==='South Tacoma-White River No 1')
  return '<p>Choose a tract to compare housing and built surfaces on the same ground. The city plan describes Puget Sound Energy service in Puyallup. Individual connections are unknown.</p>'+
   '<p>'+citation('water','2025 utilities plan')+' · '+citation('city','Civic landmarks')+'</p>'+
   (cases.length?'<h3>Separate regional records</h3>'+cases.map(r=>'<button class="result" data-local-record="'+rowIndex.get(r)+'">'+esc(r[0])+'<small>'+esc(r[4])+' · '+esc(r[2])+'</small></button>').join(''):'')
 }
 function html(f,zoom){
  if(!restoring){
   if(f.kind!=='Tract')current=f.id
   else if(!current||isBasin(current))current='city'
   if(zoom)focus(f)
  }
  load()
  sync()
  const basin=isBasin(current)
  return '<div class="eyebrow">'+esc(f.kind)+' · '+f.date+'</div><h2>'+esc(f.name)+'</h2>'+choices()+
   (basin?'':metrics())+detail(f)+(f.kind==='Tract'?'':body(f))+
   '<p>'+f.limits+'</p>'+
   (!basin?'<div class="placeLinks">'+button('water','Water systems')+button('foods','Salmon and traditional foods')+'</div>'+
    '<p>Whole tracts cross city limits. Impervious cover estimates pavement and other built surfaces. Runoff and flood risk remain unknown. Missing energy or data center records cannot rule out local facilities.</p>'+
    '<details class="placeDetails"><summary>Sources and coverage</summary><p>71 Pierce County tracts near the lower river. 193 county tracts reconcile to 359,489 housing units. Census land excludes Census water. Surface percentages use area-weighted 30 m pixels, excluding NLCD open water and missing observations.</p>'+
    citation('census','WA-PUY-HU · Census 2020 HU100')+citation('cover','WA-PUY-IMP · USGS Annual NLCD 2025, 1.2')+
    citation('roads','WA-PUY-ORIENT · U.S. Census Bureau TIGER/Line 2020')+citation('civic','WA-PUY-HALL · USGS Structures, 2019–20 records, October 2026 edition')+
    '<p>Selected roads and waterways stop at the study window. Dotted city limits are for orientation only. City halls are approximate points.</p></details>':'')+
   '<small>'+f.claim+' · '+f.status+' · Map services and data available from U.S. Geological Survey, National Geospatial Program.</small>'
 }
 function start(){
  $('placeControls').innerHTML=button('city','Puyallup')+button('foods','Salmon and traditional foods')+
   '<button id="placeBack" data-place="back" hidden>Back</button><span id="placeStatus" class="placeStatus" role="status" hidden></span>'
  $('legend').insertAdjacentHTML('beforeend','<div id="placeKey" hidden></div>')
  $('map').getRootNode().addEventListener('click',ev=>{
   const d=ev.target.closest('button')?.dataset
   if(d?.place==='back')return back()
   if(d?.localRecord){
    const record=rows[d.localRecord]
    if(!visible.includes(record))return
    snapshot()
    show(record)
   }
   if(d?.place){
    if(ground.active)ground.exit()
    visit(d.place)
   }
   if(d?.measure){
    measure=d.measure
    for(const el of $('card').querySelectorAll('[data-measure]'))el.setAttribute('aria-pressed',el.dataset.measure===measure)
    sync()
   }
  })
 }
 function at(pt){
  if(!current||!data||isBasin(current)||!drawing())return []
  return data.tracts.filter(t=>intersects(t.bounds,[...pt,...pt])&&inspection.contains(t.polys,pt)).map(t=>get('wa:place:'+t.geoid))
 }
 function drawing(){
  // Project on settled terrain. Avoid reprojecting every tract through each
  // provisional surface while tiles are loading or the provider is changing.
  if(!viewer)return scale>(isBasin(current)?160:850)
  const h=viewer.camera.positionCartographic.height
  return isBasin(current)?h<290000:viewer.scene.globe.tilesLoaded&&h<68000
 }
 function draw(c,xy){
  if(!current||!data||!drawing())return
  const basin=isBasin(current)
  const view=viewer?[-122.7,46.6,-121.3,47.7]:[...unproject(0,H),...unproject(W,0)]
  if(viewer){
   const center=pickGlobe(W/2,H/2)
   if(!center||!intersects(view,[...center,...center]))return
  }
  if(!view||!intersects(view,basin?[-122.6,46.6,-121.3,47.7]:[-122.7,47,-122,47.4]))return
  c.save()
  c.lineJoin='round';c.lineCap='round'
  const occupied=[]
  const font='600 12px "Segoe UI",sans-serif'
  function trace(points,close=false){
   const pts=points.map(xy)
   if(pts.some(([x,y])=>!Number.isFinite(x+y)))return
   c.moveTo(...pts[0])
   for(let i=1;i<pts.length;i++)c.lineTo(...pts[i])
   if(close)c.closePath()
  }
  function polygon(polys,fill,color,width){
   c.beginPath()
   for(const poly of polys)for(const ring of poly)trace(ring,true)
   if(fill){c.fillStyle=fill;c.fill('evenodd')}
   c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function label(name,anchor,color='#fff'){
   const [x,y]=xy(anchor)
   if(!Number.isFinite(x+y)||y<72||y>H-24)return
   c.font=font;c.textAlign='center';c.textBaseline='middle'
   const w=c.measureText(name).width/2+4,box=[x-w,y-10,x+w,y+10]
   if(x-w<0||x+w>W||occupied.some(b=>intersects(b,box)))return
   occupied.push(box)
   c.fillStyle='#081924d9';c.fillRect(x-w,y-9,w*2,18)
   c.fillStyle=color;c.fillText(name,x,y)
  }
  if(basin){
   polygon(data.basin,null,ink.case,5)
   c.setLineDash([9,6]);polygon(data.basin,null,ink.habitat,3);c.setLineDash([])
   label('Puyallup basin · USGS',[-121.925,47.13],'#ffd1cc')
   c.restore()
   return
  }
  for(const t of data.tracts){
   if(!intersects(t.bounds,view))continue
   const value=measure==='housing'?t.density:t.surface?.percent
   const color=value==null?null:palettes[measure][breaks[measure].filter(n=>value>=n).length]+'b8'
   polygon(t.polys,color,'#081924b0',1)
  }
  const active=activeFeature()?.tract
  if(active)polygon(active.polys,null,'white',3)
  for(const polys of Object.values(data.cities)){
   polygon(polys,null,'#081924b0',2.8)
   c.setLineDash([1,5]);polygon(polys,null,'#fff',1.6);c.setLineDash([])
  }
  for(const [name,paths] of Object.entries(data.paths)){
   const major=/^(I-|SR )/.test(name),river=/(River|Creek)$/.test(name)
   c.beginPath()
   for(const path of paths)trace(path)
   c.strokeStyle=ink.case;c.lineWidth=major||river?4:2;c.stroke()
   c.strokeStyle=river?ink.water:'#f4ecd9';c.lineWidth=major||river?2:1;c.stroke()
  }
  for(const polys of Object.values(data.waters))polygon(polys,ink.water,'#1c4c66',1.2)
  for(const [city,pt] of Object.entries(data.halls)){
   const [x,y]=xy(pt)
   if(!Number.isFinite(x+y))continue
   c.beginPath();c.arc(x,y,4.5,0,Math.PI*2);c.fillStyle='white';c.fill()
   c.strokeStyle=ink.case;c.lineWidth=2;c.stroke()
   label(city+' City Hall',[pt[0],pt[1]-.0027])
  }
  label('I-5 · river crossing',data.crossing,ink.water)
  for(const name of ['Puyallup River','White River','River Rd','S Meridian','E Main Ave','SR 512','SR 167','I-5','Pacific Hwy E','E Portland Ave','Port of Tacoma Rd','W Pioneer Ave']){
   const points=data.waters[name]?.[0][0]||data.paths[name]?.[0]
   if(!points)continue
   const visible=points.filter(([x,y])=>x>view[0]&&x<view[2]&&y>view[1]&&y<view[3])
   if(visible.length)label(name,visible[Math.floor(visible.length/2)],data.waters[name]?ink.water:'#f4ecd9')
  }
  c.restore()
 }
 return {features,start,visit,draw,at,html,owns,remember,save,restore,back,clear,get}
})()
