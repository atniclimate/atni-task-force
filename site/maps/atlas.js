'use strict'
const {atlas, campusRows, campusYears, gridRows, parcels, areas, countySource, nlrSource}=window.mapRecords
const host=document.getElementById('atlas-view')
const root=host.attachShadow({mode:'open'})
const measureHeader=()=>host.style.setProperty('--header-size', document.querySelector('.site-header').offsetHeight+'px')
measureHeader()
new ResizeObserver(measureHeader).observe(document.querySelector('.site-header'))
const {state, rings, counties}=atlas
const rows=[...atlas.rows,...campusRows,...gridRows].sort((a,b)=>Number(b[1]==='Campus')-Number(a[1]==='Campus'))
const states={wa:'Washington',or:'Oregon',id:'Idaho'}
const colors={Operating:'#4de3bb',Construction:'#ffc45d',Approved:'#85bcff',Proposed:'#ff8f71',Lead:'#c5acee',Mapped:'#cad7de'}
const kinds=['Campus','Phase','Substation','Transmission','Gas corridor','Gas generation','Other generation','Storage']
const types=['Data centers','Expansion phases','Substations','Transmission','Gas corridors','Gas generation','Other generation','Storage']
const symbol=path=>`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="${path}"/></svg>`
const shapes=['M6 0 12 6 6 12 0 6Z','M6 0 12 6 6 12 0 6ZM6 2 10 6 6 10 2 6Z',
 'M1 1H11V11H1Z','M0 5H12V7H0Z','M0 5H3V7H0ZM5 5H8V7H5ZM10 5H12V7H10Z',
 'M6 1A5 5 0 1 0 6 11A5 5 0 1 0 6 1','M6 0 12 4 10 11 2 11 0 4Z','M6 0 12 11 0 11Z'].map(symbol)
const outgoing=symbol('M2 9 8 3H4V1H11V8H9V4L3 10Z')
const landColors={Tribal:'#ff39bd',State:'#66baff',Commercial:'#ffc252',Solar:'#b9e368'}
const landLabels={Tribal:'Tribal lands',State:'State-managed lands',Commercial:'Commercial parcels',Solar:'Solar arrays'}

const land=[...parcels,...areas.filter(a=>a.kind==='Solar'),...areas.filter(a=>a.kind==='Tribal')]
const commercial=land.findIndex(a=>a.kind==='Commercial')
const notes={wa:'Grant County commercial sample. BPA lines and stations cover selected facilities.',or:'Umatilla County commercial sample. Hillsboro records describe regional growth.',id:'Ada County commercial sample. BPA coverage is limited in Idaho.'}
const $=id=>root.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tag=(s)=>`<span class="tag"><i style="background:${colors[s]}"></i>${s}</span>`
const link=(url,title)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)} ${outgoing}</a>`
const options=a=>a.map(x=>'<option>'+esc(x)+'</option>').join('')
const isLine=r=>Array.isArray(r[3][0])
const parts=r=>r[1]==='Gas corridor'?r[3]:[r[3]]
const disk=location.protocol==='file:'
const nameOf=r=>r[17]||r[1]
const panelButton=(id,label)=>`<button data-tab="${id}">${label}</button>`
const swatch=k=>`<i class="swatch" style="--c:${landColors[k]}"></i>`
const areaToggle=k=>`<label class="item">${swatch(k)}${landLabels[k]}<input type="checkbox" data-overlay="${k}" ${['Tribal','Solar'].includes(k)?'checked':''}></label>`
root.innerHTML=`
<link rel="stylesheet" href="cesium/Widgets/widgets.css">
<link rel="stylesheet" href="atlas.css">
<header>
 <div class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M2 14 20 5 38 14 20 23Z" fill="#79edd2"/><path d="M2 21 20 30 38 21M2 28 20 37 38 28" stroke="currentColor" stroke-width="3" fill="none"/></svg>Northwest <b>Energy Atlas</b></div>
 <nav aria-label="Choose a state">${Object.keys(states).map(k=>`<a class="${k===state?'active':''}" href="${k==='wa'?'./':k+'.html'}"><span>${states[k]}</span><b>${k.toUpperCase()}</b></a>`).join('')}</nav>
 <a class="guide" href="credits.html" target="_blank" rel="noopener">Field guide ${outgoing}</a>
