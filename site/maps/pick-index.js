'use strict'
// Static geographic broad phase only. Exact ring tests and screen-space
// tolerances belong to the caller. Store each multipart lot once, never
// splitting rings at an index boundary or using a center as its extent.
window.pickIndex=function(features,bounds=f=>f.bounds){
 const always=[],lots=[]
 for(const [i,f] of features.entries()){
  const b=f.kind==='Lot'&&bounds(f)
  if(b&&b.length===4&&b.every(Number.isFinite)&&b[0]<=b[2]&&b[1]<=b[3])lots.push({b,i})
  else always.push(i)
 }
 function tree(entries){
  if(!entries.length)return null
  let l=Infinity,s=Infinity,r=-Infinity,n=-Infinity
  for(const {b} of entries){
   l=Math.min(l,b[0]);s=Math.min(s,b[1]);r=Math.max(r,b[2]);n=Math.max(n,b[3])
  }
  const b=[l,s,r,n]
  if(entries.length<=12)return {b,entries}
  const d=r-l>n-s?0:1,m=entries.length>>1
  entries.sort((a,c)=>a.b[d]+a.b[d+2]-c.b[d]-c.b[d+2])
  return {b,left:tree(entries.slice(0,m)),right:tree(entries.slice(m))}
 }
 const root=tree(lots)
 const overlap=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
 function collect(node,box,indices){
  if(!overlap(node.b,box))return
  if(node.entries){
   for(const item of node.entries)if(overlap(item.b,box))indices.push(item.i)
  }else{
   collect(node.left,box,indices)
   collect(node.right,box,indices)
  }
 }
 const fixed=always.map(i=>features[i])
 function inView(box){
  if(!box||!root)return features
  if(!overlap(root.b,box))return fixed
  const indices=always.slice()
  collect(root,box,indices)
  // Sorting by input order preserves the first hit, all overlaps and paint order.
  return indices.sort((a,b)=>a-b).map(i=>features[i])
 }
 return {at:([x,y])=>inView([x,y,x,y]),inView}
}
