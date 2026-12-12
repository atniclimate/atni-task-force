'use strict'
// Anonymous observed structures, never joined to people, parcels, or atlas
// facilities. See terrain_lidar.py and terrain_models.py for the measurements.
window.structures=(()=>{
 const district='Quincy · '
 const fields={state:'wa',source:'credits.html#terrain-models',date:'2023-06-25',effective:'2021–22',
  precision:'Approximate roof outline',purpose:'Visual context',status:'Modeled',
  rights:'USGS and USDA public domain',county:'Grant',
  limit:'Roof position and height are estimates. Use, operator, ownership and current condition are unknown.'}
 function feature(id,name,kind,point,ring,height,sample){
  return {...fields,key:'wa:model:'+id,name:district+name,kind,point,polys:[[[...ring,ring[0]]]],
   height,sample,claim:'WA-Q-3D-'+id,color:kind==='Building'?'#d3b9ff':'#ffb790'}
 }
 // Outer roof line read in the pinned north-up 1730 px NAIP proof, cross-checked
 // against the bounds of unclassified elevated returns, then reduced to a box.
 const pixel=(x,y)=>[-119.85695945086519+x*.01367668857905/1730,47.236904504982185-y*.009315716097755/1730]
 const roof=feature('01','Broad roof','Building',pixel(558,501),
  [[472,470],[644,468],[645,531],[473,534]].map(p=>pixel(...p)),3.6,
  'The principal roof spans about 103 by 38 m. The selected roof returns have median elevation 400.41 m, nearby ground 396.80 m.')
 function cylinder(id,label,x,y){
  // Local tangent approximation over a 23 m diameter. Radii derived from
  // independent x and y extents of the upper returns, not a standard symbol.
  const ring=Array.from({length:48},(_,i)=>{
   const a=i*Math.PI/24
   return [x+11.5*Math.cos(a)/75720,y+11.5*Math.sin(a)/111180]
  })
  return feature(id,label,'Infrastructure',[x,y],ring,10.1,
   'About 23 m across. Median elevated returns '+(id==='02'?'408.63':'408.65')+
   ' m and surrounding ground '+(id==='02'?'398.55':'398.52')+' m. The cylindrical form is visible in both surveys. Contents and function are unverified.')
 }
 const features=[roof,cylinder('02','North cylinder',-119.86098594,47.23484125),
  cylinder('03','South cylinder',-119.86092947,47.23445859)]
 function html(f){
  return '<div class="eyebrow">Grant County · '+f.kind+' · '+f.status+'</div><h2>'+esc(f.name)+'</h2>'+
   '<button data-look>Look from here</button>'+
   '<p><strong>~'+f.height+' m above local ground</strong> · Simplified, flat top. No campus match.</p>'+
   '<p>'+esc(f.sample)+' Elevations are in NAVD88.</p>'+
   '<p>USGS 3DEP North Central 1 lidar, 2021–22. Checked against the USDA NAIP photo of June 25, 2023. '+esc(f.limit)+'</p>'+
   '<small>'+f.claim+' · '+f.rights+'</small><p>'+link(f.source,'Measurement and sources')+'</p>'
 }
 let globe=null
 const models=new Map()
 function attach(instance){globe=instance}
 function detach(){models.clear();globe=null}
 function pick(x,y){
  if(!globe||!models.size)return null
  const object=globe.scene.pick(new Cesium.Cartesian2(x,y))
  return features.find(f=>object?.id===f.key)||null
 }
 function build(f){
  const C=Cesium,ring=f.polys[0][0].slice(0,-1)
  // Refit to the actual displayed mesh on terrain refinement. Sample the
  // perimeter at intervals of at most ~4 m and bury the skirt just enough to
  // avoid gaps. The displayed roof must clear every sampled ground height.
  const samples=[]
  for(let i=0;i<ring.length;i++){
   const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length]
   const steps=Math.ceil(Math.hypot((u-x)*75720,(v-y)*111180)/4)
   for(let j=0;j<steps;j++){
    samples.push(globe.scene.globe.getHeight(C.Cartographic.fromDegrees(x+(u-x)*j/steps,y+(v-y)*j/steps)))
   }
  }
  if(!samples.every(Number.isFinite))return
  samples.sort((a,b)=>a-b)
  const bottom=samples[0]-.15,top=samples[Math.floor(samples.length/2)]+f.height
  const old=models.get(f)
  if(old&&Math.abs(old.bottom-bottom)<.1&&Math.abs(old.top-top)<.1)return
  if(old){globe.scene.primitives.remove(old.model);models.delete(f)}
  if(top<=samples.at(-1))return
  // Synchronous native geometry needs neither external mesh codecs nor
  // additional worker files in the hosted Cesium subset.
  const shape=new C.PolygonGeometry({
   polygonHierarchy:new C.PolygonHierarchy(C.Cartesian3.fromDegreesArray(ring.flat())),
   height:top,extrudedHeight:bottom,vertexFormat:C.PerInstanceColorAppearance.VERTEX_FORMAT
  })
  const model=globe.scene.primitives.add(new C.Primitive({
   geometryInstances:new C.GeometryInstance({id:f.key,geometry:C.PolygonGeometry.createGeometry(shape),
    attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(C.Color.fromCssColorString(f.color))}}),
   appearance:new C.PerInstanceColorAppearance({translucent:false,closed:true}),asynchronous:false
  }))
  models.set(f,{model,top,bottom})
  globe.scene.requestRender()
 }
 function draw(c,xy,boxes){
  if(!['wa','nw'].includes(state))return
  const near=globe?globe.camera.positionCartographic.height<9000:scale>9000
  for(const f of features){
   const [x,y]=xy(f.point)
   const visible=near&&x>=-100&&x<W+100&&y>=-100&&y<H+100
   const old=models.get(f)
   if(old&&old.model.show!==visible){old.model.show=visible;globe.scene.requestRender()}
   if(!visible)continue
   if(globe&&globe.scene.globe.tilesLoaded)build(f)
   const selected=window.activeFeature?.()===f
   // Project the rim to the roof in 3D. Projecting the ground perimeter
   // over the solid makes a cylinder look hollow at an oblique angle.
   const model=models.get(f)
   const ring=f.polys[0][0].map(p=>{
    if(!model)return xy(p)
    const q=globe.scene.cartesianToCanvasCoordinates(Cesium.Cartesian3.fromDegrees(...p,model.top))
    return q?[q.x,q.y]:xy(p)
   })
   c.save()
   c.beginPath()
   ring.forEach(([u,v],i)=>i?c.lineTo(u,v):c.moveTo(u,v))
   c.closePath()
   c.strokeStyle=selected?'white':f.color
   c.lineWidth=selected?3:1.8
   c.shadowColor='#07131e';c.shadowBlur=3
   if(!model){c.fillStyle=f.color+'55';c.fill()}
   c.stroke()
   c.restore()
   const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
   boxes.push([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)])
  }
 }
 return {features,html,draw,attach,detach,pick}
})()
