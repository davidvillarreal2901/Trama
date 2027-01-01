// Draw only the geographic tiles visible in the current urban frame.
const streets=(()=>{
 const cache=new Map(),pending=new Map(),waiting=[];
 let active=0,template,controller=new AbortController(),timer,failed=false;
 const enabled=()=>document.getElementById('online').checked;
 function reset(){
  clearTimeout(timer);controller.abort();controller=new AbortController();template=null;
  cache.clear();pending.clear();waiting.splice(0).forEach(item=>item.resolve());failed=false;$('tiles').textContent='';
 }
 function view([x,y,w]){
  if(!enabled()||w>=.52||Math.abs(y)>85)return [];
  const z=w<.265?12:11,n=2**z,d=360/n;
  const row=lat=>clamp(Math.floor(n*(1-Math.asinh(Math.tan(clamp(lat,-85.05,85.05)*Math.PI/180))/Math.PI)/2),0,n-1);
  const latitude=r=>180/Math.PI*Math.atan(Math.sinh(Math.PI*(1-2*r/n)));
  const cells=[],top=row(y+976*w/900),bottom=row(y-624*w/900);
  for(let u=Math.floor((x+180-w/2)/d);u<=Math.floor((x+180+w/2)/d);u++){
   for(let v=top;v<=bottom;v++){
    const col=((u%n)+n)%n;
    cells.push({z,col,v,id:[z,col,v].join('/'),left:u*d-180,right:(u+1)*d-180,top:latitude(v),bottom:latitude(v+1)})
   }
  }
  return cells
 }
 function paint(data){
  const tile=new MapReader.VectorTile(new MapReader.Pbf(new Uint8Array(data)));
  const el=document.createElement('canvas');el.width=el.height=512;const c=el.getContext('2d');
  c.lineJoin=c.lineCap='round';
  const groups=new Map();
  for(const name of ['landuse','landcover','park','water','transportation']){
   const layer=tile.layers[name];if(!layer)continue;
   for(let j=0;j<layer.length;j++){
    const a=layer.feature(j),kind=a.properties.class;
    let key;
    if(name==='transportation'){
     if(a.type!==2||['rail','transit','ferry','aerialway','path'].includes(kind))continue;
     key=['trunk','motorway','primary'].includes(kind)?5:['secondary','tertiary'].includes(kind)?4:3;
    }else{
     if(a.type!==3)continue;
     key=name==='water'?2:name==='park'||['wood','grass','forest','park'].includes(kind)?1:0;
    }
    if(!groups.has(key))groups.set(key,new Path2D());
    const p=groups.get(key),scale=512/a.extent;
    for(const line of a.loadGeometry()){
     if(!line.length)continue;p.moveTo(line[0].x*scale,line[0].y*scale);
     for(let k=1;k<line.length;k++)p.lineTo(line[k].x*scale,line[k].y*scale);
     if(a.type===3)p.closePath()
    }
   }
  }
  for(let k=0;k<6;k++){
   const path=groups.get(k);if(!path)continue;
   if(k<3){c.fillStyle=['#504d48ed','#294b36d9','#0a223a'][k];c.fill(path)}
   else{c.lineWidth=[.92,1.65,2.8][k-3];c.strokeStyle=['#a59d8fc9','#c3b69b','#e3be79'][k-3];c.stroke(path)}
  }
  return el
 }
 async function get(url,signal,meta=false){
  const abort=new AbortController(),stop=()=>abort.abort(),id=setTimeout(stop,10000);
  signal.addEventListener('abort',stop,{once:true});
  try{
   const r=await fetch(url,{signal:abort.signal,credentials:'omit',referrerPolicy:'origin'});
   if(!r.ok)throw Error('Mapa '+r.status);
   return await (meta?r.json():r.arrayBuffer())
  }finally{signal.removeEventListener('abort',stop);clearTimeout(id)}
 }
 async function load(cell,signal){
  try{
   template??=get('https://tiles.openfreemap.org/planet',signal,true).then(v=>v.tiles[0]);
   const s=await template;if(signal.aborted)return;
   const url=new URL(s.replace('{z}',cell.z).replace('{x}',cell.col).replace('{y}',cell.v));
   if(url.origin!=='https://tiles.openfreemap.org')throw Error('Origen inesperado');
   const data=await get(url.href,signal);if(signal.aborted)return;
   cache.set(cell.id,paint(data));
  }catch(err){
   if(signal.aborted)return;
   failed=true;cache.set(cell.id,null);
   $('tiles').textContent='Faltan algunas calles. Se usará el mapa base en esas zonas. Desactiva y reactiva la opción para reintentar.';
  }finally{
   if(!signal.aborted){
    pending.delete(cell.id);
    while(cache.size>94)cache.delete(cache.keys().next().value)
   }
  }
 }
 function pump(){
  while(active<4&&waiting.length){
   const {cell,resolve,signal}=waiting.shift();active++;
   load(cell,signal).finally(()=>{active--;resolve();pump()})
  }
 }
 function ensure(cam){
  const requests=[];
  for(const cell of view(cam)){
   if(cache.has(cell.id)){const image=cache.get(cell.id);cache.delete(cell.id);cache.set(cell.id,image);continue}
   if(!pending.has(cell.id)){
    const task=new Promise(resolve=>waiting.push({cell,resolve,signal:controller.signal}));
    pending.set(cell.id,task)
   }
   requests.push(pending.get(cell.id))
  }
  pump();return Promise.all(requests)
 }
 function preview(model,j){
  clearTimeout(timer);
  const task=async()=>{
   if(!enabled()||busy||m!==model)return;
   await ensure(model.states[j].cam);
   if(!busy&&m===model&&j===frame&&enabled())draw(ctx,model,j,$('title').value.trim())
  };
  if(!enabled())return;
  if(playing){if(!pending.size)task()}else timer=setTimeout(task,130)
 }
 function drawTiles(c,cam,X,Y){
  c.globalAlpha=smooth((.52-cam[2])/.21);
  for(let tile of view(cam)){
   const el=cache.get(tile.id);if(!el)continue;
   const x=X(tile.left),y=Y(tile.top);
   c.drawImage(el,x,y,X(tile.right)-x+.45,Y(tile.bottom)-y+.45)
  }
  c.globalAlpha=1
 }
 return {ensure,preview,draw:drawTiles,reset}
})();
