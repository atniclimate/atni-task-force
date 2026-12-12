let surroundings
// Each pack shares posts across levels. Cesium owns the transferred 65² copy.
const postCache=new Map()
const unavailableUntil=new Map()
const postStats=window.postStats={hits:0,misses:0,bytes:0,decoded:0,resident:0,evictions:0,failures:0,aborts:0,tiles:0,direct:0,interpolated:0}
function postKey(x,y,z,local=true){
 const city=local&&z>=13&&x>=2734&&x<=2740&&y>=1944&&y<=1948
 return city?(z<16?'parent-':'13-')+x+'-'+y:'8-'+(x>>5)+'-'+(y>>5)
}
window.postSource=([lon,lat])=>{
 if(lon< -125||lon> -111||lat<41||lat>50)return 'Regional terrain'
 const x=Math.floor((lon+180)*8192/180),y=Math.floor((90-lat)*8192/180)
 const fine=postCache.get(postKey(x,y,16)),parent=postCache.get(postKey(x,y,13))
 if(quincy.boundsFor([lon,lat])&&(fine?.data||parent?.data||postCache.get('approach')?.data)){
  const grid=fine?.data?(fine.size===2049?'~1':'~2'):parent?.data?'~9':'~76'
  return '3DEP 2021–22 · 1 m source · '+grid+' m grid'
 }
 return postCache.get(postKey(x,y,13,false))?.data?'Copernicus DSM · 2011–15 · 90 m':'Regional terrain'
}
function loadPosts(key,signal){
 if(unavailableUntil.get(key)>performance.now()||signal.aborted)return null
 const prior=postCache.get(key)
 if(prior&&(!prior.signal.aborted||prior.data)){
  postStats.hits++
  postCache.delete(key);postCache.set(key,prior)
  return prior.ready
 }
 const [level,x,y]=key.split('-')
 const z=level==='parent'?13:Number(level)
 const size=key==='approach'?225:level==='parent'?257:z===13&&x>=2735&&x<=2737&&y>=1945&&y<=1946?2049:1025
 const entry={signal,size,z,x,y}
 postStats.misses++
 postCache.set(key,entry)
 entry.ready=(async()=>{
  const r=await fetch('terrain/posts/'+key+'.png',{mode:'same-origin',signal})
  if(!r.ok)throw Error('Missing height pack')
  const compressed=await r.blob()
  postStats.bytes+=compressed.size
  // Keep all 16 bits. A canvas readback would quantize to 8 bits.
  // Only accept the builder's gray16, non-interlaced, single-IDAT layout.
  const h=key==='approach'?161:size
  const header=new DataView(await compressed.slice(0,41).arrayBuffer())
  if(header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||
     header.getUint32(8)!==13||header.getUint32(12)!==0x49484452||
     header.getUint32(16)!==size||header.getUint32(20)!==h||
     header.getUint32(24)!==0x10000000||header.getUint8(28)!==0||
     header.getUint32(33)!==compressed.size-57||header.getUint32(37)!==0x49444154)
   throw Error('Invalid terrain header')
  const reader=compressed.slice(41,-16).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
  const stride=size*2+1,bytes=new Uint8Array(stride*h)
  let offset=0
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   if(signal.aborted||offset+value.length>bytes.length){await reader.cancel();throw Error('Stopped unpack')}
   bytes.set(value,offset);offset+=value.length
  }
  if(offset!==bytes.length||signal.aborted)throw Error('Incomplete pack')
  const data=new Int16Array(size*h)
  for(let row=0,k=0;row<bytes.length;row+=stride){
   if(bytes[row]!==1)throw Error('Invalid height filter')
   let hi=0,lo=0
   for(let i=row+1;i<row+stride;i+=2){
    hi=(hi+bytes[i])&255
    lo=(lo+bytes[i+1])&255
    data[k++]=hi*256+lo-32768
   }
  }
  entry.data=data
  postStats.decoded+=data.byteLength
  postStats.resident+=data.byteLength
  for(const [id,item] of postCache){
   if(postStats.resident<=48*1024*1024)break
   if(!item.data)continue
   postStats.resident-=item.data.byteLength
   postCache.delete(id);postStats.evictions++
  }
  return entry
 })().catch(()=>{
  if(postCache.get(key)===entry)postCache.delete(key)
  if(signal.aborted)postStats.aborts++
  else {postStats.failures++;unavailableUntil.set(key,performance.now()+30000)}
  return null
 })
 return entry.ready
}
async function postTile(x,y,z,signal,fallback){
 const tx=Math.floor(x*2**(13-z)),ty=Math.floor(y*2**(13-z))
 const key=postKey(tx,ty,z)
 const span=2**(13-z)
 const city=z<=12&&tx<=2741&&tx+span>=2734&&ty<=1949&&ty+span>=1944
 const patch=city?loadPosts('approach',signal):null
 let p=await loadPosts(key,signal)
 if(!p&&key.startsWith('13-'))p=await loadPosts(postKey(tx,ty,13),signal)
 if(!p&&!key.startsWith('8-'))p=await loadPosts(postKey(tx,ty,z,false),signal)
 if(!p||signal.aborted)return fallback()
 const width=p.size,scale=2**(z-p.z),step=(width-1)/scale/64
 const left=(x-p.x*scale)*64*step,top=(y-p.y*scale)*64*step
 const values=p.data,unit=p.z===13?.05:.5,out=new Float32Array(65*65)
 postStats.tiles++
 if(step>=1){
  postStats.direct++
  for(let j=0,k=0;j<=64;j++){
   const row=(top+j*step)*width+left
   for(let i=0;i<=64;i++)out[k++]=values[row+i*step]*unit
  }
 }else{
  postStats.interpolated++
  for(let j=0,k=0;j<=64;j++){
   const v=top+j*step,r=Math.min(width-2,Math.floor(v)),b=v-r
   for(let i=0;i<=64;i++){
    const u=left+i*step,c=Math.min(width-2,Math.floor(u)),a=u-c,h=r*width+c
    out[k++]=unit*((1-b)*((1-a)*values[h]+a*values[h+1])+b*((1-a)*values[h+width]+a*values[h+width+1]))
   }
  }
 }
 if(patch){
  const overlay=await patch
  if(overlay)for(let j=0;j<=64;j++){
   const v=(ty-1944)*32+j*span/2
   if(v<0||v>160)continue
   for(let i=0;i<=64;i++){
    const u=(tx-2734)*32+i*span/2
    if(u>=0&&u<=224)out[j*65+i]=overlay.data[v*225+u]*.05
   }
  }
 }
 return out
}

