'use strict'
const {countySource,nlrSource}=Object.values(window.atlasSets)[0]
const host=document.getElementById('atlas-view')
const root=host.attachShadow({mode:'open'})
const measureHeader=()=>host.style.setProperty('--header-size', document.querySelector('.site-header').offsetHeight+'px')
measureHeader()
new ResizeObserver(measureHeader).observe(document.querySelector('.site-header'))
const atlas=assembleRegion(window.atlasSets,communicationRows)
const {state,rings,counties,rows,areas,parcels,campusYears}=atlas
// Market pairs carry no coordinates. City features are individual source segments.
const hasWashington=Boolean(window.atlasSets.wa)
const network=window.networkWA
const markets=new Map(network?.markets)
function communicationRows(data){
 if(!data)return []
 const markets=new Map(data.markets)
 const links=data.links.map(([a,b,date,url])=>{
  const record=[markets.get(a)+' to '+markets.get(b),'Market link','Operating',null,'City pair only',date,url,
   'The operator announced activation. The exact date of service, cable route, bandwidth and customers are unknown. No campus connection is implied.']
  record.network={network_kind:'market_pair',operator:'Intermountain Infrastructure Group (IIG)',endpoint_ids:[a,b],
   route_precision:record[4],geometry_source:null,rights:'Operator announcement, facts only',stage:'Activation announced',
   event_date:date,in_service_date:null,claim_ids:['iig-'+a+'-'+b]}
  return record
 })
 const city=data.municipal
 const segments=city.segments.map(([id,status,installed,paths])=>{
  const record=['Seattle DOT · segment '+id,'Municipal fiber',status,paths,'Generalized corridor',city.edition.slice(0,10),city.source,
   'Selected municipal segment. The city does not guarantee accuracy or placement. Segments can overlap. A construction record alone cannot establish active service, a junction or a customer.']
  record.network={network_kind:'fiber_segment',operator:null,endpoint_ids:[],route_precision:record[4],
   geometry_source:city.credit,rights:city.terms,stage:status,event_date:null,in_service_date:null,
   installation:installed?.trim()||null,claim_ids:['sdot-'+record[5]+'-'+id]}
  return record
 })
 return [...links,...segments]
}
const states={nw:'WA + OR + ID',wa:'Washington',or:'Oregon',id:'Idaho'}
const colors={Operating:'#4de3bb',Construction:'#ffc45d',Approved:'#85bcff',Proposed:'#ff8f71',Lead:'#c5acee',Mapped:'#cad7de'}
const kinds=['Campus','Phase','Substation','Transmission','Gas corridor','Gas generation','Other generation','Storage']
const types=['Data centers','Expansion phases','Substations','Transmission','Gas corridors','Gas generation','Other generation','Storage']
const symbol=path=>`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="${path}"/></svg>`
const shapes=['M6 0 12 6 6 12 0 6Z','M6 0 12 6 6 12 0 6ZM6 2 10 6 6 10 2 6Z',
 'M1 1H11V11H1Z','M0 5H12V7H0Z','M0 5H3V7H0ZM5 5H8V7H5ZM10 5H12V7H10Z',
 'M6 1A5 5 0 1 0 6 11A5 5 0 1 0 6 1','M6 0 12 4 10 11 2 11 0 4Z','M6 0 12 11 0 11Z'].map(symbol)
const outgoing=symbol('M2 9 8 3H4V1H11V8H9V4L3 10Z')
const ink={power:'#ffcf50',water:'#c9f1ff',digital:'#50ffe5',habitat:'#ff7373',lot:'#e7ebef',case:'#081924'}
shapes[0]='<span class="digitalKey">'+symbol('M0 2H12V10H0ZM1.5 3.5H10.5V8.5H1.5Z')+'</span>'
for(const i of [2,3])shapes[i]='<span class="powerKey">'+shapes[i]+'</span>'
const landColors={Tribal:'#ff39bd',State:'#66baff',Commercial:'#bcc6d2',Solar:'#b9e368'}
const rowIndex=new Map(rows.map((r,i)=>[r,i]))
const landLabels={Tribal:'Tribal lands',State:'State-managed lands',Commercial:'Commercial land · merged',Solar:'Solar arrays'}