</header>
<div class="workspace">
<aside>
 <div class="summary"><h1>${states[state]}</h1><div id="count" aria-live="polite"></div></div>
 <div id="tabs">${panelButton('sites','Records')}${panelButton('layers','Layers')}${panelButton('areas','Land areas')}</div>
 <div id="sites" class="pane">
  <div class="filters">
   <input type="search" id="search" aria-label="Find records" placeholder="Search a place, operator or plant">
   <div class="pair"><select id="status" aria-label="Status"><option value="">All stages</option>${options(Object.keys(colors))}</select>
   <select id="type" aria-label="Type"><option value="">All types</option>${options(kinds)}</select></div>
   <div class="bar"><span id="nrecords"></span><button class="text" id="reset">Reset filters</button></div>
  </div>
  <div id="list" class="scroll"></div>
 </div>
 <div id="layers" class="pane scroll" hidden>
  <h3>Land & imagery</h3>
  <label class="item">Satellite imagery<input type="checkbox" id="image" checked></label>
  <label class="item">Counties<input type="checkbox" id="county" checked></label>
  ${Object.keys(landLabels).map(areaToggle).join('')}
  <button class="text" data-area="${commercial}">View ${esc(land[commercial].name.split(' · ')[0])} commercial sample</button>
  <label class="bar">Area opacity <input type="range" id="opacity" min="10" max="80" value="36"></label>
  <h3>Infrastructure</h3>
  <div class="bar"><button class="text" id="all">Show all</button><button class="text" id="only">Data centers only</button></div>
  ${kinds.map((k,i)=>`<label class="item"><span class="symbol">${shapes[i]}</span>${types[i]} <small>${rows.filter(r=>r[1]===k).length}</small><input type="checkbox" checked data-kind="${k}"></label>`).join('')}
  <p>Mapped means a GIS record with no confirmed operating stage. Leads are unverified. Select a record to see the basis for its stage.</p>
 </div>
 <div id="areas" hidden class="pane">
  <div class="filters"><input type="search" id="areaSearch" placeholder="Search names, counties or GEOIDs" aria-label="Search land areas">
  <p>${notes[state]} Select an area to show its layer and zoom.</p>
  <button class="text" data-area="${commercial}">Zoom to commercial parcels</button></div>
  <div id="areaList" class="scroll"></div>
 </div>
 <div class="note">Selected public records, including leads. Campus counts exclude phases. <a href="credits.html" target="_blank" rel="noopener">Coverage ${outgoing}</a></div>
</aside>
<section id="map" aria-label="Interactive energy map" tabindex="0">
 <canvas id="flat"></canvas><div id="earth" hidden></div><canvas id="marks"></canvas>
 <div class="tray top"><button id="mode">3D relief</button><button id="tribal" aria-pressed="true">${swatch('Tribal')} Tribal lands</button><button id="layersBtn">Layers</button></div>
 <div class="tray zoom"><button id="home" title="State view (Home)" aria-label="State view">${symbol('M0 5 6 0 12 5H11V12H1V5ZM3 5V10H9V5L6 2Z')}</button><button id="plus" aria-label="Zoom in">+</button><button id="minus" aria-label="Zoom out">−</button></div>
 <div id="tip" hidden></div>
 <div id="legend"><div id="stages">${Object.keys(colors).map(tag).join('')}</div><div id="overlayKey"></div></div>
 <div id="scale"></div><div id="msg"></div>
 <article id="card" hidden aria-live="polite"></article>