// Cesium checks shader text for normal attributes this provider lacks.
// Read the actual rendered triangles in eye space. Fixed northwest rake,
// independent of date, camera heading and time of day. No height multiplier.
function reliefMaterial(C){
 return new C.Material({fabric:{type:'AtlasSlope',source:`
 czm_material czm_getMaterial(czm_materialInput m){
  czm_material result=czm_getDefaultMaterial(m);
  vec3 p=-m.positionToEyeEC;
  vec3 world=czm_viewerPositionWC+czm_inverseViewRotation*p;
  vec3 up=normalize(world*vec3(1.,1.,1.0067395));
  vec3 east=normalize(vec3(-up.y,up.x,0.));
  vec3 nw=normalize(cross(up,east)-east);
  vec3 face=czm_inverseViewRotation*normalize(cross(dFdx(p),dFdy(p)));
  float rake=dot(face,nw);
  float weight=smoothstep(0.3,0.9,dot(face,up))*(1.-smoothstep(75000.,300000.,length(p)));
  result.diffuse=rake>0.?vec3(1.,.97,.87):vec3(.025,.055,.115);
  result.alpha=weight*min(.42,abs(rake)*mix(2.4,.65,smoothstep(2500.,12000.,length(p))));
  return result;
 }`}})
}
// Geographic raster tiles give land polygons the same holes and scale in both views.
class LandTiles extends Cesium.GridImageryProvider {
 constructor(){super({tilingScheme:new Cesium.GeographicTilingScheme(),canvasSize:256})}
 requestImage(x,y,z){
  const rect=this.tilingScheme.tileXYToRectangle(x,y,z)
  const bounds=[rect.west,rect.south,rect.east,rect.north].map(a=>Cesium.Math.toDegrees(a))
  const tile=document.createElement('canvas')
  tile.width=tile.height=256
  if(intersects([w,s,e,n],bounds)){
   const c=tile.getContext('2d'),k=256/(bounds[2]-bounds[0])
   c.scale(k,k);c.translate(-bounds[0],bounds[3])
   drawLand(c,bounds,k)
  }
  return Promise.resolve(tile)
 }
}
function refreshDrape(){
 if(globeLayer&&viewer.imageryLayers.contains(globeLayer))viewer.imageryLayers.remove(globeLayer)
 surroundings.show=sat.show=$('image').checked
 globeLayer=viewer.imageryLayers.addImageryProvider(new LandTiles())
 viewer.scene.requestRender()
}
// Filters often leave most paths unchanged. Retain their clamped geometry.
const lineEntities=new Map()
function refreshLines(){
 const C=Cesium
 const wanted=new Set(visible.filter(r=>isLine(r)&&!isMunicipal(r)))
 for(const [r,items] of lineEntities)if(!wanted.has(r)){
  for(const item of items)viewer.entities.remove(item)
  lineEntities.delete(r)
 }
 // The shared marks canvas draws and picks generalized municipal segments.
 for(const r of wanted){
  if(lineEntities.has(r))continue
  const items=[]
  for(const geometry of parts(r)){
  const gas=r[1]==='Gas corridor',mapped=r[2]==='Mapped'
  const color=C.Color.fromCssColorString(gas?colors[r[2]]:ink.power).withAlpha(mapped?.85:.94)
  const dashed=gas||connections.layer(r).purpose==='Schematic corridor'
  const item=viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(geometry.flat()),
    width:gas?2:r[11]==='kV'&&r[10]>=345?3:mapped?1.8:4,material:dashed?new C.PolylineDashMaterialProperty({color}):color,clampToGround:true}})
  item.record=r
  items.push(item)
  }
  lineEntities.set(r,items)
 }
}
function zoomTerrain(k,pointer){
 const C=Cesium,camera=viewer.camera
 camera.cancelFlight()
 const p=activePoint()
 const [x,y]=p?projectGlobe(p):[]
 const pixel=pointer||(x>=0&&x<W&&y>=0&&y<H?[x,y]:[W/2,H/2])
 const ray=camera.getPickRay(new C.Cartesian2(...pixel))
 const hit=ray&&viewer.scene.globe.pick(ray,viewer.scene)
 if(!hit){if(k<1)globeHome();return}
 const range=C.Cartesian3.distance(camera.positionWC,hit)
 const limit=viewer.scene.screenSpaceCameraController.minimumZoomDistance
 const distance=Math.min(range-limit,range*(1-1/k))
 if(k>1&&distance<=0)return
 const along=d=>C.Cartesian3.add(camera.positionWC,C.Cartesian3.multiplyByScalar(ray.direction,d,new C.Cartesian3()),new C.Cartesian3())
 function clearance(d){
  const pos=C.Cartographic.fromCartesian(along(d))
  return pos.height-viewer.scene.globe.getHeight(pos)
 }
 let step=distance
 if(k>1&&!(clearance(step)>=limit)){
  // Shorten the move on its original ray. Lifting the destination vertically
  // at the stop would pan past the selection on repeated oblique zooms.
  if(!(clearance(0)>limit+.25))return
  let end=distance
  step=0
  for(let i=0;i<12;i++){
   const mid=(step+end)/2
   if(clearance(mid)>=limit)step=mid
   else end=mid
  }
  if(!step)return
 }
 camera.setView({destination:along(step),orientation:{direction:camera.directionWC.clone(),up:camera.upWC.clone()}})
}
function globeHome(){
 viewer.camera.setView({destination:Cesium.Rectangle.fromDegrees(w-.5,s-.9,e+.5,n+.9)})
}
function globeFocus(x,y,k){
 const dx=W/(2*k*aspect),dy=H/(2*k)
 const offset=W>700?dx*.27:0
 viewer.camera.flyTo({destination:Cesium.Rectangle.fromDegrees(x-dx+offset,y-dy,x+dx+offset,y+dy),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:.55})
}
function projectGlobe([x,y]){
 const C=Cesium
 const pos=C.Cartographic.fromDegrees(x,y)
 pos.height=viewer.scene.globe.getHeight(pos)||0
 const pixel=viewer.scene.cartesianToCanvasCoordinates(C.Cartographic.toCartesian(pos))
 return pixel?[pixel.x,pixel.y]:[NaN,NaN]
}
function pickGlobe(x,y){
 const ray=viewer.camera.getPickRay(new Cesium.Cartesian2(x,y))
 const pos=ray&&viewer.scene.globe.pick(ray,viewer.scene)
 if(!pos)return null
 const c=Cesium.Cartographic.fromCartesian(pos)
 return [Cesium.Math.toDegrees(c.longitude),Cesium.Math.toDegrees(c.latitude)]
}
window.startGlobe=async function(){
 const C=Cesium
 const raster=await fetch('height.json',{mode:'same-origin'})
 if(!raster.ok)throw Error('Missing elevation')
 const heights=(await raster.json()).replaceAll('_','/')
 const dem=new Int16Array(Uint8Array.from(atob(heights),x=>x.charCodeAt(0)).buffer)
 if(dem.length!==1260*1080)throw Error('Incomplete relief')
 const scheme=new C.GeographicTilingScheme()
 // The regional elevation raster stores cell centers, not grid corners.
 function regionalHeight(x,y){
  const u=Math.min(1259,Math.max(0,(x-west)*1260/(east-west)-.5))
  const v=Math.min(1079,Math.max(0,(north-y)*120-.5))
  const i=Math.min(Math.floor(u),1258),j=Math.min(Math.floor(v),1078)
  const blend=k=>dem[k]+(dem[k+1]-dem[k])*(u-i)
  return blend(j*1260+i)*(1-v+j)+blend((j+1)*1260+i)*(v-j)
 }
 let controller=new AbortController()
 const terrain=(local,signal=controller.signal)=>new C.CustomHeightmapTerrainProvider({
  width:65,height:65,tilingScheme:scheme,credit:'Mapzen terrain via AWS',
  callback(x,y,z){
   if(local?.[0]==='posts'&&z>=10){
    const a=Math.floor(x*2**(8-z)),b=Math.floor(y*2**(8-z))
    if(a>=78&&a<=98&&b>=56&&b<=69)return postTile(x,y,z,signal,baseTile)
   }
   return baseTile()
   function baseTile(){
   const rect=scheme.tileXYToRectangle(x,y,z)
   const data=new Float32Array(65*65)
   const detailed=local&&local[0]!=='posts'&&intersects(quincy.box,[rect.west,rect.south,rect.east,rect.north].map(a=>C.Math.toDegrees(a)))
   for(let j=0;j<=64;j++){
    const lat=C.Math.toDegrees(rect.north-j*rect.height/64)
    if(lat>north||lat<south)continue
    for(let i=0;i<=64;i++){
     const lon=C.Math.toDegrees(rect.west+i*rect.width/64)
     if(lon<west||lon>east)continue
     const parent=regionalHeight(lon,lat)
     data[j*65+i]=detailed?quincy.sample(local,lon,lat,parent):parent
    }
   }
   return data
   }
  }
 })
 const provider=terrain(null)
 let automatic=$('detail').value==='auto'
 const initial=automatic?terrain(['posts']):provider
 const imagery=await C.SingleTileImageryProvider.fromUrl('marble.jpg',{
  rectangle:C.Rectangle.fromDegrees(west,south,east,north),credit:new C.Credit('NASA GIBS Blue Marble',true)})
 const context=await C.SingleTileImageryProvider.fromUrl('region.jpg',{
  rectangle:C.Rectangle.fromDegrees(...backdrop),credit:new C.Credit('NASA GIBS Blue Marble',true)})
 $('earth').hidden=false;$('flat').hidden=true;$('scale').hidden=true
 viewer=new C.Viewer($('earth'),{terrainProvider:initial,baseLayer:false,baseLayerPicker:false,
  animation:false,timeline:false,fullscreenButton:false,geocoder:false,homeButton:false,
  navigationHelpButton:false,sceneModePicker:false,infoBox:false,selectionIndicator:false,
  requestRenderMode:true,skyBox:false,skyAtmosphere:false})
 const instance=viewer
 instance.scene.backgroundColor=C.Color.fromCssColorString('#aec7ce')
 const shade=reliefMaterial(C)
 instance.scene.globe.depthTestAgainstTerrain=true
 instance.scene.globe.baseColor=C.Color.fromCssColorString('#968d77')
 function light(){
  instance.scene.globe.material=$('detail').value==='relief'?undefined:shade
  instance.scene.requestRender()
 }
 light()
 const groundButton=document.createElement('button')
 groundButton.id='shadeOnly'
 const hood=document.createElement('button')
 if(state==='nw'||state==='or'){
  hood.id='hoodView'
  hood.textContent='View Mount Hood in 3D'
  hood.onclick=()=>{
   home()
   quincy.defaultView()
   syncButton()
   light()
   instance.camera.cancelFlight()
   instance.camera.lookAt(C.Cartesian3.fromDegrees(-121.695,45.374,2900),new C.HeadingPitchRange(.5,-.39,13000))
   instance.camera.lookAtTransform(C.Matrix4.IDENTITY)
   $('map').focus()
  }
  $('layers').prepend(hood)
 }
 function syncButton(){
  groundButton.hidden=$('detail').value==='relief'
  groundButton.setAttribute('aria-pressed',String(!$('image').checked))
  groundButton.textContent=$('image').checked?'Relief':'Photo'
  groundButton.title=$('image').checked?'Hide imagery to inspect terrain shading':'Restore background imagery'
 }
 groundButton.onclick=()=>$('image').click()
 const compact=matchMedia('(max-width:359px)')
 const placeButton=()=>$(compact.matches?'minus':'layersBtn').after(groundButton)
 placeButton()
 compact.addEventListener('change',placeButton)
 syncButton()
 $('image').addEventListener('change',syncButton)
 $('detail').addEventListener('change',syncButton)
 $('detail').addEventListener('change',light)
 instance.scene.destroyForAtlas=()=>{
  controller.abort()
  groundButton.remove()
  hood.remove()
  compact.removeEventListener('change',placeButton)
  $('image').removeEventListener('change',syncButton)
  $('detail').removeEventListener('change',syncButton)
  $('detail').removeEventListener('change',light)
 }
 viewer.scene.renderError.addEventListener(()=>setTimeout(()=>{if(viewer===instance)fallback('Renderer error')},0))
 lineEntities.clear()
 surroundings=viewer.imageryLayers.addImageryProvider(context)
 sat=viewer.imageryLayers.addImageryProvider(imagery)
 const handler=viewer.screenSpaceEventHandler,ev=C.ScreenSpaceEventType
 const controls=viewer.scene.screenSpaceCameraController
 controls.minimumZoomDistance=window.quincy?240:1800;controls.maximumZoomDistance=3000000
 controls.enableCollisionDetection=true
 controls.inertiaSpin=.55;controls.inertiaZoom=.55
 handler.setInputAction(({position:p})=>pick(p.x,p.y),ev.LEFT_CLICK)
 handler.setInputAction(({endPosition:p})=>hover(p.x,p.y),ev.MOUSE_MOVE)
 handler.setInputAction(({position:p})=>zoomTerrain(2,[p.x,p.y]),ev.LEFT_DOUBLE_CLICK)
 viewer.canvas.onpointerleave=()=>{$('tip').hidden=true;inspection.hoverLot(null)}
 viewer.scene.postRender.addEventListener(drawMarks)
 refreshDrape();refreshLines()
 window.quincy?.attach(local=>{
  const next=local?.[0]==='posts'
  if(next&&automatic)return
  automatic=next
  controller.abort();controller=new AbortController()
  instance.scene.globe.terrainProvider=local?terrain(local):provider
 })
 window.structures?.attach(viewer)
 viewer.canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>{
  if(viewer===instance)fallback('WebGL context lost')
 },0),{once:true})
 if(window.quincy&&scale>base*20){
  const half=W/(2*scale*aspect),rise=H/(2*scale)
  if(automatic&&quincy.boundsFor([cx,cy])&&Math.abs(cx+119.85)<.006&&Math.abs(cy-47.232)<.006&&scale>21000){
   viewer.camera.lookAt(C.Cartesian3.fromDegrees(cx,cy,377),new C.HeadingPitchRange(.5,-.48,W<600?940:1600))
   viewer.camera.lookAtTransform(C.Matrix4.IDENTITY)
  }else viewer.camera.setView({destination:C.Rectangle.fromDegrees(cx-half,cy-rise,cx+half,cy+rise)})
 }
 else if(scale>base*1.1)globeFocus(cx,cy,scale)
 else globeHome()
 $('mode').textContent='2D map'
 $('msg').textContent='Regional DEM · flat beyond region'
 $('help').textContent='Scroll to zoom · drag to pan · Ctrl + drag to tilt'
}
