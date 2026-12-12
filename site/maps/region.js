'use strict'
// Assemble fresh records. Never change the original arrays or use a display name
// to infer that two physical assets are the same.
function assembleRegion(sets,communicationRows){
 const codes=Object.keys(sets), state=codes.length===1?codes[0]:'nw'
 const rings=[],counties=[],rows=[],areas=[],parcels=[],campusYears={}
 const merged=[],baseline={}, corrections=[]
 const shared=new Map()
 function append(list,item,identity,geometry){
  const prev=identity&&shared.get(identity)
  if(prev&&JSON.stringify(geometry)===prev.geometry){
   prev.item.states.push(item.state)
   prev.item.aliases.push(item.key)
   merged.push([item.key,prev.item.key])
   return
  }
  if(identity)shared.set(identity,{item,geometry:JSON.stringify(geometry)})
  list.push(item)
 }
 for(const code of codes){
  const d=sets[code],offset=rings.length
  if(d.atlas.state!==code)throw Error('Incorrect map input')
  rings.push(...d.atlas.rings)
  for(const [name,id,start,end] of d.atlas.counties)counties.push([name,id,start+offset,end+offset])
  for(const [k,v] of Object.entries(d.campusYears))campusYears[code+':'+k]=v
  const raw=[...d.atlas.rows,...d.campusRows,...d.gridRows,...(code==='wa'?communicationRows(window.networkWA):[])]
  baseline[code]=raw.length
  const meta=key=>({key:code+':'+key,state:code,states:[code],aliases:[]})
  for(const input of raw){
   const [name,kind]=input,local=input[9]
   const id=kind==='Campus'?'campus:'+local:input.network?.claim_ids[0]||
     (input[16]?'generator:'+input[16]+':'+name.split(' / ').at(-1):kind+':'+name)
   const r=Object.assign(input.slice(),meta(id),{localCampus:local,network:input.network})
   if(local)r[9]=code+':'+local
   if(code==='wa'&&local==='atlas'){
    // BPA workbook sheet 1. Neither request proves campus delivery.
    const group=kind==='Campus', initial=name.startsWith('L0647')
    r[0]=group?'Richland · Atlas Agro study group':initial?'L0647 · Atlas Agro Data Center, LLC (Phase 2)':'L0657 · Atlas Agro Data Server Facility, Phase 2'
    r[1]=group?'Study group':'Study request'
    r[2]='Lead'
    r[5]='2026-12-12'
    r[7]='BPA queue, sheet 1, '+(group?'rows 87 and 100':initial?'row 100':'row 87')+
     '. Both requests say Phase 2 and STUDY. Do not add their MW or infer separate phases, service or measured demand. The fertilizer proposal is separate.'
    corrections.push([name,r[0]])
   }
   // Identical, dated operator summary in two exports. Counts a record once,
   // without treating the operator or its two component paths as a physical ID.
   const duplicate=kind==='Gas corridor'&&name==='Kelso-Beaver Pipeline'
   append(rows,r,duplicate?'kelso-beaver':null,input)
  }
  for(const a of [...d.parcels,...d.areas]){
   const id=a.kind+':'+(a.geoid||a.name)
   const item={...a,...meta(id)}
   append(d.parcels.includes(a)?parcels:areas,item,a.geoid?id+':'+a.date:null,a.polys)
  }
 }
 rows.sort((a,b)=>Number(b[1]==='Campus')-Number(a[1]==='Campus'))
 return {state,rings,counties,rows,areas,parcels,campusYears,merged,baseline,corrections}
}
