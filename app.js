'use strict';
const $=id=>document.getElementById(id),ctx=$('screen').getContext('2d',{alpha:false});
let raw=[],m,ready=false,playing=false,frame=0,start=0,busy=false,cancel=false,url='',customTitle=false,loaded=false;
const excludedCities=new Set();

const demo=[
 [[-74.15,4.7],[-74.12,4.685],[-74.093,4.682],[-74.061,4.647],[-74.07,4.603]],
 [[-74.07,4.603],[-74.09,4.628],[-74.135,4.666],[-74.15,4.7]],
 [[-74.15,4.7],[-74.08,4.748],[-74.05,4.692],[-74.058,4.648]],
 [[-74.058,4.648],[-74.093,4.644],[-74.13,4.625],[-74.105,4.6]],
 [[-74.105,4.6],[-74.102,4.65],[-74.115,4.69],[-74.15,4.7]],
 [[-74.15,4.7],[-73.18,7.12]]
].map((p,i)=>({p,start:p[0],stop:p.at(-1),date:'2026-0'+(i+1)+'-01',fly:i===5,km:p.slice(1).reduce((s,b,j)=>s+distance(p[j],b),0)}));

const message=s=>$('note').textContent=s;
function discard(){if(url)URL.revokeObjectURL(url);url='';$('download').hidden=true}

function update(j){
 if(!m||!ready)return;
 frame=clamp(j,0,m.frames-1);
 if(!busy&&loaded)streets.preview(m,frame);
 draw(ctx,m,frame,$('title').value.trim());
 $('scrub').value=frame/(m.frames-1)*1000;
 $('clock').textContent=(frame/30).toFixed(1)+' / '+m.seconds+' s';
}

function pause(){playing=false;$('play').textContent='▶';$('play').ariaLabel='Reproducir'}
function tick(now){if(!playing)return;update(Math.floor((now-start)*.03));if(frame===m.frames-1)pause();else requestAnimationFrame(tick)}

$('play').onclick=()=>{
 if(!ready||!m||busy)return;
 if(playing)return pause();
 if(frame===m.frames-1)frame=0;
 start=performance.now()-frame/0.03;
 playing=true;$('play').textContent='❚❚';$('play').ariaLabel='Pausar';
 requestAnimationFrame(tick);
};
$('scrub').oninput=()=>{pause();if(m)update(Math.round((m.frames-1)*$('scrub').value/1000))};

function renderCities(citiesList){
 const panel=$('citiesPanel'),listEl=$('cityList'),toggleEl=$('cityToggle'),metaEl=$('cityMeta');
 panel.hidden=!loaded;
 if(!loaded)return;
 if(!citiesList.length){
  listEl.textContent='';
  listEl.dataset.sig='';
  metaEl.textContent='0';
  toggleEl.hidden=true;
  const empty=document.createElement('div');
  empty.className='cities-empty';
  empty.textContent='Sin estancias urbanas detectadas en este intervalo.';
  listEl.appendChild(empty);
  return;
 }
 const activeCount=citiesList.filter(c=>c.active).length;
 metaEl.textContent=activeCount+'/'+citiesList.length;
 toggleEl.hidden=citiesList.length<2;
 toggleEl.textContent=activeCount===citiesList.length?'Ninguna':'Todas';

 const sig=citiesList.map(c=>c.id).join('|');
 if(listEl.dataset.sig===sig){
  const items=listEl.querySelectorAll('.city-item');
  citiesList.forEach((c,idx)=>{
   const item=items[idx];if(!item)return;
   item.classList.toggle('is-active',c.active);
   item.title=`${c.name} · ${fmt(c.count)} trayectos urbanos`;
   const inp=item.querySelector('input');
   if(inp){inp.checked=c.active;inp.disabled=busy}
   const cnt=item.querySelector('.city-count');
   if(cnt)cnt.textContent=fmt(c.count);
  });
  return;
 }
 listEl.dataset.sig=sig;
 listEl.textContent='';
 const frag=document.createDocumentFragment();
 for(const c of citiesList){
  const label=document.createElement('label');
  label.className='city-item'+(c.active?' is-active':'');
  label.title=`${c.name} · ${fmt(c.count)} trayectos urbanos`;

  const input=document.createElement('input');
  input.type='checkbox';
  input.checked=c.active;
  input.disabled=busy;
  input.onchange=()=>{
   if(busy)return;
   if(input.checked)excludedCities.delete(c.id);
   else excludedCities.add(c.id);
   refresh();
  };

  const name=document.createElement('span');
  name.className='city-name';
  name.textContent=c.name;

  const count=document.createElement('span');
  count.className='city-count';
  count.textContent=fmt(c.count);

  label.append(input,name,count);
  frag.appendChild(label);
 }
 listEl.appendChild(frag);
}

