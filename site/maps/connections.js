'use strict'
// Shared metadata for the plan, globe and the documentary graph. Never snap
// utility endpoints to map positions or infer an edge from co-location.
window.connections=(()=>{
 const reuse='wa:water:quincy',campus='wa:campus:quincy'
 const cycle=symbol('M0 4L3 0L6 4H4V11H2V4ZM6 8L9 12L12 8H10V1H8V8Z')
 const sewer=symbol('M0 1H12V3H0ZM0 5H12V7H0ZM0 9H12V11H0Z')
 const rain=symbol('M0 4L3 2L9 4L12 2V4L9 6L3 4L0 6ZM0 9L3 7L9 9L12 7V9L9 11L3 9L0 11Z')
 const facts='Public facts and source links only'
 const sources=window.sitingSources||{}
 const epa=sources.epa||'credits.html#cooling'
 const limit='The pipe route, individual buildings, current flows and any service to MWH08 remain unknown.'
 const utility={key:reuse,aliases:[],state:'wa',name:'City of Quincy · Water Reuse Utility',
  kind:'Water reuse',purpose:'Documented relationship without geometry',precision:'City and campus only',
  coverage:'Quincy case study',status:'Operation reported',date:'2026-07-06',source:epa,
  rights:facts,claim:'WA-Q-REUSE',limits:limit}
 const cooling={from:reuse,to:campus,role:'Treats and returns cooling water',date:'2021-06-30',
  evidence:epa,claim:'WA-Q-COOLING',status:'Reported operating since June 2021',limits:limit}
 const features=hasWashington?[utility]:[]
 const edges=[...(window.evidence?.edges||[]).filter(e=>state==='nw'||e.from.startsWith(state+':'))
  .map(e=>({...e,role:e.verb,evidence:e.source,limits:e.limit})),...(hasWashington?[cooling]:[])]
 function layer(r){
  const row=Array.isArray(r)
  const purpose=row?(marketLink(r)?'Schematic endpoints':isLine(r)?(/^Schematic/.test(r[4])?'Schematic corridor':'Generalized path'):r[1]==='Campus'?'Symbolic campus':'Point'):r.purpose||'Area'
  return {key:r.key,aliases:r.aliases||[],kind:row?r[1]:r.kind,purpose,
   precision:row?r[4]:r.precision||'Generalized area',coverage:r.coverage||r.county||r.states?.join(' / ')||r.state,
   status:row?r[2]:r.status||'Mapped',date:(row?r[5]:r.date)||'Unknown',
   source:row?r[6]:r.source||r.url,rights:r.network?.rights||r.rights||'See field guide for source terms',
   claim:r.network?.claim_ids[0]||r.claim||r.key,limits:r.limits||r.limit||r.note||(row?r[7]:'Display only')}
 }
 const button=(action,label)=>'<button data-trip="'+action+'">'+label+'</button>'
 function html(){
  return '<div class="eyebrow">Water reuse · Quincy</div><h2>Cooling water</h2>'+
   '<div class="reuse"><small>Relationship diagram · no route</small><b>City of Quincy</b>Water Reuse Utility'+
   '<span>'+cycle+' Treatment and return</span><b>Microsoft</b>Quincy campus</div>'+
   '<p>The City owns and operates the utility. It treats used cooling water and sends it back to Microsoft. The case study reports operation from June 30, 2021. Microsoft’s Quincy campus was connected by 2022.</p>'+
   '<p>'+limit+'</p>'+button('campus','Open Microsoft · city only')+
   '<p>'+link(epa,'World Bank case study on EPA')+' · Updated July 6, 2026</p><small>'+utility.claim+' · '+cooling.claim+' · '+facts+'</small>'
 }
 function choices(){
  return '<div class="systems">'+button('power','Power')+button('fiber','Communications')+button('water','Water')+'</div>'
 }
 function start(){
  $('layers').insertAdjacentHTML('afterbegin','<h3>Connections</h3>'+choices())
  $('returnTrip').onclick=back
  $('map').getRootNode().addEventListener('click',ev=>{
   const action=ev.target.closest('[data-trip]')?.dataset.trip
   if(!action)return
   if(action==='back')return back()
   const r=selected||focusArea||activeFeature()
   remember(r)
   if(action==='menu')return menu(r)
   if(action==='reuse')return openFeature(utility)
   if(action==='campus'){
    const record=rows.find(r=>r.key===campus)
    if(!visible.includes(record))reset()
    return show(record,[],true)
   }
   if(action==='drainage')return window.places?.visit('water')
   closeCard()
   window.places?.clear()
   for(const id of ['search','status','type','as-of'])$(id).value=''
   tab('sites')
   if(action==='water'){
    for(const el of checks)el.checked=false
    $('focus').value='Custom'
    filter()
    card('<h2>Water systems</h2>'+(hasWashington?
     '<p>Choose a documented relationship or inspect public water context. No pipe network is available.</p>'+
     '<div class="waterKey"><b>Quincy</b>'+button('reuse',cycle+' Cooling water reuse')+
     '<b>Puyallup</b>'+button('drainage','Water systems<br>'+shapes[5]+' Drinking water<br>'+sewer+' Sanitary sewer<br>'+rain+' Stormwater')+'</div>':
     '<p>No reviewed water layer for this state. Service is unknown.</p>'))
   }else{
    applyFocus(action==='power'?'Transmission':'Communications')
    const first=action==='power'?(visible.find(r=>r[0]==='South Tacoma-White River No 1')||visible.find(r=>r[1]==='Transmission'&&r[2]==='Mapped')):visible.find(isMunicipal)
    if(visible.includes(r))show(r,[],true)
    else if(first)show(first,[],true)
    else card('<h2>No reviewed routes</h2>Coverage is incomplete. Service is unknown.')
   }
  })
 }
 let prior
 function remember(r){
  if(prior)return
  const camera=viewer?.camera
  prior={r,cx,cy,scale,places:window.places?.save(),pane:['sites','areas','layers'].find(id=>!$(id).hidden),
   fields:['focus','search','type','status','as-of','areaSearch','browse'].map(id=>[$(id),$(id).value]),
   flags:[...checks,...overlays].map(el=>[el,el.checked]),scroll:$('card').scrollTop,
   expanded:$('card').querySelector('[data-expand]')?.getAttribute('aria-expanded')==='true',
   camera:camera&&{destination:camera.positionWC.clone(),orientation:{direction:camera.directionWC.clone(),up:camera.upWC.clone()}}}
  $('returnTrip').hidden=false
 }
 function clear(){prior=null;$('returnTrip').hidden=true}
 function back(){
  if(!prior)return
  const saved=prior,{r}=saved
  clear()
  closeCard()
  for(const [el,value] of saved.fields)el.value=value
  for(const [el,value] of saved.flags)el.checked=value
  window.places?.restore(saved.places)
  cx=saved.cx;cy=saved.cy;scale=saved.scale
  if(viewer&&saved.camera){viewer.camera.cancelFlight();viewer.camera.setView(saved.camera)}
  else if(viewer)globeFocus(cx,cy,scale)
  filter();updateLand();tab(saved.pane)
  if(Array.isArray(r))show(r)
  else if(land.includes(r))showArea(r)
  else if(r)openFeature(r)
  if(saved.expanded)$('card').querySelector('[data-expand]')?.click()
  $('card').scrollTop=saved.scroll
  const target=$('card').hidden?$('map'):$('card')
  target.focus({preventScroll:true})
  requestMap()
 }
 function menu(r){
  const m=layer(r)
  const related=window.evidence?.related(r)||[]
  const graph=edges.filter(e=>e.from===m.key||e.to===m.key)
  const linked=graph.filter(e=>e!==cooling).map(e=>{
   const other=window.evidence.features.find(f=>f.key===(m.key===e.from?e.to:e.from))
   return '<button class="result" data-feature="'+esc(other.key)+'">'+esc(other.name)+'<small>'+esc(e.status+' · '+e.date)+'</small></button>'
  }).join('')
  const line=Array.isArray(r)&&isLine(r)
  const market=Array.isArray(r)&&marketLink(r)
  const body='<div class="eyebrow">Connections · '+esc(m.precision)+'</div><h2>'+esc(r.name||r[0])+'</h2>'+
   (m.key===campus?button('reuse','Quincy · Cooling water'):'')+
   (market?schematic([r]):line?'<p>'+esc(m.purpose)+' · '+esc(m.limits)+'</p><p>Endpoints do not prove a junction, delivery or available capacity.</p>':'')+
   related.map(f=>'<button class="result" data-feature="'+esc(f.key)+'">'+esc(f.name)+'</button>').join('')+linked+
   (!graph.length&&!related.length&&!market&&!line?'<p>No reviewed utility relationship here. Nearby equipment and overlapping areas cannot identify a customer.</p>':'')+
   '<small>'+esc(m.status+' · '+m.date+' · '+m.claim)+'</small><p>'+link(m.source,'Source')+'</p>'+
   '<h3>Explore separate systems</h3>'+choices()+
   '<small>These samples are independent of this selection. No service territory or last mile is established.</small>'+
   (hasWashington?'<p>Grant PUD · reviewed December 12, 2026<br>'+link(sources.plan||'credits.html#cooling','Quincy transmission plan')+
    ' · Planned improvements, no alignment reproduced.<br>'+link(sources.fiber||'credits.html#cooling','Fiber program')+' · Availability cannot locate a cable. <small>WA-Q-PUD</small></p>':'')
  card(body,true)
  $('card').focus({preventScroll:true})
 }
 return {features,edges,layer,html,start,clear,back,remember,owns:f=>f===utility}
})()
