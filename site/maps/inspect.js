'use strict'
// Only source-backed links appear on the cards. Spatial matches have a separate list.
window.inspection=(()=>{
 const ui=$('map').getRootNode()
 const features=[...connections.features,...(window.places?.features||[]),...(window.evidence?.features||[]),...(window.structures?.features||[])]
  .filter(f=>state==='nw'||f.state===state)
 const byKey=new Map(features.map(f=>[f.key,f]))
 const models=new Set(window.structures?.features||[])
 const mapped=features.filter(f=>!models.has(f)&&!window.places?.owns(f)&&(f.point||f.polys?.length))
 const drawable=new Set(mapped)
 const index=pickIndex(features.filter(f=>drawable.has(f)||models.has(f)))
 let hovered=null
 function hoverLot(f){
  const lot=f?.kind==='Lot'?f:null
  if(hovered!==lot){hovered=lot;requestHover()}
 }
 const where=new Map(),keys=new Map()
 let active=null,limit=30
 for(const r of [...rows,...land])for(const k of [r.key,...r.aliases])keys.set(k,r)
 const center=([l,b,r,t])=>[(l+r)/2,(b+t)/2]
 const anchor=f=>f.point||(f.polys?.length?center(where.get(f)||boundsOf(f.polys.flat(2))):null)
 window.activeFeature=()=>active
 window.activePoint=()=>active?anchor(active):focusArea?center(focusArea.bounds):
  selected&&geometryType(selected)==='point'?window.quincy?.anchor(selected)||selected[3]:null
 function featureButton(f){
  return '<button class="result" data-feature="'+esc(f.key)+'"><span>'+esc(f.name)+'</span><small>'+
    esc(f.state.toUpperCase()+' · '+f.kind+' · '+(f.precision||'Precision unknown'))+'</small></button>'
 }
 function results(q){
  const scope=$('browse').value
  const group=f=>models.has(f)?'models':f.kind==='Lot'?'lots':'context'
  const found=features.filter(f=>(!scope||group(f)===scope)&&[f.name,f.kind,f.claim,f.county,f.key,f.status,f.description].join(' ').toLowerCase().includes(q))
  const items=found.slice(0,limit).map(featureButton)
  if(found.length>limit)items.push('<button class="more" data-more>Show more · '+found.length+' matches</button>')
  if(!scope&&q)items.push(...visible.filter(r=>r[0].toLowerCase().includes(q)).map(button))
  if(!window.evidence&&scope!=='areas')items.unshift('<p>Project evidence unavailable.</p>')
  if(scope==='lots'&&!window.umatillaDisplay)items.unshift('<p>Lot outlines unavailable.</p>')
  return items.join('')
 }
 function clear(){
  active=null
  hovered=null
  window.ground?.select(null)
 }
 function append(r){
  const action='<button data-trip="menu">Connections</button>'
  const city=r.key==='wa:campus:quincy'?'<p class="cityWarning">City only · No measured roof or cylinder is linked to this campus.</p><button data-trip="reuse">Cooling water</button>':''
  $('card').querySelector('h2').insertAdjacentHTML('afterend',city+action)
  const links=window.evidence?.related(r)||[]
  const statesLabel=r.states.join(' / ').toUpperCase()
  const body=(state==='nw'?'<div class="membership">Source views · '+statesLabel+'</div>':'')+
   (links.length?'<h3>Documented context</h3>'+links.map(featureButton).join(''):'')
  $('card').insertAdjacentHTML('beforeend',body)
 }
 function locate(f){
  const pt=anchor(f)
  if(!pt)return
  const bounds=where.get(f)
  const span=bounds?Math.max((bounds[2]-bounds[0])*aspect,bounds[3]-bounds[1]):0
  if(!bounds&&!models.has(f))return fit([pt])
  const k=Math.min(125000,Math.min(W,H)*.55/Math.max(.004,span))
  if(f.kind==='Lot'&&$('lots'))$('lots').checked=true
  if(viewer)globeFocus(...pt,k)
  else{
   ;[cx,cy]=pt;scale=k
   if(W>700)cx+=Math.min(165,W*.18)/(scale*aspect)
   else cy-=H*.105/scale
   requestMap()
  }
 }
 function lotCard(f){
  const town=quincy.towns.find(t=>t.name!=='Kuna'&&intersects(t.bounds,f.bounds))
  const photo=town?town.date:'Outside sample'
  const kind=f.code===200?'Unimproved commercial land':'Improved commercial property'
  return '<div class="lotHead"><b>Umatilla · '+esc(f.key.slice(-4))+' · Class '+f.code+'</b>'+
   '<div>'+kind+' · generalized</div></div>'+
   '<div class="dates"><span>Photo <b>'+photo+'</b></span><span>Layer edit <b>12 Dec 2026</b></span></div>'+
   '<div class="lotActions"><button data-expand aria-expanded="false" aria-controls="lotProof">Evidence</button>'+
   '<button data-near>Grid</button><button data-trip="menu">Connections</button></div>'+
   '<div id="lotProof" hidden><p>'+ (town?'The USDA NAIP photo records one day in 2022. Its date applies only inside the photo window when shown. ':'')+
   'The county edit dates the whole layer. This lot’s effective date is unknown. The class describes highest and best use. Vehicles cannot establish current activity, and an outline cannot establish property rights.</p>'+
   '<button id="locate">Zoom to lot</button>'+evidence.html(f)+'</div>'
 }
 window.openFeature=(f,zoom=false)=>{
  if(!f)return
  window.places?.remember(f)
  selected=focusArea=null
  markSelected()
  const place=window.places?.owns(f),lot=f.kind==='Lot'
  const module=place?places:connections.owns(f)?connections:f.kind==='Cell'?window.ground:models.has(f)?window.structures:window.evidence
  card(lot?lotCard(f):module.html(f,zoom))
  active=f
  if(place||connections.owns(f))return
  if(lot){
   $('card').className='lotCard'
   const toggle=$('card').querySelector('[data-expand]')
   toggle.onclick=()=>{
    const open=$('lotProof').hidden
    $('lotProof').hidden=!open
    toggle.setAttribute('aria-expanded',open)
    toggle.textContent=open?'Summary':'Evidence'
    $('card').scrollTop=0
   }
  }else if(models.has(f)){
   const lookButton=$('card').querySelector('[data-look]')
   lookButton.onclick=()=>window.look.open(f,lookButton)
  }else if(f.kind!=='Cell')$('card').querySelector('h2').insertAdjacentHTML('afterend','<button data-trip="menu">Connections</button>')
  const pt=anchor(f)
  if(f.kind==='Cell')ground.select(f)
  else if(pt){
   if(!lot)$('card').insertAdjacentHTML('beforeend','<button id="locate">Zoom to '+esc(f.kind.toLowerCase())+'</button><button data-near>Ground level</button>')
   $('locate').onclick=()=>locate(f)
   if(zoom)locate(f)
  }
  requestMap()
 }
 function overlap(areas,items){
  const matches=items.filter(f=>f!==active).map(featureButton).concat(areas.filter(a=>a!==focusArea).map(areaButton))
  const lots=items.filter(f=>f.kind==='Lot'&&f!==active)
  const hint=lots.length===1?' · sample '+esc(lots[0].key.slice(-4)):''
  if(matches.length)($('card').querySelector('.lotActions')||$('close')).insertAdjacentHTML('afterend',
   '<details open class="choices"><summary>Also here · '+matches.length+hint+'</summary><small>Near an edge, either outline may match. Overlap alone establishes no relationship.</small>'+matches.join('')+'</details>')
 }
 // Test geographic coordinates as doubles. Boundary hits include every shared
 // edge, including a hole boundary. Never treat disjoint shells as one ring.
 function contains(polys,[x,y]){
  return polys.some(poly=>{
   let inside=false
   for(const ring of poly){
    let [a,b]=ring.at(-1)
    for(const [c,d] of ring){
     const dx=c-a,dy=d-b
     if(Math.abs((x-a)*dy-(y-b)*dx)<=1e-10*Math.hypot(dx,dy)&&
       x>=Math.min(a,c)-1e-10&&x<=Math.max(a,c)+1e-10&&y>=Math.min(b,d)-1e-10&&y<=Math.max(b,d)+1e-10)return true
     if((b>y)!==(d>y)&&x<a+(y-b)*dx/dy)inside=!inside
     a=c;b=d
    }
   }
   return inside
  })
 }
 const local=()=>viewer?viewer.camera.positionCartographic.height<35000:scale>2600
 // Exact hits take priority. A physical click can fall either side of a
 // shared edge after pixel rounding. Offer adjacent outlines separately.
 function nearEdge(f,x,y,xy,tol){
  return f.polys.some(poly=>poly.some(ring=>{
   let [a,b]=xy(ring.at(-1))
   for(const p of ring){
    const [u,v]=xy(p),dx=u-a,dy=v-b
    const k=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
    if(Math.hypot(x-a-k*dx,y-b-k*dy)<=tol)return true
    a=u;b=v
   }
   return false
  }))
 }
 function at(pt,x,y,tol=0){
  const items=new Set()
  const cell=window.ground?.at(pt)
  if(cell)items.add(cell)
  if(local()){
   const model=viewer&&window.structures?.pick?.(x,y)
   if(model)items.add(model)
   const xy=viewer?projectGlobe:project
   for(const f of index.at(pt)){
    if(f.kind==='Lot'&&!$('lots')?.checked)continue
    if(f.polys?.length){
     const box=where.get(f)
     if((!box||intersects(box,[...pt,...pt]))&&contains(f.polys,pt))items.add(f)
    }else if(f.point){
     const [u,v]=xy(f.point)
     if(Math.hypot(x-u,y-v)<9)items.add(f)
    }
   }
   if(tol&&$('lots')?.checked&&[...items].some(f=>f.kind==='Lot')){
    const projectBack=viewer?pickGlobe:unproject
    const corners=[[x-tol,y-tol],[x+tol,y+tol],[x-tol,y+tol],[x+tol,y-tol]].map(p=>projectBack(...p)).filter(Boolean)
    for(const f of index.inView(boundsOf([pt,...corners]))){
     if(f.kind==='Lot'&&!items.has(f)&&nearEdge(f,x,y,xy,tol))items.add(f)
    }
   }
  }
  return [...items,...(window.places?.at(pt,x,y)||[])]
 }
 function draw(c,xy,view=quincy.viewBounds()){
  const legend=$('inspectionKey')
  const near=local()&&view
  const candidates=near?index.inView(view):[]
  const lots=near&&$('lots')?.checked&&candidates.some(f=>f.kind==='Lot')
  const roofs=near&&hasWashington&&[...models].some(f=>intersects([...f.point,...f.point],view))
  const summary=[lots?'Gray lots · white selection · dashed hover':'',roofs?'Unlinked models · lavender roof, peach cylinders':''].filter(Boolean).join(' · ')
  if(legend.textContent!==summary)legend.textContent=summary
  if(!near)return
  c.save()
  const rank=f=>f===active?2:f===hovered?1:0
  for(const f of candidates.filter(f=>drawable.has(f)).sort((a,b)=>rank(a)-rank(b))){
   if(f.kind==='Lot'&&!lots)continue
   const box=where.get(f)
   if(box&&view&&!intersects(box,view))continue
   const chosen=f===active
   const over=f===hovered&&!chosen
   c.lineWidth=chosen?3:over?2.5:1.25
   c.strokeStyle=chosen?'#fff':over?'#ffbd91':ink.lot
   c.fillStyle=chosen?'#ffffff12':over?'#ffa57433':'#d9e4ee0a'
   if(box){
    for(const poly of f.polys){
     c.beginPath()
     for(const ring of poly){
      const pts=ring.map(xy)
      if(pts.some(([x,y])=>!Number.isFinite(x+y)))continue
      c.moveTo(...pts[0])
      for(const p of pts)c.lineTo(...p)
      c.closePath()
     }
     c.fill('evenodd')
     c.save();c.strokeStyle=ink.case;c.lineWidth+=chosen||over?3:1.5;c.stroke();c.restore()
     c.save();if(over)c.setLineDash([7,4]);c.stroke();c.restore()
    }
   }else{
    const [x,y]=xy(f.point)
    if(!isFinite(x+y))continue
    c.beginPath();c.arc(x,y,7,0,2*Math.PI);c.stroke()
   }
  }
  c.restore()
 }
 function goRecord(r){
  if(Array.isArray(r)){
   if(!visible.includes(r))reset()
   show(r,[],true)
  }else if(r)showArea(r,true)
 }
 function belongs(point,dest){
  const prefix={wa:'53',or:'41',id:'16'}[dest]
  return counties.some(([,id,i,j])=>id.startsWith(prefix)&&
    rings.slice(i,j).some(ring=>contains([[ring]],point)))
 }
 function navigate(ev){
  const link=ev.target.closest('nav a[data-state]')
  if(!link||ev.ctrlKey||ev.metaKey||ev.shiftKey)return
  if(link.dataset.state===state){ev.preventDefault();return}
  // URL fragments stay local, including any search text. No storage or telemetry.
  const p=new URLSearchParams()
  const dest=link.dataset.state
  const r=selected||focusArea||active
  if(r&&(dest==='nw'||(r.kind==='Cell'?belongs(r.point,dest):r.state===dest||r.states?.includes(dest))))
   p.set('pick',r.aliases?.find(k=>k.startsWith(dest+':'))||r.key)
  for(const id of ['focus','search','areaSearch','status','type','opacity','as-of','detail','coverYear'])if($(id))p.set(id,$(id).value)
  if($('focus').value==='Custom')p.set('kinds',checks.filter(el=>el.checked).map(el=>el.dataset.kind).join(','))
  p.set('layers',overlays.filter(el=>el.checked).map(el=>el.dataset.overlay).join(','))
  for(const id of ['image','county','cover','lots'])if($(id))p.set(id,Number($(id).checked))
  if(viewer)p.set('mode','3d')
  ev.preventDefault()
  const url=new URL(link.href)
  url.hash=p.toString()
  location.assign(url.href)
 }
 function restore(){
  const p=new URLSearchParams(location.hash.slice(1))
  if(!p.has('focus'))return
  for(const id of ['focus','search','areaSearch','status','type','opacity','as-of','detail','coverYear']){
   const el=$(id),value=p.get(id)
   if(el&&value!==null&&(!el.options||[...el.options].some(o=>o.value===value)))el.value=value
  }
  const mode=$('focus').value
  const use=presets[mode]||p.get('kinds')?.split(',')||kinds
  for(const el of checks)el.checked=use.includes(el.dataset.kind)
  if(p.has('layers'))for(const el of overlays)el.checked=p.get('layers').split(',').includes(el.dataset.overlay)
  for(const id of ['image','county','cover','lots'])if($(id)&&p.has(id))$(id).checked=p.get(id)==='1'
  // Oregon and Idaho have local windows but no Quincy comparison controls.
  if(!hasWashington){$('detail').value='auto';$('cover').checked=false}
  filter();updateLand();areaList()
  if($('coverYear'))$('coverYear').dispatchEvent(new Event('change'))
  if($('detail')&&$('detail').value!=='auto')$('detail').dispatchEvent(new Event('change'))
  const key=p.get('pick')
  if(keys.has(key))goRecord(keys.get(key))
  else if(byKey.has(key))openFeature(byKey.get(key),true)
  else if(window.places?.get(key))openFeature(places.get(key),true)
  else if(key?.startsWith('albers:')){
   const cell=ground.cellFromKey?.(key)
   if(cell&&(state==='nw'||belongs(cell.point,state))){ground.enter(cell.point);openFeature(cell)}
  }
  if(p.get('mode')==='3d'&&!disk)$('mode').click()
 }
 function start(){
  const legend=document.createElement('div')
  legend.id='inspectionKey'
  $('legend').append(legend)
  if($('lots'))$('lots').onchange=requestMap
  if(quincy.towns.length){
   $('towns').innerHTML='<h3>Aerial windows</h3>'+quincy.towns.map(t=>'<button class="text" data-town="'+t.name+'">'+t.name+'</button>').join('')
  }
  $('browse').onchange=()=>{limit=30;areaList()}
  for(const f of mapped)if(f.polys?.length)where.set(f,f.bounds||boundsOf(f.polys.flat(2)))
  $('areaSearch').oninput=()=>{limit=30;areaList()}
  $('inspectCenter').onclick=()=>{
   pick(W/2,H/2)
   if($('card').hidden)card('<h2>Map center</h2>No visible matches. Coverage is limited. Try the grid or a closer scale.')
  }
  $('detailTrip').onclick=()=>{
   if(ground.active)ground.exit()
   closeCard()
   tab('layers')
   if(hasWashington)quincy.autoZoom(true)
   else quincy.townZoom(quincy.towns[0].name)
  }
  ui.addEventListener('click',ev=>{
   navigate(ev)
   const d=ev.target.closest('button')?.dataset
   if(!d)return
   if(d.town){closeCard();quincy.townZoom(d.town)}
   if(d.feature)openFeature(byKey.get(d.feature)||window.places?.get(d.feature)||ground.cellFromKey?.(d.feature),!!ev.target.closest('#areaList')||byKey.get(d.feature)?.kind==='Lot')
   if(d.recordKey)goRecord(keys.get(d.recordKey))
   if(d.near!==undefined&&active)ground.enter(anchor(active))
   if(d.more!==undefined){limit+=50;areaList()}
  })
  areaList()
  connections.start()
  window.places?.start()
  restore()
 }
 return {start,results,at,draw,overlap,append,clear,contains,hoverLot}
})()