$('cityToggle').onclick=()=>{
 if(busy||!m?.cities?.length)return;
 const allActive=m.cities.every(c=>c.active);
 for(const c of m.cities){
  if(allActive)excludedCities.add(c.id);
  else excludedCities.delete(c.id);
 }
 refresh();
};

function refresh(){
 pause();discard();
 let lo=$('from').value||$('from').min,hi=$('to').value||$('to').max;
 const rows=loaded?raw.filter(a=>a.date>=lo&&a.date<=hi):demo;
 if(!customTitle&&lo&&hi)$('title').value='Mi recorrido '+lo.slice(0,4)+(lo.slice(0,4)===hi.slice(0,4)?'':'–'+hi.slice(0,4));
 $('save').disabled=true;m=null;
 if(loaded&&(!rows.length||!hi||!lo)){
  renderCities([]);
  ctx.clearRect(0,0,900,1600);
  $('clock').textContent='';
  return message(lo>hi?'La fecha inicial debe ser anterior o igual a la final.':'Sin trayectos en este intervalo. Revisa las fechas.');
 }
 m=movie(rows,+$('duration').value,loaded&&$('safe').checked,loaded?excludedCities:null);
 renderCities(m.cities);
 $('save').disabled=!ready||!loaded;
 message(!ready?'Preparando los mapas…':loaded?fmt(rows.length)+' trayectos · '+fmt(m.total)+' km'+(m.routes.every(r=>r.hidden)?' · El filtro de privacidad oculta todas las líneas.':''):'Carga tu archivo Timeline.json para exportar.');
 update(loaded?m.previewFrame:Math.floor(m.frames*.45));
}

async function openFile(file){
 if(!file||busy)return;
 streets.reset();pause();discard();$('save').disabled=true;
 message('Leyendo el historial…');
 loaded=false;raw=[];m=null;excludedCities.clear();
 try{
  raw=parseTimeline(JSON.parse(await file.text()));loaded=true;
  $('demo').hidden=true;$('filename').textContent=file.name;
  const dates=raw.map(r=>r.date).sort(),lo=dates[0],hi=dates.at(-1);
  $('detail').textContent=lo+' — '+hi+' · Cambiar archivo';
  for(let id of ['from','to']){$(id).min=lo;$(id).max=hi}
  $('from').value=$('to').value='';
  customTitle=false;refresh();
 }catch(e){
  renderCities([]);
  $('filename').textContent='Elige otro archivo';
  $('detail').textContent='Se necesita un JSON de Rutas de Google Maps';
  $('demo').hidden=true;
  ctx.clearRect(0,0,900,1600);
  message(e instanceof SyntaxError?'El archivo no es un JSON válido.':e.message);
 }
}