const land=[...parcels,...areas.filter(a=>a.kind==='Solar'),...areas.filter(a=>a.kind==='Tribal')]
const samples=land.filter(a=>a.kind==='Commercial')
if(!samples.length)delete landLabels.Commercial
const notes={wa:'Grant County commercial sample. BPA lines and stations cover selected facilities.',or:'Umatilla County commercial sample. Hillsboro records describe regional growth.',id:'Commercial lot coverage is unavailable in Idaho. BPA coverage is limited.'}
const $=id=>root.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tag=(s)=>`<span class="tag"><i style="background:${colors[s]}"></i>${s}</span>`
const link=(url,title)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)} ${outgoing}</a>`
const options=a=>a.map(x=>'<option>'+esc(x)+'</option>').join('')
const sampleButtons=samples.map(a=>'<button class="text" data-area="'+land.indexOf(a)+'">'+esc(a.name.split(' · ')[0])+' sample</button>').join('')
if(hasWashington){
 kinds.push('Study group','Study request')
 types.push('Study groups','Study requests')
 shapes.push(symbol('M6 1A5 5 0 1 0 6 11A5 5 0 1 0 6 1M6 2.5A3.5 3.5 0 1 0 6 9.5A3.5 3.5 0 1 0 6 2.5'),shapes[1])
}
const presets={
 'Whole system':kinds,
 'Data centers':['Campus','Phase'],
 Generation:['Gas generation','Other generation','Storage'],
 Transmission:['Transmission','Substation'],
 Communications:['Market link','Municipal fiber']
}
if(network){
 kinds.push(...presets.Communications)
 types.push('Fiber market pairs','Municipal fiber segments')
 shapes.push('<i class="market-symbol"></i>','<i class="fiber-symbol"></i>')
 Object.assign(colors,{Constructed:ink.digital,Planned:ink.digital})
}
const geometryType=r=>r.network?.network_kind==='market_pair'?'schematic':!r[3]?'unknown':
 !Array.isArray(r[3][0])?'point':Array.isArray(r[3][0][0])?'multiline':'line'
const isLine=r=>['line','multiline'].includes(geometryType(r))
const parts=r=>geometryType(r)==='multiline'?r[3]:geometryType(r)==='line'?[r[3]]:[]
const isMunicipal=r=>r.network?.network_kind==='fiber_segment'
const marketLink=r=>geometryType(r)==='schematic'&&r[1]==='Market link'&&r[3]===null
 &&r.network.endpoint_ids?.length===2&&r.network.endpoint_ids.every(id=>markets.has(id))
const disk=location.protocol==='file:'
const nameOf=r=>r[17]||r[1]
const panelButton=(id,label)=>`<button data-tab="${id}" aria-controls="${id}">${label}</button>`
const swatch=k=>`<i class="swatch" style="--c:${landColors[k]}"></i>`
const areaToggle=k=>`<label class="item">${swatch(k)}${landLabels[k]}<input type="checkbox" data-overlay="${k}" ${['Tribal','Solar'].includes(k)?'checked':''}></label>`
root.innerHTML=`
<link rel="stylesheet" href="cesium/Widgets/widgets.css">
<link rel="stylesheet" href="atlas.css">
${hasWashington?'<link rel="stylesheet" href="look.css">':''}
${hasWashington?'<link rel="stylesheet" href="places.css">':''}
<link rel="stylesheet" href="siting.css">
<header>
 <div class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M2 14 20 5 38 14 20 23Z" fill="#79edd2"/><path d="M2 21 20 30 38 21M2 28 20 37 38 28" stroke="currentColor" stroke-width="3" fill="none"/></svg>Northwest <b>Energy Atlas</b></div>
 <nav aria-label="Choose map">${Object.keys(states).map(k=>`<a data-state="${k}" aria-label="${states[k]}" class="${k===state?'active':''}" href="${k==='wa'?'./':k==='nw'?'./?region=nw':k+'.html'}"><span>${states[k]}</span><b>${k==='nw'?'All 3':k.toUpperCase()}</b></a>`).join('')}</nav>
 <a class="guide" href="credits.html" target="_blank" rel="noopener">Field guide ${outgoing}</a>
