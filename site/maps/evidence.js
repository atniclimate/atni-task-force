'use strict'
// Only documented edges. A location, shared agent or matching name never creates one.
window.evidence=(()=>{
 const features=[], edges=[], byKey=new Map(), records=new Map()
 const library=window.evidenceSources
 if(library?.tier!=='T0')throw Error('Expected public evidence sources')
 const source=key=>library.sources[key]
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const rights='Public facts and source links only. Plans and exhibits remain with their publishers.'
 function add(key,county,name,kind,claim,status,ref,description,limit,extra={}){
  const state=key.slice(0,2),s=source(ref)
  const f={key,state,county,name,kind,claim,status,description,limit,ref,source:s.url,date:s.date,
   effective:null,rights,polys:[],point:null,purpose:'Public project context',
   precision:kind==='Organization'?'No mapped location':'Locality only',...extra}
  if(byKey.has(key))throw Error('Duplicate evidence key')
  byKey.set(key,f)
  features.push(f)
  return f
 }
 function connect(claim,from,verb,to,ref,effective,status,limit){
  if(!byKey.has(from)||!byKey.has(to))throw Error('Unknown evidence endpoint')
  const s=source(ref)
  edges.push({claim,from,verb,to,ref,source:s.url,date:s.date,effective,status,limit,rights})
 }
 function record(key,f,label){
  if(!records.has(key))records.set(key,[])
  records.get(key).push(f)
  if(!f.record)Object.assign(f,{record:key,recordName:label})
 }
 const campus=(id,f,label)=>record(f.state+':campus:'+id,f,label)
 // The case describes expansion land at a named campus. Only city context is cleared.
 const kuna=add('id:plan:kuna','Ada','Kuna · Meta expansion','Plan','KUNA-DR','Design approved','kuna-order',
  'Kuna approved case 25-24-DR for an expansion north of the existing campus. The city record distinguishes this work from the original plan.',
  'The campus announcement does not confirm completion of the expansion.',{effective:'2025-07-22 hearing · decision in August packet'})
 const north=add('id:land:kuna-north','Ada','Kuna · north lot in the expansion plan','Plan land','KUNA-NORTH','Proposed use','kuna-plan',
  'The city describes 40 acres in the M-1 light industrial zone. The proposal adds two structures to the data center campus.',
  'Zoning is separate from assessor class and observed use. Both are unknown here. No title, survey, tax lot match or precise location is shown.',
  {precision:'City only · lot outline unavailable',purpose:'Land in plan 25-24-DR',effective:'2025-07-22 staff review'})
 const base=add('id:project:kuna','Ada','Kuna · Meta campus','Campus evidence','KUNA-OPEN','Operating','kuna-open',
  'Meta announced that the Kuna campus was online.','Opening is campus-wide evidence only. Building dates and metered demand remain unknown.',{effective:'Reported 2026-09-03'})
 campus('meta',base,'Kuna · Meta')
 campus('meta',kuna,'Kuna · Meta')
 const meta=add('id:org:meta','Ada','Meta Platforms, Inc.','Organization','KUNA-PARENT','Parent reported','parent',
  'The utility identifies Meta Platforms as the corporate parent of Brisbie.','The filing does not describe any intervening entities or a title history.')
 const brisbie=add('id:org:brisbie','Ada','Brisbie, LLC','Organization','KUNA-CUSTOMER','Contract customer','brisbie',
  'The Idaho regulator identifies Brisbie as the owner of the Kuna-area data center in its 2023 notice.',
  'This identifies the facility at the notice date. It does not establish land ownership or current title.')
 const power=add('id:org:power','Ada','Idaho Power Company','Organization','KUNA-RETAIL','Approved service','power',
  'The Idaho commission approved the special contract with Brisbie subject to modifications.','No metered load is reported here.')
 const solar=add('id:org:pvs2','Ada','PVS 2, LLC · solar agreement','Organization','KUNA-SOLAR','Approved purchase','solar',
  'The agreement requires the seller to build, own and operate a solar facility rated at 125 MW AC.',
  'This is a contract specification. See the separate EIA operating record below. Actual deliveries and hourly match remain unknown.')
 const generator=add('id:unit:pvs2','Ada','Pleasant Valley Solar 2 · generator PVS2','Generator evidence','PVS2-UNIT','Operating','pvs-operating',
  'The October inventory lists this solar generator at plant 68487 with 125 MW of nameplate capacity and an April 2026 operating date.',
  'Nameplate capacity cannot establish output or the amount delivered to a customer.',
  {precision:'EIA plant point on linked map',effective:'October 2026 inventory'})
 record('id:generator:68487:PVS2',generator,'Pleasant Valley Solar 2 Project / PVS2')
 connect('PVS2-OPERATOR',solar.key,'is the listed operating company for',generator.key,'pvs-operator','April 2026 addition','EIA operating company',
  'Entity 66852, plant 68487, unit PVS2. Table 6.3 reports net summer capacity. The separate October inventory identifies the same operator and unit.')
 connect('KUNA-FILING',north.key,'is the additional land in',kuna.key,'kuna-plan','2025-07-22 review','Proposed','The city packet describes the tract. No assessor geometry is joined.')
 connect('KUNA-SCOPE',kuna.key,'would expand',base.key,'kuna-plan','2025-07-22 review','Plan scope','See the Meta reference on page 63. Work on this phase is unverified.')
 connect('KUNA-FACILITY',brisbie.key,'was named as facility owner for',base.key,'brisbie','2023-05-12 notice','Owner reported','Facility only. See also the utility filing on the Brisbie card for the parent link.')
 connect('KUNA-OPERATIONS',meta.key,'reported operations at',base.key,'kuna-open','2026-09-03 announcement','Operating','No individual phase date or consumption figure.')
 connect('KUNA-SUB',brisbie.key,'is a wholly owned subsidiary of',meta.key,'parent','2024 reporting period','Issuer disclosure','Directness, changes after the filing and any higher parent are unverified.')
 connect('KUNA-GUARANTY',meta.key,'provided a parent guaranty for',brisbie.key,'solar','By 2024-05-28','Regulator finding','Applies to the purchase arrangement, see page 3.')
 connect('KUNA-SERVICE',power.key,'has approved retail service terms with',brisbie.key,'power','Approved 2023-05-11','Approved with changes','The decision alone cannot establish connection or measured use.')
 connect('KUNA-PPA',solar.key,'contracted to sell solar output to',power.key,'solar','Approved 2024-05-28','Purchase approved','Delivery depends on project performance. No dedicated cable is claimed.')
 connect('KUNA-PPA-AMEND',solar.key,'amended the purchase schedule with',power.key,'solar-change','Approved 2024-09-13','Amendment approved','Scheduled operation is distinct from actual output.')
 connect('KUNA-ATTRIBUTES',solar.key,'has a purchase agreement naming as beneficiary',brisbie.key,'solar','Approved 2024-05-28','Energy and attributes','See pages 1–3. Annual renewable accounting does not trace individual electrons.')

 const malaga=add('wa:plan:malaga','Chelan','Malaga · Microsoft service terms','Plan','MALAGA-DEMAND','Agreement summary','malaga',
  'The utility described a maximum authorized demand of 288 MW. Commissioners subsequently approved service terms.',
  'A ceiling cannot establish consumption, commissioning or a generation source.',{effective:'Terms summarized June 2025'})
 campus('malaga',malaga,'Malaga · Microsoft')
 const ms=add('wa:org:microsoft','Chelan','Microsoft Corporation · Malaga','Organization','MALAGA-PARTY','Customer identified','malaga',
  'The district identifies Microsoft as the contracting customer for Malaga.','No extension to other Microsoft sites.')
 const pud=add('wa:org:chelan','Chelan','Chelan PUD','Organization','MALAGA-SERVICE','Contract reported','supply',
  'The district reported initial supply arrangements through August 2026 and new long-term terms through 2040.',
  'Third-party generation was identified collectively. The supplier and generating plants remain unknown here.')
 const ridge=add('wa:infra:jumpoff','Chelan','Jumpoff Ridge · interconnection','Infrastructure','MALAGA-RIDGE','Agreement executed','malaga',
  'The agreement covers a substation and transmission changes. The district anticipated owning the substation.',
  'No coordinates or confirmation of physical connection. Transmission ownership has not been assigned.')
 connect('MALAGA-RETAIL',pud.key,'approved service terms for',malaga.key,'vote','Reported 2025-06-17','Approval announced','No meter readings or construction milestone.')
 connect('MALAGA-CUSTOMER',ms.key,'is the customer in',malaga.key,'malaga','June 2025 summary','Named customer','See the later vote for approval.')
 connect('MALAGA-GRID',ridge.key,'forms part of the interconnection for',malaga.key,'malaga','Agreement executed in 2022','Executed agreement','Physical energization remains unknown.')
 connect('MALAGA-COST',ms.key,'accepted construction costs for',ridge.key,'malaga','2022 agreement','Contract obligation','Payment does not establish substation ownership.')
 connect('MALAGA-TERM',pud.key,'arranges third-party power for',ms.key,'supply','September 2026 through 2040','Long-term supply contract','The district reports procurement terms, no delivered quantity or identified plant.')

 const umatilla=add('or:plan:umatilla','Umatilla','Umatilla · Sabey campus','Plan','SDC-WORK','Construction','sdc',
  'Sabey reported the first steel rising at its Umatilla campus.','No tenant, service, footprint or operating date verified.',{effective:'2026-07-15 milestone'})
 campus('sabey',umatilla,'Umatilla · Sabey')
 const zone=add('or:land:umatilla','Umatilla','Umatilla · enterprise zone proposal','Plan land','SDC-ZONE','Recorded proposal','umatilla',
  'County minutes describe the Sabey campus proposal on about 60 acres.','The meeting establishes project context only. No commercial lot is matched.')
 const sdc=add('or:org:sabey','Umatilla','Sabey Data Centers · Umatilla','Organization','SDC-DEVELOPER','Developer statement','sdc',
  'Sabey reported construction of its Umatilla campus.','Corporate branding does not establish land ownership or a tenant.')
 const sabey=add('or:org:sabey-parent','Umatilla','Sabey Corporation','Organization','SDC-PARENT','Reported parent','umatilla',
  'A company representative described the parent relationship at a county meeting.','A speaker statement carries less weight than an audited corporate filing.')
 connect('SDC-ZONE-SCOPE',zone.key,'describes the proposed campus of',sdc.key,'umatilla','2023-08-16 meeting','County minutes','No boundary linkage or proof of title.')
 connect('SDC-DEV',sdc.key,'reported developing',umatilla.key,'sdc','2026-07-15 milestone','Construction announced','No specific parcel, utility or opening date.')
 connect('SDC-PARENT-REPORT',sabey.key,'was described as parent of',sdc.key,'umatilla','2023-08-16 meeting','Company testimony','Immediate and ultimate hierarchy not established.')
 const quincy=add('wa:phase:quincy-e','Grant','Quincy · Sabey Building E','Phase','QUINCY-E','Equipment approved','quincy-air',
  'Ecology authorized 13 added emergency generators at Intergate Quincy. The 248.1 MWe limit applies to the entire permitted standby fleet.',
  'Emergency capacity is distinct from normal generation and campus demand. No completion is inferred.',{effective:'2026-04-06'})
 campus('sabey-quincy',quincy,'Quincy · Sabey')
 const sabeyQ=add('wa:org:sabey','Grant','Sabey Data Centers · Quincy','Organization','QUINCY-SDC','Campus listed','quincy-sabey',
  'Sabey describes its Quincy colocation campus.','No tenant or utility assignment.')
 connect('QUINCY-E-STANDBY',quincy.key,'is the Quincy project at the campus described by',sabeyQ.key,'quincy-air','Order issued 2026-04-06','Standby equipment','The order concerns Intergate Quincy, separate from East Wenatchee.')
 const mwh=add('wa:plan:mwh08','Grant','Quincy · Microsoft MWH08','Plan','MWH08-FILE','Location unresolved','mwh-sepa',
  'The city filing proposes a data center at the existing Microsoft campus. The stormwater record gives a conflicting location.',
  'Keep the project at locality scale. No lot, building, operating date or additional campus is established.')
 campus('quincy',mwh,'Quincy · Microsoft')
 const water=add('wa:permit:mwh08','Grant','MWH08 · construction stormwater','Permit','MWH08-WATER','Permit coverage','mwh-water',
  'Ecology lists construction stormwater coverage under WAR313961 version 2.','The location conflicts with the city record. This is not an operating permit.',{effective:'2026-01-01'})
 connect('MWH08-DISPUTE',water.key,'references the project code in',mwh.key,'mwh-water','2026-01-01 coverage','Location unresolved','A shared project code cannot reconcile conflicting locations.')
 const attalia=add('wa:plan:attalia','Walla Walla','Attalia · Wallula Gap','Plan','ATTALIA-PLAN','Application','attalia',
  'The county tracks site plan and environmental review under SDP26-01 and SEPA26-05.','Administrative completeness cannot establish final approval.')
 campus('attalia',attalia,'Attalia · Wallula Gap')
 const pad=add('wa:infra:pad','Walla Walla','Attalia · future substation pad','Infrastructure','ATTALIA-PAD','Proposed','attalia-notice',
  'The application includes space for a utility substation.','The provider, connection and construction remain unknown.')
 connect('ATTALIA-SCOPE',attalia.key,'proposes',pad.key,'attalia','2026 application','Application','The county describes the substation proposal. No association with regional BPA projects is established.')
 const study=add('wa:study:atlas','Benton','Richland · L0647 and L0657','Study','ATLAS-QUEUE','Study requests','queue',
  'BPA labels both requests Phase 2. Each lists 300 MW. See rows 100 and 87 in this snapshot.',
  'Two study requests cannot establish separate phases, additive load or an operating campus.',{effective:'2026-12-12 snapshot'})
 campus('atlas',study,'Richland · Atlas Agro study group')
 const fertilizer=add('wa:exclusion:atlas','Benton','Richland · Pacific Green Fertilizer Plant','Exclusion','ATLAS-AGRO','Excluded','agro',
  'The 2024 Atlas Agro filing describes fertilizer production.','Excluded from data center totals. No inference about subsequent queue requests.')
 study.contrast=fertilizer.key
 fertilizer.contrast=study.key
 const regional=add('wa:context:bpa','Walla Walla','BPA · South of Tri-Cities','Regional context','SOTC-EA','Regional review','bpa',
  'BPA discusses regional demand including Umatilla and Boardman.','This review does not assign the Attalia pad to BPA.',{precision:'Regional only'})
 pad.contrast=regional.key
 regional.contrast=pad.key

 const display=window.umatillaDisplay
 const loaded=display?.tier==='T0'&&display.version===1797036044334&&display.lots?.length===2145
 const sample={}
 add('id:coverage:lots','Ada','Ada County · commercial lot coverage','Coverage','LAND-ID','Withheld','ada',
  'The atlas omits the commercial lot layer pending clarification of redistribution terms.',
  'No inference about land use follows from this gap. The Kuna plan has separate sources. Other counties are unsearched.',
  {purpose:'Coverage',precision:'County only'})
 for(const [state,county,ref,description,limit] of [
  ['wa','Grant','grant','Overview of commercial city and subdivision lots. The county describes the shapes as approximate.','Individual geometry withheld pending redistribution review.'],
  ['or','Umatilla','lots','Overview of commercial classes 200 and 201. '+(loaded?'Original lot divisions are shown separately in the detailed layer.':'The separate lot layer is unavailable.'),'Coverage excludes other classes. Commercial classification alone cannot identify a facility.']
 ]){
  sample[state]=add(state+':coverage:lots',county,county+' County · commercial sample','Coverage','LAND-'+state.toUpperCase(),state==='or'&&loaded?'Generalized lots':'Detail unavailable',ref,description,
   limit+' Adjacent lots are merged in the overview. Other counties are unsearched.',{purpose:'Coverage',precision:'County sample'})
 }
 if(loaded)display.lots.forEach(([code,polys],index)=>{
  const seq=String(index+1).padStart(4,'0')
  const label=code===200?'Commercial land only':'Improved commercial property'
  const description=code===200?'The county classifies this as unimproved land with commercial highest and best use.':'The county classifies this as improved property with commercial highest and best use.'
  const points=polys.flat(2),xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  add('or:lot:20261212-'+seq,'Umatilla','Umatilla · '+label+' · sample '+seq,'Lot','UM-20261212-'+seq,'County classification','lots',
   'Class '+code+' · '+description,
   'Observed activity, proposed use, plan, project stage, facilities and relationships are unknown. No survey or title determination.',
   {code,precision:'Generalized tax lot',purpose:'Display only',effective:'Layer edit 2026-12-12 UTC · individual effective date unknown',
    rights:'Umatilla County GIS. Reprojected to geographic coordinates, simplified and rounded for display. Accuracy varies. No county endorsement.',
    bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],polys})
 })
 function related(r){
  if(r.kind==='Commercial')return sample[r.state]?[sample[r.state]]:[]
  return (records.get(r.key)||[]).slice()
 }
 function citation(key){
  const s=source(key)
  const url=new URL(s.url)
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid reference')
  return '<a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+' →</a> · '+esc(s.date||'Date unknown')
 }
 const button=f=>'<button class="result" data-feature="'+esc(f.key)+'">'+esc(f.name)+'</button>'
 function html(f){
  const isLot=f.kind==='Lot'
  const links=edges.filter(e=>e.from===f.key||e.to===f.key)
  let out='<div class="eyebrow">'+esc(f.kind)+' · '+esc(f.status)+'</div><h2>'+esc(f.name)+'</h2>'+
   '<div class="meta">'+esc(f.county)+' County, '+f.state.toUpperCase()+' · '+esc(f.precision)+'</div>'+
   '<p>'+esc(f.description)+'</p><small>'+esc(f.limit)+'</small>'+
   '<div class="links">'+citation(f.ref)+(isLot?'<br>'+citation('classes'):'')+'<br>'+esc(f.claim)+(f.effective?' · '+esc(f.effective):' · Effective date unknown')+'</div>'
  if(f.record)out+='<button class="result" data-record-key="'+esc(f.record)+'">Open map record · '+esc(f.recordName)+'</button>'
  if(links.length)out+='<h3>Documented connections</h3>'
  for(const e of links){
   const a=byKey.get(e.from),b=byKey.get(e.to)
   out+='<p><strong>'+esc(a.name)+'</strong> '+esc(e.verb)+' <strong>'+esc(b.name)+'</strong>.</p>'+
    '<div class="meta">'+esc(e.status)+' · '+esc(e.effective||'Effective period unknown')+'</div>'+
    '<small>'+esc(e.limit)+'</small><div class="links">'+citation(e.ref)+' · '+esc(e.claim)+'</div>'+
    button(f===a?b:a)
  }
  if(f.contrast)out+='<h3>Separate record</h3><small>No connection inferred.</small>'+button(byKey.get(f.contrast))
  if(isLot)out+='<p>Sample numbers apply only to this snapshot. A shared edge may return several lots. Splits and mergers across dates are unverified.</p>'+button(sample.or)
  if(f===sample.or&&loaded)out+='<h3>Explore one lot</h3>'+button(byKey.get('or:lot:20261212-0001'))
  return out+'<p><small>'+esc(f.rights)+'</small></p>'
 }
 return {features,edges,related,html}
})()
