'use strict'
// Local, dated context with on-demand detail. Retain the two original
// comparison scales so a reader can isolate what each derivative contributes.
window.quincy=(()=>{
 const terrainBounds=[-125,41,-111,50]
 const inBox=([x,y],[l,b,r,t])=>x>=l&&x<=r&&y>=b&&y<=t
 const hasPilot=state==='wa'||state==='nw'
 const box=[-119.85695945086519,47.22758878888443,-119.84328276228614,47.236904504982185]
 const [left,bottom,right,top]=box
 const place=[-119.849079,47.235877] // Census 2025, 5357115
 const ring=[[-119.856476108, bottom],[right,47.227917203],[-119.843763880,top],[left,47.236575988]]
 const city=[-119.91843602923838,47.183404927422224,-119.78167521161643,47.276561819377534]
 const outer=[[-119.913503079,city[1]],[city[2],47.186684195],[-119.786385680,city[3]],[city[0],47.273272286]]
 const levels=[
  {prefix:'city-',bounds:city,ring:outer,aerial:'4 m',relief:'10 m'},
  {prefix:'',bounds:box,ring,aerial:'60 cm',relief:'1 m'}
 ]
 const towns=[
  ['or','Umatilla',-119.34,45.91,'16 Jul 2022'],
  ['or','Hermiston',-119.37,45.79,'16 Jul 2022'],
  ['id','Kuna',-116.42,43.49,'11 Jul 2023']
 ].filter(([code])=>state===code||state==='nw').map(([,name,x,y,date])=>({
  prefix:name.toLowerCase(),name,date,bounds:[x-.011,y-.0075,x+.011,y+.0075]
 }))
 function credit(level,choice){
  if(level.s2)return 'Sentinel-2 · '+level.s2+' 2024 · '+(level.reduced?'~40 m overview':level.aerial)+' · gaps show base'
  if(level.date)return level.name+' · USDA NAIP · '+level.date+' · ~0.86 m'
  const source=choice==='aerial'?'USDA NAIP · 25 Jun 2023':'USGS 3DEP · 2021–22'
  return source+' · '+level[choice]
 }
 const resources=new Map(),providers=new Map()
 let sequence=0, generation=null, fine=false, signature='',timer=0, mid=false, local=false, tiles=[]
 const regional={bounds:terrainBounds,prefix:'terra',aerial:'250 m'}
 const chips=Array.from({length:64},(_,index)=>{
  const i=Math.floor(index/8),j=index%8,dx=(city[2]-city[0])/8,dy=(city[3]-city[1])/8
  return {prefix:'q-'+i+'-'+j,bounds:[city[0]+dx*j,city[3]-dy*(i+1),city[0]+dx*(j+1),city[3]-dy*i],aerial:'60 cm'}
 })
 const controls=document.createElement('section')
 controls.id='quincy'
 controls.innerHTML='<div class="bar"><strong>Quincy</strong><button class="text" id="cityZoom">10 km area</button>'+
  '<button class="text" id="visit">1 km detail</button></div>'+
  '<select id="detail" aria-label="Quincy comparison"><option value="auto">Automatic · finest available</option><option value="">Regional overview</option>'+
  '<option value="aerial">2023 aerial photo</option><option value="relief">2021–22 bare earth</option></select>'+
  '<small id="detailInfo" role="status">Choose a scale to compare the photo and ground.</small>'
 $('layers').prepend(controls)
 controls.hidden=!hasPilot
 const classes=[
  [82,'ab6c28','Cultivated crops'],[52,'ccb879','Shrub / scrub'],[71,'dfdfc2','Grassland'],
  [21,'dec5c5','Developed open space'],[22,'d99282','Low intensity development'],
  [23,'eb0000','Medium intensity development'],[24,'ab0000','High intensity development'],
  [11,'466b9f','Open water'],[90,'b8d9eb','Woody wetlands'],[95,'6c9fb8','Emergent wetlands']
 ]
 controls.insertAdjacentHTML('beforeend','<label class="item">Annual land cover · 10 km<input type="checkbox" id="cover"></label>'+
  '<div id="coverKey" hidden><div class="bar"><small>USGS Annual NLCD · 30 m</small><button class="text" id="coverZoom">Fit area</button></div>'+
  '<select id="coverYear" aria-label="Land cover year">'+Array.from({length:10},(_,i)=>'<option>'+(2025-i)+'</option>').join('')+'</select>'+
  '<small>Only land cover changes with year. The aerial photo is from 2023.</small>'+
  '<details id="shares"><summary>Class shares · whole square</summary><div id="coverClasses"></div>'+
  '<small>Estimated area by class. Changes cannot establish a cause or activity at a specific site.</small></details></div>'+
  '<small id="coverStatus" role="status"></small>')
 let coverImage=null,coverEpoch=0
 $('coverZoom').onclick=()=>fitSquare(city)
 $('cover').onchange=$('coverYear').onchange=async()=>{
  const epoch=++coverEpoch, year=$('coverYear').value
  coverImage=null
  $('coverStatus').textContent=''
  $('coverKey').hidden=!$('cover').checked
  $('shares').hidden=true
  updateLand()
  if(!$('cover').checked)return
  $('coverStatus').textContent='Loading land cover…'
  try{
   const name=year==='2025'?'cover.png':'cover-'+year+'.png'
   const [png]=await Promise.all([load(name),loadScript('cover-years.js')])
   if(epoch!==coverEpoch)return
   const shares=window.quincyYears[year]
   $('coverClasses').innerHTML=classes.map(([code,color,name])=>{
    const percent=100*shares[code]
    return '<div class="bar"><span><i class="swatch" style="--c:#'+color+'"></i>'+name+'</span>'+
      '<span>'+(percent<.01?'&lt;0.01':percent.toFixed(2))+'%</span></div>'
   }).join('')
   $('shares').hidden=false
   coverImage=png
   $('coverStatus').textContent=''
   updateLand()
  }catch{
   if(epoch!==coverEpoch)return
   $('coverStatus').textContent='Land cover unavailable for '+year+'.'
  }
 }
 function cover(c,bounds){
  if(!coverImage||!intersects(city,bounds))return
  const [l,b,r,t]=city
  c.save();c.imageSmoothingEnabled=false;c.globalAlpha=.74
  c.drawImage(coverImage,l,-t,r-l,t-b)
  c.restore()
 }
 const mode=$('detail'), info=$('detailInfo')
 const badge=document.createElement('div')
 badge.id='detailSource';badge.hidden=true
 $('map').insertBefore(badge,$('legend'))
 $('image').parentElement.firstChild.textContent='Background imagery'
 // Bound the decoded chip cache. Other keys come from a fixed file inventory.
 function trim(cache,key){
  const group=['q-','s2/n-','s2/p-'].find(p=>key.startsWith(p))
  if(!group)return
  const keys=[...cache.keys()].filter(k=>k.startsWith(group))
  while(keys.length>(group==='s2/p-'?24:9))cache.delete(keys.shift())
 }
 function load(name,folder='quincy/'){
  if(!resources.has(name)){
   resources.set(name,new Promise((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=()=>{resources.delete(name);reject(Error(name))}
    img.src=folder+name
   }))
   trim(resources,name)
  }
  return resources.get(name)
 }
 // Only the manual comparison uses the original paired height images.
 async function readGround(level){
  if(level.ground)return level.ground
  const name=level.prefix+'ground.png',width=1040,height=1040
  const img=await load(name)
  if(img.width!==width||img.height!==height)throw Error('Incorrect ground grid')
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  const g=c.getContext('2d')
  g.drawImage(img,0,0)
  level.ground=g.getImageData(0,0,width,height).data
  resources.delete(name)
  c.width=0
  return level.ground
 }
 // Red/green encode unsigned ellipsoid centimeters. Blue blends into the parent.
 function sampleGrid(data,[l,bottom,r,t],x,y,parent,width=1040,height=1040){
  if(!data)return parent
  const u=(x-l)/(r-l)*width-.5,v=(t-y)/(t-bottom)*height-.5
  if(u<0||u>=width-1||v<0||v>=height-1)return parent
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=4*(j*width+i),row=width*4
  const at=p=>parent+((data[p]*256+data[p+1])/100-parent)*data[p+2]/255
  return (1-b)*((1-a)*at(k)+a*at(k+4))+b*((1-a)*at(k+row)+a*at(k+row+4))
 }
 function sample(local,x,y,parent){
  const coarse=sampleGrid(local[0],city,x,y,parent)
  return sampleGrid(local[1],box,x,y,coarse)
 }
 function attach(setTerrain){
  generation={setTerrain,active:[]}
  signature=''
  update()
 }
 function detach(){
  generation=null
  signature=''
  for(const level of all)level.layer=null
  update()
 }
 function terrain(grids){
  if(generation&&[0,1].some(i=>generation.active[i]!==grids[i])){
   generation.setTerrain(grids.some(Boolean)?grids:null)
   generation.active=grids
  }
 }
 function texture(level,choice,globe){
  const original=levels.includes(level)
  const name=level.prefix+(original?choice:'')+'.webp',folder=original?'quincy/':'terrain/'
  if(!globe)return load(name,folder)
  if(!providers.has(name)){
   providers.set(name,Cesium.SingleTileImageryProvider.fromUrl(folder+name,{
    rectangle:Cesium.Rectangle.fromDegrees(...level.bounds),credit:new Cesium.Credit(
     level.s2?sentinelIndex.claim.credit:level===regional?'NASA GIBS · MODIS Terra · 2 Jul 2023':credit(level,choice),true)
   }).catch(e=>{providers.delete(name);throw e}))
   trim(providers,name)
  }
  return providers.get(name)
 }
 let nearby=[]
 let satellite=[],catalogRequested=false
 const all=[regional,...levels,...chips,...towns]
 // Select geographically aligned chips, keeping aerial and evidence above them.
 // The regional overview fetches neither the catalog nor close-up images.
 function satelliteView(xy,visible){
  if(!visible||!$('image').checked)return []
  const bounds=viewer?footprint?.bounds:[...unproject(0,H),...unproject(W,0)]
  if(!bounds)return []
  const size=viewer?16640*footprint.pixels:.15*scale
  if(size<208)return []
  if(!window.sentinelIndex){
   if(!catalogRequested){
    catalogRequested=true
    loadScript('terrain/s2/index.js').then(requestMap).catch(()=>{info.textContent='Satellite index unavailable.'})
   }
   return []
  }
  const [l,b,r,t]=bounds,candidates=[]
  const native=size>580
  for(let i=Math.max(0,Math.floor((b-41)/.15));i<=Math.min(55,Math.floor((t-41)/.15));i++){
   for(let j=Math.max(0,Math.floor((l+125.2)/.2));j<=Math.min(73,Math.floor((r+125.2)/.2));j++){
    const id=i+'-'+j, dates=sentinelIndex.tiles[id]
    if(!dates)continue
    const box=[(j-626)/5,(820+i*3)/20,(j-625)/5,(823+i*3)/20]
    const view=onScreen(xy,box)
    if(!view)continue
    const prefix='s2/'+(native?'n-':'p-')+id
    const level=satellite.find(s=>s.prefix===prefix)||{prefix,bounds:box,aerial:native?'10 m':'~40 m overview',
     s2:dates.map(d=>Number(d.slice(2))+(d.startsWith('07')?' Jul':' Aug')).join(' / ')}
    candidates.push({level,distance:view.distance})
   }
  }
  return candidates.sort((a,b)=>a.distance-b.distance).slice(0,native?9:24).map(c=>c.level)
   .sort((a,b)=>a.prefix.localeCompare(b.prefix))
 }
 function clearImages(keep=[]){
  for(const level of all){
   if(keep.includes(level))continue
   if(level.layer&&viewer&&viewer.imageryLayers.contains(level.layer))viewer.imageryLayers.remove(level.layer)
   level.image=level.layer=null
  }
 }
 function install(level,image){
  if(!image||level.image===image)return
  if(viewer&&level.layer&&viewer.imageryLayers.contains(level.layer))viewer.imageryLayers.remove(level.layer)
  level.image=image
  if(viewer){
   const next=all.slice(all.indexOf(level)+1).find(l=>l.layer)
   level.layer=viewer.imageryLayers.addImageryProvider(image,viewer.imageryLayers.indexOf(next?.layer||globeLayer))
  }
 }
 async function auto(id,globe){
  if(globe)terrain(['posts'])
  const selected=local?[levels[0],...tiles]:nearby
  const targets=$('image').checked?[...(mid?[regional]:[]),...satellite,...selected]:[]
  clearImages(targets)
  if(!targets.length&&!mid&&!local){
   // Retain the geographic provider across pans and Home.
   info.textContent='Automatic · Zoom in to see available local imagery.'
   return
  }
  info.textContent='Loading best available detail…'
  const pending=Promise.allSettled(targets.map(async level=>{
   let image,reduced=false
   try{image=await texture(level,'aerial',globe)}
   catch(error){
    if(sequence!==id||viewer!==globe)return
    if(!level.prefix.startsWith('s2/n-'))throw error
    image=await texture({...level,prefix:level.prefix.replace('s2/n-','s2/p-')},'aerial',globe)
    reduced=true
   }
   if(sequence===id&&viewer===globe){
    if(level.s2)level.reduced=reduced
    install(level,image);requestMap()
   }
  }))
  const photos=await pending
  if(sequence!==id||viewer!==globe)return
  const missing=photos.some(result=>result.status==='rejected')
  info.textContent=(missing?'Some detail unavailable. ':'')+(!$('image').checked?'Imagery off. ':
   nearby.length?credit(nearby[0],'aerial'):local?'Quincy · USDA photo, June 2023. Ground surveyed 2021–22.':
     satellite.some(s=>s.image)?sentinelIndex.claim.credit+'. Gaps show the regional base.':
     'Regional · MODIS Terra, 2 Jul 2023. Cloud possible.')
  requestMap()
 }
 async function update(refine=false){
  clearTimeout(timer)
  const id=++sequence,choice=mode.value,globe=viewer
  if(refine!==true)clearImages()
  requestMap()
  if(choice==='auto')return auto(id,globe)
  if(!choice){
   fine=false
   terrain([])
   info.textContent='Regional overview · NASA Blue Marble and Mapzen terrain.'
   return
  }
  info.textContent='Loading Quincy detail…'
  const show=choice==='relief'||$('image').checked
  const requested=fine?levels:[levels[0]]
  // Changing Cesium's terrain provider discards loaded terrain tiles. Install
  // both grids together on 3D entry, but defer the inner photograph until zoom.
  const results=await Promise.all(levels.map(level=>Promise.allSettled([
   show&&requested.includes(level)?texture(level,choice,globe):null,globe?readGround(level):null
  ])))
  if(sequence!==id||viewer!==globe)return
  const grids=results.map(([,dem])=>dem.value)
  terrain(grids)
  results.forEach(([photo],i)=>{
   const level=levels[i]
   if(!photo.value||level.image===photo.value)return
   install(level,photo.value)
  })
  const images=requested.filter(level=>level.image)
  const missing=show&&images.length<requested.length
  const photo=images.map(level=>level[choice]).join(' / ')
  const heights=levels.filter((_,i)=>grids[i]).map(level=>level.relief).join(' / ')
  info.textContent=(show?(photo||'Detail image unavailable'):'Aerial imagery off')+
   (missing&&photo?' · Some detail unavailable':'')+
   (globe?(heights?' · 3DEP '+heights+' terrain at actual scale':' · Heights unavailable, regional terrain'):' · Flat view')+
   (choice==='relief'?' · Blue to white, 365 to 490 m NAVD88':'')+'. Regional context outside the square.'
  requestMap()
 }
 function fitSquare([l,b,r,t]){
  const dx=r-l,dy=t-b
  cx=l+dx/2;cy=b+dy/2
  scale=Math.min(W/(dx*aspect),H/dy)*.73
  if(viewer)viewer.camera.setView({destination:Cesium.Rectangle.fromDegrees(l-dx*.15,b-dy*.15,r+dx*.15,t+dy*.15)})
  requestMap()
 }
 function visit(detail){
  fitSquare(detail?box:city)
  const compare=mode.value==='auto'||!mode.value
  if(compare)mode.value='aerial'
  fine=detail
  signature=''
  update(!compare)
 }
 function defaultView(){
  mode.value='auto';signature='';fine=false
  local=mid=false;tiles=[];nearby=[]
  update()
 }
 function autoZoom(detail=true){
  if(!hasPilot)return
  if(mode.value!=='auto')defaultView()
  fitSquare(detail?box:city)
 }
 function townZoom(name){
  const town=towns.find(t=>t.name===name)
  if(!town)return false
  if(mode.value!=='auto')defaultView()
  fitSquare(town.bounds)
  return true
 }
 $('cityZoom').onclick=()=>visit(false)
 $('visit').onclick=()=>visit(true)
 mode.onchange=()=>{
  signature=''
  if(mode.value==='auto')defaultView()
  else update()
 }
 $('image').addEventListener('change',()=>{if(['auto','aerial'].includes(mode.value))update()})
 function draw(c){
  // Keep sub-metre offsets after the canvas converts destination coordinates to floats.
  c.save()
  c.setTransform(dpi,0,0,dpi,0,0)
  for(const level of all){
   const [l,b,r,t]=level.bounds
   if(level.image)c.drawImage(level.image,...project([l,t]),(r-l)*scale*aspect,(t-b)*scale)
  }
  c.restore()
 }
 function inside(x,y,polygon=ring){
  return polygon.every(([a,b],i)=>{
   const [c,d]=polygon[(i+1)%4]
   return (c-a)*(y-b)>=(d-b)*(x-a)
  })
 }
 function source(pt){
  const contains=level=>pt&&inside(...pt,level.ring)
  const automatic=mode.value==='auto'
  const chip=automatic&&contains(levels[0])&&tiles.find(t=>t.image&&inBox(pt,t.bounds))
  const detail=chip||towns.find(t=>t.image&&pt&&inBox(pt,t.bounds))||levels.findLast(level=>level.image&&contains(level))
  const ground=levels.findLast((level,i)=>generation?.active[i]&&contains(level))
  const s2=automatic&&satellite.find(s=>s.image&&pt&&inBox(pt,s.bounds))
  const middle=pt&&regional.image&&inBox(pt,terrainBounds)
  const base=middle?'NASA Terra · 2 Jul 2023 · 250 m':$('image').checked&&marble.naturalWidth?'NASA Blue Marble · coarse':'Imagery off'
  let caption=detail?credit(detail,automatic?'aerial':mode.value):s2?credit(s2):base
  if(viewer&&pt){
   const height=viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(...pt))
   caption+=' · '+(automatic?window.postSource?.(pt)||'Regional terrain':ground?'3DEP 2021–22 · '+ground.relief:'Regional terrain')
   if(Number.isFinite(height)&&(ground||automatic))caption+=' · ~'+Math.round(height)+' m ellipsoid'
  }
  const units=detail?.[automatic?'aerial':mode.value]
  const satSpacing=s2&&!s2.reduced&&s2.prefix.startsWith('s2/n-')?10:40
  const spacing=detail?.date?.length ? .86 : units ? parseFloat(units)*(units.endsWith('cm') ? .01 : 1) : s2?satSpacing:middle?250:0
  const pixel=viewer?1/footprint?.pixels:111200/scale
  const text=caption+(pixel<spacing*.99?' · magnified':'')+(coverImage&&contains(levels[0])?' · NLCD '+$('coverYear').value:'')+
   (!viewer&&satellite.some(s=>s.image)?' · '+sentinelIndex.claim.credit:'')
  if(s2&&!detail)badge.dataset.claim=sentinelIndex.claim.id
  else delete badge.dataset.claim
  if(badge.textContent!==text)badge.textContent=text
 }
 let pointer=null
 $('map').addEventListener('pointermove',e=>{
  const rect=$('map').getBoundingClientRect()
  pointer=e.target.closest('canvas')?[e.clientX-rect.x,e.clientY-rect.y]:null
  const pos=pointer||[W/2,H/2]
  if(!badge.hidden)source(viewer?pickGlobe(...pos):unproject(...pos))
 })
 $('map').addEventListener('pointerleave',()=>{pointer=null;requestMap()})
 // Use projected extents, independent of heading and of where the camera
 // center falls. For a pitched view, measure the longest projected edge.
 let footprint=null
 function visibleGround(){
  // A near corner can be behind the camera in an oblique view. Work in
  // geographic coordinates from ground picks instead of projecting it.
  const samples=[],corners=[]
  let mid
  for(const x of [0,W/2,W])for(const y of [0,H/2,H]){
   const p=pickGlobe(x,y)
   if(x===W/2&&y===H/2)mid=p
   if(x!==W/2&&y!==H/2)corners.push(p)
   if(p)samples.push(p)
  }
  if(!samples.length)return null
  const center=mid||samples[0]
  const x=pickGlobe(W/2+12,H/2)
  const metres=x&&mid?Math.hypot((x[0]-center[0])*111180*Math.cos(center[1]*Math.PI/180),(x[1]-center[1])*111180):0
  return {bounds:boundsOf(samples),center,mid,corners,scale:metres?12/metres:null,pixels:metres?12/metres:W/viewer.camera.positionCartographic.height}
 }
 function onScreen(xy,[l,b,r,t]){
  if(footprint){
   const {bounds,center,pixels}=footprint
   if(!intersects(bounds,[l,b,r,t]))return null
   return {size:Math.max((r-l)*75720,(t-b)*111180)*pixels,
    distance:Math.hypot((l+r-2*center[0])*.68,b+t-2*center[1])}
  }
  const pts=[[l,b],[r,b],[r,t],[l,t]].map(p=>xy(p))
  if(!pts.every(([x,y])=>Number.isFinite(x+y)))return null
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
  const bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
  if(!intersects(bounds,[0,0,W,H]))return null
  const size=Math.max(...pts.map(([x,y],i)=>Math.hypot(x-pts[(i+1)%4][0],y-pts[(i+1)%4][1])))
  return {size,distance:Math.hypot(bounds[0]+bounds[2]-W,bounds[1]+bounds[3]-H)}
 }
 function inspect(xy,area){
  const near=viewer?viewer.camera.positionCartographic.height<320000:scale>Math.max(390,base*2)
  const wantCity=!!(near&&area&&area.size>95)
  const interior=wantCity&&(viewer?footprint?.corners:[unproject(0,0),unproject(W,0),unproject(W,H),unproject(0,H)])
   ?.every(p=>p&&inside(...p,outer))
  const wantRegional=!!(near&&!interior&&onScreen(xy,terrainBounds))
  const visibleTiles=wantCity&&area.size>2400?chips.map(level=>({level,view:onScreen(xy,level.bounds)}))
   .filter(({view})=>view&&view.size>Math.max(300,.45*W,.45*H)).sort((a,b)=>a.view.distance-b.view.distance)
   .slice(0,9).map(({level})=>level).sort((a,b)=>a.prefix.localeCompare(b.prefix)):[]
  const next=near?towns.filter(t=>onScreen(xy,t.bounds)?.size>85):[]
  // The buffered imagery crosses the western and eastern DEM boundaries.
  const sat=satelliteView(xy,near&&!interior)
  const key=[wantRegional,wantCity,...visibleTiles.map(t=>t.prefix),...next.map(t=>t.prefix),...sat.map(t=>t.prefix)].join(',')
  if(key===signature)return near
  clearImages(all.filter(level=>!level.s2||sat.includes(level)))
  all.splice(1,satellite.length,...sat)
  satellite=sat
  signature=key
  mid=wantRegional;local=wantCity;tiles=visibleTiles;nearby=next
  // Invalidate before the debounce to prevent a late request from a former
  // camera from replacing the visible parent during continued movement.
  ++sequence
  clearTimeout(timer)
  if(!mid&&!local)update(true)
  else{
   info.textContent='Loading best available detail…'
   timer=setTimeout(()=>update(true),110)
  }
  return near
 }
 function marks(xy,label,boxes,visibleLabel){
  if(viewer)scaleBar(footprint?.scale)
  // The inspection layer sampled this frame's ground footprint before drawing.
  // A replacement terrain provider can briefly leave every ray without a
  // surface. Retain the last valid selection until the new mesh is ready.
  if(viewer&&!footprint&&!viewer.scene.globe.tilesLoaded)return
  const area=hasPilot&&onScreen(xy,city)
  const automatic=mode.value==='auto'
  const near=automatic?inspect(xy,area):viewer?viewer.camera.positionCartographic.height<100000:scale>base*7
  if(near&&area&&!automatic&&mode.value&&!fine){
   if(onScreen(xy,box)?.size>180){
    fine=true
    queueMicrotask(()=>{if(fine)update(true)})
   }
  }
  badge.hidden=!near||(!automatic&&(!area||(!mode.value&&!coverImage)))
  if(!near)return
  if(!badge.hidden){
   const pos=pointer||[W/2,H/2]
   source(viewer?(pointer?pickGlobe(...pos):footprint?.mid):unproject(...pos))
  }
  if(!hasPilot)return
  const [x,y]=xy(place)
  if(!Number.isFinite(x+y)||x<0||x>W||y<0||y>H)return
  const rect=$('map').getBoundingClientRect()
  for(const el of [$('card'),$('legend'),badge,$('mode').parentElement]){
   if(!el.hidden){
    const r=el.getBoundingClientRect()
    boxes.push([r.left-rect.left,r.top-rect.top,r.right-rect.left,r.bottom-rect.top])
   }
  }
  if(!hits.some(h=>h.half)&&visibleLabel(place,x,y))label('Quincy',x,y,16)
 }
 function anchor(r){
  const near=viewer?viewer.camera.positionCartographic.height<45000:scale>base*12
  if(!near||r[1]!=='Campus'||!['City','Locality proxy'].includes(r[4]))return null
  if(r[0].startsWith('Quincy · '))return place
  return towns.some(t=>r[0].startsWith(t.name+' · '))?r[3]:null
 }
 function approximate(c,r,x,y,records,boxes){
  if(!anchor(r))return false
  const caption=r[0].split(' · ')[0]+' · '+records.length+(records.length===1?' campus':' campuses')+' · city only'
  c.font='600 12px "Segoe UI",sans-serif'
  const half=c.measureText(caption).width/2+9
  x=Math.min(W-half-6,Math.max(half+6,x))
  const legend=$('legend').getBoundingClientRect(),map=$('map').getBoundingClientRect()
  if(W<480){
   y=Math.max(y,104)
   if(y<146)x=Math.min(x,W-half-56)
  }
  if(x-half<legend.right-map.left&&y+14>legend.top-map.top)y=legend.top-map.top-17
  c.fillStyle='#091b29';c.strokeStyle=r===selected?'white':ink.digital;c.lineWidth=2
  c.beginPath();c.roundRect(x-half,y-12,half*2,24,4);c.fill();c.stroke()
  c.textAlign='center';c.fillStyle='white';c.fillText(caption,x,y+4)
  boxes.push([x-half,y-12,x+half,y+12])
  hits.push({x,y,records,radius:12,half})
  return true
 }
 const boundsFor=pt=>hasPilot&&pt&&inside(...pt,outer)?city:null
 return {draw,marks,attach,detach,sample,inside,box:city,terrainBounds,anchor,approximate,cover,
  photoAt:pt=>!viewer&&tiles.find(t=>t.image&&inBox(pt,t.bounds)),
  defaultView,autoZoom,boundsFor,townZoom,towns,viewBounds:()=>{
   footprint=viewer&&visibleGround()
   return viewer?footprint?.bounds:[...unproject(0,H),...unproject(W,0)]
  }}
})()
