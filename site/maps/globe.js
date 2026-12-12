let surroundings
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
function refreshLines(){
 const C=Cesium
 viewer.entities.removeAll()
 // The shared marks canvas draws and picks generalized municipal segments.
 for(const r of visible.filter(r=>isLine(r)&&!isMunicipal(r)))for(const geometry of parts(r)){
  const gas=r[1]==='Gas corridor',mapped=r[2]==='Mapped'
  const color=C.Color.fromCssColorString(colors[r[2]]).withAlpha(mapped?.52:.94)
  const item=viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(geometry.flat()),
    width:gas?2:mapped?1.4:4,material:gas?new C.PolylineDashMaterialProperty({color}):color,clampToGround:true}})
  item.record=r
 }
}
function globeHome(){
 viewer.camera.setView({destination:Cesium.Rectangle.fromDegrees(w-.5,s-.9,e+.5,n+.9)})
}
function globeFocus(x,y,k){
 const dx=W/(2*k*aspect),dy=H/(2*k)
 const offset=W>700?dx*.27:0
 viewer.camera.flyTo({destination:Cesium.Rectangle.fromDegrees(x-dx+offset,y-dy,x+dx+offset,y+dy),duration:.55})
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
 const terrain=local=>new C.CustomHeightmapTerrainProvider({
  width:65,height:65,tilingScheme:scheme,credit:'Mapzen terrain via AWS',
  callback(x,y,z){
   const rect=scheme.tileXYToRectangle(x,y,z)
   const data=new Float32Array(65*65)
   const detailed=local&&intersects(quincy.terrainBounds||quincy.box,[rect.west,rect.south,rect.east,rect.north].map(a=>C.Math.toDegrees(a)))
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
 })
 const provider=terrain(null)
 const imagery=await C.SingleTileImageryProvider.fromUrl('marble.jpg',{
  rectangle:C.Rectangle.fromDegrees(west,south,east,north),credit:new C.Credit('NASA GIBS Blue Marble',true)})
 const context=await C.SingleTileImageryProvider.fromUrl('region.jpg',{
  rectangle:C.Rectangle.fromDegrees(...backdrop),credit:new C.Credit('NASA GIBS Blue Marble',true)})
 $('earth').hidden=false;$('flat').hidden=true;$('scale').hidden=true
 viewer=new C.Viewer($('earth'),{terrainProvider:provider,baseLayer:false,baseLayerPicker:false,
  animation:false,timeline:false,fullscreenButton:false,geocoder:false,homeButton:false,
  navigationHelpButton:false,sceneModePicker:false,infoBox:false,selectionIndicator:false,
  requestRenderMode:true,skyBox:false,skyAtmosphere:false})
 const instance=viewer
 viewer.scene.renderError.addEventListener(()=>setTimeout(()=>{if(viewer===instance)fallback('Renderer error')},0))
 viewer.scene.globe.baseColor=C.Color.fromCssColorString('#19394c')
 surroundings=viewer.imageryLayers.addImageryProvider(context)
 sat=viewer.imageryLayers.addImageryProvider(imagery)
 const handler=viewer.screenSpaceEventHandler,ev=C.ScreenSpaceEventType
 const controls=viewer.scene.screenSpaceCameraController
 controls.minimumZoomDistance=window.quincy?500:1800;controls.maximumZoomDistance=3000000
 controls.inertiaSpin=.55;controls.inertiaZoom=.55
 handler.setInputAction(({position:p})=>pick(p.x,p.y),ev.LEFT_CLICK)
 handler.setInputAction(({endPosition:p})=>hover(p.x,p.y),ev.MOUSE_MOVE)
 handler.setInputAction(({position:p})=>{
  const pt=pickGlobe(p.x,p.y)
  if(pt){closeCard();globeFocus(...pt,H*260000/viewer.camera.positionCartographic.height)}
 },ev.LEFT_DOUBLE_CLICK)
 viewer.canvas.onpointerleave=()=>$('tip').hidden=true
 viewer.scene.postRender.addEventListener(drawMarks)
 refreshDrape();refreshLines()
 window.quincy?.attach(local=>{instance.scene.globe.terrainProvider=local?terrain(local):provider})
 window.structures?.attach(viewer)
 viewer.canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>{
  if(viewer===instance)fallback('WebGL context lost')
 },0),{once:true})
 if(window.quincy&&scale>base*20){
  const half=W/(2*scale*aspect),rise=H/(2*scale)
  viewer.camera.setView({destination:C.Rectangle.fromDegrees(cx-half,cy-rise,cx+half,cy+rise)})
 }
 else if(scale>base*1.1)globeFocus(cx,cy,scale)
 else globeHome()
 $('mode').textContent='2D map'
 $('msg').textContent='Regional DEM · flat beyond region'
 $('help').textContent='Scroll to zoom · drag to pan · Ctrl + drag to tilt'
}