$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};
$('drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
for(const name of ['dragover','dragleave','drop']){
 $('drop').addEventListener(name,e=>{
  e.preventDefault();
  $('drop').classList.toggle('over',name==='dragover');
  if(name==='drop')openFile(e.dataTransfer.files[0]);
 });
}
$('reset').onclick=()=>{if(!busy){$('from').value=$('to').value='';refresh()}};
$('online').checked=false;
$('online').onchange=()=>{streets.reset();refresh()};
for(let id of ['from','to','duration','safe'])$(id).onchange=refresh;
$('size').onchange=discard;
$('title').oninput=()=>{customTitle=true;discard();update(frame)};
$('help').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
$('info').onclick=e=>{if(e.target===$('info'))$('info').close()};
$('settings').onsubmit=e=>e.preventDefault();

function report(i){
 $('progress').value=100*i/m.frames;
 message('Exportando '+Math.floor(100*i/m.frames)+' % · Mantén esta pestaña abierta.');
 update(i);
}
const delay=n=>new Promise(r=>setTimeout(r,n));

async function encode(canvas){
 const config={codec:'avc1.420028',width:canvas.width,height:canvas.height,framerate:30,bitrate:6500000,avc:{format:'avc'}};
 const out=canvas.getContext('2d',{alpha:false}),render=i=>draw(out,m,i,$('title').value.trim());
 if(window.VideoEncoder&&window.Mp4Muxer&&(await VideoEncoder.isConfigSupported(config).catch(()=>null))?.supported){
  const target=new Mp4Muxer.ArrayBufferTarget(),mux=new Mp4Muxer.Muxer({target,video:{codec:'avc',width:canvas.width,height:canvas.height,frameRate:30},fastStart:'in-memory'});
  let fault;
  const enc=new VideoEncoder({output:(chunk,meta)=>{try{mux.addVideoChunk(chunk,meta)}catch(e){fault=e}},error:e=>fault=e});
  try{
   enc.configure(config);
   for(let i=0;i<m.frames;i++){
    while(enc.encodeQueueSize>6&&!cancel&&!fault)await delay(8);
    if(cancel)return;if(fault)throw fault;
    await streets.ensure(m.states[i].cam);if(cancel)return;render(i);
    let vf=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/30),duration:Math.round((i+1)*1e6/30)-Math.round(i*1e6/30)});
    try{enc.encode(vf,{keyFrame:i%60===0})}finally{vf.close()}
    if(i%6===0){report(i);await delay(0)}
   }
   await enc.flush();if(fault)throw fault;mux.finalize();
   return new Blob([target.buffer],{type:'video/mp4'});
  }finally{if(enc.state!=='closed')enc.close()}
 }
 if(!window.MediaRecorder||!canvas.captureStream)throw Error('Abre la web en Chrome de escritorio para exportar.');
 let type=['video/mp4;codecs=avc1.420028','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 if(!type)throw Error('El navegador no tiene un formato de video compatible.');
 await streets.ensure(m.states[0].cam);render(0);
 const stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6500000}),chunks=[];
 const done=new Promise((ok,fail)=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=ok;rec.onerror=e=>fail(e.error)});
 rec.start();const begin=performance.now();
 try{
  for(let i=0;i<m.frames&&!cancel;i++){
   await streets.ensure(m.states[i].cam);render(i);
   if(i%5===0)report(i);
   await delay(Math.max(1,begin+(i+1)*1000/30-performance.now()));
  }
 }finally{rec.stop();await done;stream.getTracks().forEach(t=>t.stop())}
 return new Blob(chunks,{type:type.split(';')[0]});
}

$('save').onclick=async()=>{
 if(busy){cancel=true;return}
 if(!m||!loaded||!ready)return;
 pause();discard();busy=true;cancel=false;
 $('progress').hidden=false;
 $('save').textContent='Cancelar exportación';
 $('drop').classList.add('is-disabled');
 const inputs=document.querySelectorAll('input,select,#play,#reset,#cityToggle');
 inputs.forEach(el=>el.disabled=true);
 try{
  let canvas=document.createElement('canvas');
  canvas.width=+$('size').value;canvas.height=canvas.width*16/9;
  const blob=await encode(canvas);
  if(cancel)return message('Exportación cancelada.');
  if(!blob?.size)throw Error('El navegador no generó el video.');
  const ext=blob.type.includes('mp4')?'mp4':'webm',link=$('download');
  url=URL.createObjectURL(blob);
  link.href=url;
  link.download='Recorrido_'+($('from').value||$('from').min)+'_'+($('to').value||$('to').max)+'.'+ext;
  link.textContent='Guardar '+ext.toUpperCase()+' · '+(blob.size/1e6).toFixed(1)+' MB';
  link.hidden=false;
  message('Tu video está listo.');
  update(m.frames-1);
 }catch(e){
  message('Error al exportar. Prueba 720p en Chrome. '+e.message);
 }finally{
  busy=false;$('progress').hidden=true;
  $('save').textContent='Exportar video';
  $('drop').classList.remove('is-disabled');
  inputs.forEach(el=>el.disabled=false);
 }
};

refresh();
loadMaps().then(()=>{ready=true;refresh()}).catch(()=>message('No se pudieron cargar los mapas. Comprueba la carpeta assets y recarga la página.'));