</header>
<div class="workspace">
<aside>
 ${hasWashington&&!network?'<strong class="coverageWarning" role="status">Washington communications records could not load.</strong>':''}
 <div class="summary"><h1>${states[state]}</h1><div id="count" aria-live="polite"></div></div>
 <details class="localViews" ${innerWidth>800 && innerHeight>=850?'open':''}>
  <summary>${hasWashington?'Places, imagery and land use':'Imagery and land use'}</summary>
  <div class="explore">
   <button id="detailTrip">${hasWashington?'Quincy · 60 cm':state==='or'?'Umatilla photo':'Kuna photo'}</button>
   <button id="ground">Ground level</button>
   <label><input type="checkbox" id="grid">Land-use grid</label>
  </div>
  <div id="placeControls"></div>
 </details>
 <div id="tabs">${panelButton('sites','Records')}${panelButton('layers','Layers')}${panelButton('areas','What is here?')}</div>
 <div id="sites" class="pane">
  <div class="filters">
   <label class="focus-control">Focus<select id="focus">${options(Object.keys(presets).filter(name=>network||name!=='Communications'))}<option disabled>Custom</option></select></label>
   <label id="fiber-date" class="focus-control" hidden>Fiber evidence by<input type="date" id="as-of" max="${network?.reviewed||''}"></label>
   <input type="search" id="search" aria-label="Find records" placeholder="Search a place, operator or plant">
   <div class="pair"><select id="status" aria-label="Status"><option value="">All stages</option>${options(Object.keys(colors))}</select>
   <select id="type" aria-label="Type"><option value="">All types</option>${options(kinds)}</select></div>
   <div class="bar"><span id="nrecords" aria-live="polite"></span><button class="text" id="reset">Reset filters</button></div>
  </div>
  <div id="list" class="scroll"></div>
 </div>
 <div id="layers" class="pane scroll" hidden>
  <div id="groundInfo"></div>
  <div id="towns"></div>
  <small>${network?'Quincy ground and fiber samples cover Washington only.':hasWashington?'Quincy ground samples cover Washington only. Fiber records could not load.':'Quincy imagery, annual cover and fiber records unavailable here.'} Elsewhere the regional image can appear blurred at street scale.</small>
  ${samples.some(a=>a.state==='or')?'<label class="item">Umatilla lots · near view<input id="lots" type="checkbox" checked></label>':''}
  <h3>Land & imagery</h3>
  <label class="item">Satellite imagery<input type="checkbox" id="image" checked></label>
  <label class="item">Counties<input type="checkbox" id="county" checked></label>
  ${Object.keys(landLabels).map(areaToggle).join('')}
  ${sampleButtons?'<div class="samples">'+sampleButtons+'</div>':''}
  <label class="bar">Area opacity <input type="range" id="opacity" min="10" max="80" value="36"></label>
  <h3>Infrastructure</h3>
  <div class="bar"><button class="text" id="all">Show all</button><button class="text" id="only">Data centers only</button></div>
  ${kinds.map((k,i)=>`<label class="item"><span class="symbol">${shapes[i]}</span>${types[i]} <small>${rows.filter(r=>r[1]===k).length}</small><input type="checkbox" checked data-kind="${k}"></label>`).join('')}
  <p>Mapped means a GIS record with no confirmed operating stage. Leads are unverified. Select a record to see the basis for its stage.</p>
 </div>
 <div id="areas" hidden class="pane">
  <div class="filters"><input type="search" id="areaSearch" placeholder="Place, lot, project, FIPS or GEOID" aria-label="Search land and evidence">
  <p>${notes[state]||'Commercial samples cover Grant and Umatilla counties only.'}${samples.length?' Merged areas cannot identify lots.':''}</p>
  <div class="bar"><button class="text" id="inspectCenter">Inspect map center</button>
  <select id="browse" aria-label="Search within">
   <option value="">All layers</option><option value="context">Projects and links</option>
   ${hasWashington?'<option value="models">3D features</option>':''}
   ${samples.some(a=>a.state==='or')?'<option value="lots">Lot outlines</option>':''}
   <option value="areas">Land areas</option>
  </select></div></div>
  <div id="areaList" class="scroll"></div>
 </div>
 <div class="note">Selected public records, including leads. Campus counts exclude phases. <a href="credits.html" target="_blank" rel="noopener">Coverage ${outgoing}</a></div>