</section></div>
<footer>Proximity does not establish power supply, ownership, Tribal consent, consultation or impact. <span id="help">Scroll to zoom · drag to pan · double-click to zoom · Esc to close</span></footer>`
const checks=[...root.querySelectorAll('[data-kind]')]
const overlays=[...root.querySelectorAll('[data-overlay]')]
const enabled=k=>overlays.find(el=>el.dataset.overlay===k).checked
const check=k=>checks[kinds.indexOf(k)]
let visible=[], selected=null, focusArea=null, viewer=null, sat, globeLayer
function tab(id){
 for(const el of root.querySelectorAll('.pane')) el.hidden=el.id!==id
 for(const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed',b.dataset.tab===id)
}
for(const b of root.querySelectorAll('[data-tab]')) b.onclick=()=>tab(b.dataset.tab)
$('layersBtn').onclick=()=>{tab('layers');if(innerWidth<=800)$('layers').scrollIntoView({block:'nearest'})}
function button(r){
 const i=kinds.indexOf(r[1])
 return `<button class="result" data-id="${rows.indexOf(r)}"><span>${esc(r[0])}</span><small>${shapes[i]} ${esc(nameOf(r))} · ${tag(r[2])}</small></button>`
}
function areaButton(a){
 return `<button class="result" data-area="${land.indexOf(a)}"><span>${esc(a.name)}</span><small>${swatch(a.kind)}${landLabels[a.kind]}${a.geoid?' · '+a.geoid:''}</small></button>`
}
function areaList(){
 const q=$('areaSearch').value.toLowerCase().trim()
 const records=land.filter(a=>(a.name+' '+a.geoid+' '+landLabels[a.kind]).toLowerCase().includes(q))
 const buttons=records.sort((a,b)=>Number(b.kind==='Tribal')-Number(a.kind==='Tribal')||a.name.localeCompare(b.name)).map(areaButton)
 counties.forEach(([name,id],i)=>{
  if((name+' County '+id).toLowerCase().includes(q)) buttons.push(`<button class="result" data-county="${i}">${esc(name)} County <small>FIPS ${id}</small></button>`)
 })
 $('areaList').innerHTML=buttons.join('')||'<p>No matching areas</p>'
}
function closeCard(){
 selected=null;focusArea=null;$('card').hidden=true
 root.querySelector('#list .picked')?.classList.remove('picked')
 requestMap()
}
function card(html){
 $('tip').hidden=true
 $('card').hidden=false
 $('card').innerHTML='<button id="close" aria-label="Close">×</button>'+html
 $('card').scrollTop=0
 $('close').onclick=closeCard
 requestMap()
}
function show(r,nearby=[],locate=false){
 selected=r;focusArea=null
 const [name,kind,status,pos,precision,date,url,note,relation,key,value,unit,measure]=r
 const extra=kind==='Campus'?campusYears[key]:null
 const year=r[15]||extra?.[0]
 const age=year?`Since ${year} · ${year===2026?'opened in 2026':'about '+(2026-year)+' years in 2026'}`:status==='Operating'||status==='Mapped'?'Operating year unknown':'Operating age unconfirmed'
 const related=key?rows.filter(x=>x!==r&&key===x[9]):[]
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
 root.querySelector('#list .picked')?.classList.remove('picked')
 root.querySelector('#list [data-id="'+rows.indexOf(r)+'"]')?.classList.add('picked')
}
function showArea(a,locate=false){
 selected=null;focusArea=a
 const toggle=overlays.find(el=>el.dataset.overlay===a.kind)
 if(toggle&&!toggle.checked){toggle.checked=true;updateLand()}
 const units=a.eia?rows.filter(r=>r[16]===a.eia):[]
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
 if(d.id!==undefined)show(rows[d.id],[],!!ev.target.closest('#list'))
 if(d.area!==undefined)showArea(land[d.area],true)
 if(d.county!==undefined){
  const [name,id,start,end]=counties[d.county]
  $('county').checked=true;updateLand()
  selected=focusArea=null
  card(`<h2>${esc(name)} County</h2>County FIPS ${id}<p>Generalized outline for orientation. Commercial coverage is limited to selected counties.</p>${link(countySource,'County source')}`)
  fit(rings.slice(start,end).flat())
 }
})
function filter(){
 closeCard()
 const q=$('search').value.toLowerCase().trim()
 visible=rows.filter(r=>check(r[1]).checked&&(!$('status').value||$('status').value===r[2])&&
 (!$('type').value||$('type').value===r[1])&&
 [r[0],r[1],r[7],r[8],r[16],r[17]].join(' ').toLowerCase().includes(q))
 const count=kind=>visible.filter(r=>r[1]===kind).length
 const campus=count('Campus'),phase=count('Phase')
 $('count').textContent=campus+' campus record'+(campus===1?'':'s')+' · '+phase+' phase'+(phase===1?'':'s')
 $('nrecords').textContent=visible.length+' of '+rows.length+' records'
 $('list').innerHTML=visible.map(button).join('')||'<p>No matches. Try resetting filters.</p>'
 if(viewer)refreshLines()
 requestMap()
}
function reset(only=false){
 for(const el of checks)el.checked=!only||['Campus','Phase'].includes(el.dataset.kind)
 for(const id of ['search','status','type'])$(id).value=''
 filter()
}
$('search').oninput=filter;$('status').onchange=filter
$('type').onchange=()=>{if($('type').value)check($('type').value).checked=true;filter()}
for(const el of checks)el.onchange=()=>{$('type').value='';filter()}
$('areaSearch').oninput=areaList
$('only').onclick=()=>reset(true)
$('all').onclick=$('reset').onclick=()=>reset()
function updateLand(){
 $('tribal').setAttribute('aria-pressed',enabled('Tribal'))
 $('overlayKey').innerHTML=Object.keys(landLabels).filter(enabled).map(k=>swatch(k)+landLabels[k]).join(' ')
 if(focusArea&&!enabled(focusArea.kind))closeCard()
 if(viewer)refreshDrape()
 requestMap()
}
for(const el of [...overlays,$('county'),$('image')])el.onchange=updateLand
$('opacity').oninput=()=>{if(!viewer)requestMap()}
$('opacity').onchange=updateLand
$('tribal').onclick=()=>overlays[0].click()
tab('sites');areaList()