</aside>
<section id="map" aria-label="Interactive energy map" tabindex="0">
 <canvas id="flat"></canvas><div id="earth" hidden></div><canvas id="marks"></canvas>
 <div class="tray top"><button id="mode">3D relief</button><button id="tribal" aria-pressed="true">${swatch('Tribal')} Tribal lands</button><button id="layersBtn">Layers</button></div>
 <div class="tray zoom"><button id="home" title="State view (Home)" aria-label="State view">${symbol('M0 5 6 0 12 5H11V12H1V5ZM3 5V10H9V5L6 2Z')}</button><button id="plus" aria-label="Zoom in">+</button><button id="minus" aria-label="Zoom out">−</button></div>
 <div id="tip" hidden></div>
 <button id="keyToggle" aria-expanded="false" aria-controls="legend">Legend</button>
 <div id="legend"><div id="systemsKey"></div><div id="stages"></div><div id="fiber-key"></div><div id="overlayKey"></div></div>
 <div id="scale"></div><div id="msg"></div>
 <button id="returnTrip" hidden>Back to selection</button>
 <article id="card" hidden aria-live="polite" tabindex="-1" aria-label="Map details"></article>
</section></div>
<footer>Proximity does not establish power supply, ownership, Tribal consent, consultation or impact. <span id="help">Scroll to zoom · drag to pan · double-click to zoom · Esc to close</span></footer>`
const checks=[...root.querySelectorAll('[data-kind]')]
const overlays=[...root.querySelectorAll('[data-overlay]')]
const enabled=k=>overlays.find(el=>el.dataset.overlay===k).checked
for(const panel of [$('map'),$('tabs').closest('aside')]){
 for(const [name,value] of Object.entries(ink))panel.style.setProperty('--'+name,value)
}
$('keyToggle').onclick=()=>{
 $('keyToggle').setAttribute('aria-expanded',$('keyToggle').getAttribute('aria-expanded')!=='true')
 requestMap()
}
const check=k=>checks[kinds.indexOf(k)]
let visible=[], selected=null, focusArea=null, viewer=null, sat, globeLayer
function tab(id){
 if(id==='areas')areaList()
 for(const el of root.querySelectorAll('.pane')) el.hidden=el.id!==id
 for(const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed',b.dataset.tab===id)
}
for(const b of root.querySelectorAll('[data-tab]')) b.onclick=()=>tab(b.dataset.tab)
$('layersBtn').onclick=()=>{tab('layers');if(innerWidth<=800)$('layers').scrollIntoView({block:'nearest'})}
function button(r){
 const i=kinds.indexOf(r[1])
 return `<button class="result" data-id="${rowIndex.get(r)}"><span>${esc(r[0])}</span><small>${state==='nw'?r.states.join('/').toUpperCase()+' · ':''}${shapes[i]} ${esc(nameOf(r))} · ${tag(r[2])}</small></button>`
}
function schematic(links){
 if(!links.length)return ''
 const node=id=>'<span class="market">'+esc(markets.get(id))+'</span>'
 const chain=links.map((r,i)=>{
  const [a,b]=r.network.endpoint_ids
  const start=links[i-1]?.network.endpoint_ids[1]===a?'':node(a)
  return start+'<button class="connection" data-id="'+rows.indexOf(r)+'" aria-label="'+esc(r[0])+' · activation announced '+r[5]+'" title="'+esc(r[0])+'"></button>'+node(b)
 }).join('')
 return '<div class="schematic"><strong>Market connections · schematic</strong><div class="chain">'+chain+'</div><small>Choose a link to read the operator’s notice. Cable paths and customers are unknown.</small></div>'
}
function showNetwork(r,others,locate){
 const info=r.network
 const city=isMunicipal(r)
 const source=city?'Seattle DOT snapshot':'Activation announcement'
 card(`<div class="eyebrow">${tag(r[2])} · ${r[1]}</div><h2>${esc(r[0])}</h2>
 <strong>${esc(info.stage)} · ${esc(info.route_precision)}</strong>
 <p>Operator · ${esc(info.operator||'Unknown')}<br>Operating age unknown</p>
 ${city?'<div class="meta">'+esc(info.geometry_source)+'<br>Installation · '+esc(info.installation||'Unknown')+'<br>'+esc(network.municipal.generalization)+'</div>':''}
 <p>${esc(r[7])}</p>
 <div class="links">${link(r[6],source)} · ${r[5]}<br>
 ${city?link(info.rights,'Seattle open data terms'):esc(info.rights)}<br>Checked ${network.reviewed} · ${esc(info.claim_ids[0])}</div>
 ${city?'<button id="locate">Zoom to segment</button>':''}
 ${others.length?'<h3>Overlapping records</h3><small>Map position only. No link implied.</small>'+others.map(button).join(''):''}`)
 if(city){
  $('locate').onclick=()=>zoomRecord(r)
  if(locate)zoomRecord(r)
 }
}
function areaButton(a){
 return `<button class="result" data-area="${land.indexOf(a)}"><span>${esc(a.name)}</span><small>${swatch(a.kind)}${landLabels[a.kind]}${a.geoid?' · '+a.geoid:''}</small></button>`
}
function areaList(){
 const q=$('areaSearch').value.toLowerCase().trim()
 const records=land.filter(a=>(a.name+' '+a.geoid+' '+landLabels[a.kind]).toLowerCase().includes(q))
 const buttons=records.sort((a,b)=>Number(b.kind==='Tribal')-Number(a.kind==='Tribal')||a.name.localeCompare(b.name)).map(areaButton)
 counties.forEach(([name,id],i)=>{
  const code=({'53':'WA','41':'OR','16':'ID'})[id.slice(0,2)]
  if((name+' County '+code+' '+id).toLowerCase().includes(q)) buttons.push(`<button class="result" data-county="${i}">${esc(name)} County · ${code} <small>FIPS ${id}</small></button>`)
 })
 const features=window.inspection?.results(q)||''
 $('areaList').innerHTML=features+(['','areas'].includes($('browse').value)?buttons.join(''):'')||'<p>No matches in this layer.</p>'
}
let opener
function closeCard(){
 const hadFocus=$('card').matches(':focus-within')
 window.inspection?.clear()
 selected=null;focusArea=null;$('card').hidden=true
 if(hadFocus)(opener?.isConnected?opener:$('map')).focus({preventScroll:true})
 markSelected()
 requestMap()
}
function markSelected(){
 for(const el of $('list').querySelectorAll('.picked'))el.classList.remove('picked')
 if(selected)for(const el of $('list').querySelectorAll('[data-id="'+rows.indexOf(selected)+'"]'))el.classList.add('picked')
}
function card(html,keepSelection=false){
 const current=$('map').getRootNode().activeElement
 if(!$('card').contains(current))opener=current?.matches('button,input,a,select')?current:$('map')
 if(!keepSelection)window.inspection?.clear()
 $('tip').hidden=true
 $('card').hidden=false
 $('card').className=''
 $('card').innerHTML='<button id="close" aria-label="Close">×</button>'+html
 $('card').scrollTop=0
 $('close').onclick=closeCard
 if(!keepSelection&&(selected||focusArea))window.inspection?.append(selected||focusArea)
 // A narrow results list is below the map. Bring the view and the new
 // sheet back together without moving the page during live search.
 if(innerWidth<=800&&$('map').getBoundingClientRect().top<0&&!current?.matches('input,select'))
  $('map').scrollIntoView({block:'start',behavior:'instant'})
 if(current&&($('card').contains(current)||!current.isConnected||current.matches('button:focus-visible')))
  $('card').focus({preventScroll:true})
 requestMap()
}
function show(r,nearby=[],locate=false){
 selected=r;focusArea=null
 markSelected()
 if(r.network)return showNetwork(r,nearby.filter(x=>x!==r),locate)
 const [name,kind,status,pos,precision,date,url,note,relation,key,value,unit,measure]=r
 const extra=kind==='Campus'?campusYears[key]:null
 const year=r[15]||extra?.[0]
 const age=year?`Since ${year} · ${year===2026?'opened in 2026':'about '+(2026-year)+' years in 2026'}`:status==='Operating'||status==='Mapped'?'Operating year unknown':'Operating age unconfirmed'
 const related=key?visible.filter(x=>x!==r&&key===x[9]):[]
 const shared=visible.filter(x=>x!==r&&!related.includes(x)&&!isLine(x)&&!isLine(r)&&String(x[3])===String(pos))
 const others=[...new Set([...nearby,...shared])].filter(x=>x!==r&&!related.includes(x))
 const arrays=r[16]?land.filter(a=>a.eia===r[16]):[]
 card(`<div class="eyebrow">${tag(status)} · ${kind}</div><h2>${esc(name)}</h2>
 <div class="meta">${esc(nameOf(r))} · ${esc(precision)}<br>${age}</div>
 ${relation?'<strong>'+esc(relation)+'</strong>':''}
 ${value!=null?`<div class="metric">${value.toLocaleString('en-US')} ${unit}<small>${esc(measure)}</small></div>`:''}
 <p>${esc(note)}</p>
 <div class="links">${link(url,'Source record')} · ${esc(date)}
 ${extra?'<br>'+link(extra[1],'Opening record')+' · '+esc(extra[2]):''}
 ${r[13]?'<br>'+link(r[13],'Decision')+' · '+esc(r[14]):''}</div>
 <button id="locate">Zoom to feature</button>
 ${related.length?'<h3>Same project</h3>'+related.map(button).join(''):''}
 ${others.length?'<h3>Overlapping markers</h3><small>Map position only. No link implied.</small>'+others.map(button).join(''):''}
 ${arrays.length?'<h3>Solar footprints</h3>'+arrays.map(areaButton).join(''):''}
 ${kind==='Campus'?'<p>'+link(nlrSource,'NLR grid research')+' · May 2026<br>Facilities may use shared or dedicated infrastructure. The national study does not identify this site’s utility.</p>':''}`)
 $('locate').onclick=()=>zoomRecord(r)
 if(locate)zoomRecord(r)
}
function showArea(a,locate=false){
 selected=null;focusArea=a
 markSelected()
 const toggle=overlays.find(el=>el.dataset.overlay===a.kind)
 if(toggle&&!toggle.checked){toggle.checked=true;if(a.kind==='Solar')$('focus').value='Custom';updateLand()}
 const units=a.eia?visible.filter(r=>r[16]===a.eia):[]
 card(`<div class="eyebrow">${swatch(a.kind)}${landLabels[a.kind]}</div><h2>${esc(a.name)}</h2>
 ${a.geoid?'<strong>GEOID '+a.geoid+' · '+(a.geoid.endsWith('T')?'Off-reservation trust land':'Reservation')+'</strong>':''}
 <p>${esc(a.note)}</p>${link(a.url,'Source record')} · ${esc(a.date)}
 ${a.codeUrl?'<br>'+link(a.codeUrl,'Class codes'):''}
 <p><button id="locate">Zoom to area</button></p>
 ${units.length?'<h3>EIA plant '+esc(a.eia)+'</h3>'+units.map(button).join(''):''}`)
 $('locate').onclick=()=>zoomArea(a)
 if(locate)zoomArea(a)
}
root.addEventListener('click',ev=>{
 const d=ev.target.closest('button')?.dataset
 if(!d)return
 if(d.id!==undefined)show(rows[d.id],[],!!ev.target.closest('#list,#areaList'))
 if(d.area!==undefined)showArea(land[d.area],true)
 if(d.county!==undefined){
  const [name,id,start,end]=counties[d.county]
  $('county').checked=true;updateLand()
  selected=focusArea=null
  markSelected()
  card(`<h2>${esc(name)} County</h2>County FIPS ${id}<p>Generalized outline for orientation. Commercial coverage is limited to selected counties.</p>${link(countySource,'County source')}`)
  fit(rings.slice(start,end).flat())
 }
})
function filter(){
 const q=$('search').value.toLowerCase().trim()
 const cutoff=$('as-of').value,focus=$('focus').value
 $('fiber-date').hidden=!network||(!cutoff&&focus!=='Communications'&&!presets.Communications.includes($('type').value))
 visible=rows.filter(r=>check(r[1]).checked&&(!$('status').value||$('status').value===r[2])&&
 (!$('type').value||$('type').value===r[1])&&
 (!r.network||!cutoff||r[5]<=cutoff)&&
 [r[0],r[1],r[7],r[8],r[16],r[17],r.network?.operator,r.network?.geometry_source,...r.states.map(k=>states[k])].join(' ').toLowerCase().includes(q))
 const count=kind=>visible.filter(r=>r[1]===kind).length
 const campus=count('Campus'),phase=count('Phase')
 $('count').textContent=campus+' campus record'+(campus===1?'':'s')+' · '+phase+' phase'+(phase===1?'':'s')
 const links=visible.filter(marketLink),segments=visible.filter(isMunicipal)
 const operating=links.filter(r=>r[2]==='Operating').length
 if(focus==='Communications'||(visible.length&&visible.every(r=>r.network))){
  $('count').textContent=operating+' reported link'+(operating===1?'':'s')+' · '+segments.length+' city segment'+(segments.length===1?'':'s')
 }else if(!campus&&!phase)$('count').textContent=visible.length+' matching records'
 $('nrecords').textContent=visible.length+' of '+rows.length+' records'
 const empty=!network&&focus==='Communications'?'No communications records in this state sample.':'No matches. Check the focus, date and filters.'
 const hint=segments.length?'<p class="fiber-hint">Zoom to Seattle or choose a segment to see generalized municipal fiber. Overlapping records can describe the same corridor.</p>':''
 const group=schematic(links)+links.map(button).join('')+hint+segments.map(button).join('')
 const records=visible.filter(r=>!r.network).map(button).join('')
 $('list').innerHTML=records+group||'<p>'+empty+' Try Reset filters.</p>'
 $('list').scrollTop=0
 $('systemsKey').innerHTML=[
  visible.some(r=>r[1]==='Campus'||r[1]==='Phase')?'<span class="digitalKey">'+shapes[0]+' Data centers</span>':'',
  visible.some(r=>r[1]==='Transmission'||r[1]==='Substation')?'<span class="powerKey">'+shapes[3]+' Power · '+shapes[2]+' station'+
   (visible.some(r=>r[1]==='Transmission'&&/^Schematic/.test(r[4]))?' · '+shapes[4]+' schematic':'')+'</span>':'',
  visible.some(r=>r[1]==='Gas corridor')?shapes[4]+' Gas':''
 ].filter(Boolean).join(' &ensp; ')
 $('stages').innerHTML=Object.keys(colors).filter(stage=>visible.some(r=>r[2]===stage&&!r.network)).map(tag).join('')
 $('fiber-key').innerHTML=['Constructed','Planned'].filter(k=>segments.some(r=>r[2]===k))
  .map(k=>'<i class="fiber-symbol '+k+'"></i> '+k+' fiber').join(' ')+
  (segments.length?'<span> · Seattle detail</span>':'')
 $('tip').hidden=true
 if(selected&&visible.includes(selected))show(selected)
 else if(selected)closeCard()
 if(focusArea&&enabled(focusArea.kind))showArea(focusArea)
 if(viewer)refreshLines()
 requestMap()
}
function applyFocus(name){
 $('focus').value=name
 $('type').value=''
 for(const el of checks)el.checked=presets[name].includes(el.dataset.kind)
 overlays.find(el=>el.dataset.overlay==='Solar').checked=presets[name].includes('Other generation')
 updateLand()
 filter()
}
function reset(only=false){
 for(const id of ['search','status','as-of'])$(id).value=''
 applyFocus(only?'Data centers':'Whole system')
}
$('focus').onchange=()=>applyFocus($('focus').value)
$('as-of').onchange=filter
$('search').oninput=filter;$('status').onchange=filter
$('type').onchange=()=>{if($('type').value)check($('type').value).checked=true;$('focus').value='Custom';filter()}
for(const el of checks)el.onchange=()=>{$('focus').value='Custom';$('type').value='';filter()}
$('areaSearch').oninput=areaList
$('only').onclick=()=>applyFocus('Data centers')
$('all').onclick=()=>applyFocus('Whole system')
$('reset').onclick=()=>reset()
function updateLand(){
 $('tribal').setAttribute('aria-pressed',enabled('Tribal'))
 $('overlayKey').innerHTML=Object.keys(landLabels).filter(enabled).map(k=>swatch(k)+landLabels[k]).join(' ')
 if(focusArea&&!enabled(focusArea.kind))closeCard()
 if(viewer)refreshDrape()
 requestMap()
}
for(const el of [...overlays,$('county'),$('image')])el.onchange=updateLand
overlays.find(el=>el.dataset.overlay==='Solar').onchange=()=>{$('focus').value='Custom';updateLand();filter()}
$('opacity').oninput=()=>{if(!viewer)requestMap()}
$('opacity').onchange=updateLand
$('tribal').onclick=()=>overlays[0].click()
tab('sites');areaList()
