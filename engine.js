'use strict';
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),mix=(x,y,f)=>x+(y-x)*f;
const pal=['#66ffc3','#718cff','#ff9856','#fa60b8','#b8fc63','#65dfff','#ff6961','#bd84ff','#ffde59','#40f0de','#f99380'];
const months='Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' ');
const fmt=n=>Math.round(n).toLocaleString('en-US').replaceAll(',','.');
function geo(s){if(typeof s==='object')s=s?.latLng??s?.point;if(typeof s!=='string')return null;
 const v=s.replace(/geo:|°/g,'').split(',').map(Number);
 return v.length===2&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180?[v[1],v[0]]:null}
const dlon=x=>((x%360+540)%360)-180;
const distance=(a,b)=>111.195*Math.hypot(dlon(a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1]);
function parseTimeline(obj){
 const records=Array.isArray(obj)?obj:obj?.semanticSegments;
 if(!Array.isArray(records))throw Error('Elige el JSON de Rutas de Google Maps, con actividades o segmentos semánticos.');
 let gps=[],trips=[];
 for(const r of records){
  if(!r)continue;
  const t=Date.parse(r.startTime),end=Date.parse(r.endTime);
  for(const pt of r.timelinePath||[]){
   const q=geo(pt.point),when=pt.time?Date.parse(pt.time):t+Number(pt.durationMinutesOffsetFromStartTime)*60000;
   if(q&&Number.isFinite(when))gps.push([when,q]);
  }
  const a=r.activity;if(!a||!Number.isFinite(t+end)||end<t)continue;
  const start=geo(a.start),stop=geo(a.end);if(!start||!stop)continue;
  const type=a.topCandidate?.type||a.topCandidate?.activityType||'';
  trips.push({t,end,date:r.startTime.slice(0,10),start,stop,fly:/fly|flight|airplane/i.test(type),km:Number(a.distanceMeters??a.distance)/1000});
 }
 gps.sort((a,b)=>a[0]-b[0]);trips.sort((a,b)=>a.t-b.t);
 let j=0;
 for(const a of trips){
  while(j<gps.length&&gps[j][0]<a.t)j++;
  const p=[a.start];
  if(!a.fly)for(let h=j;h<gps.length&&gps[h][0]<=a.end;h++){
   const q=gps[h][1];if(distance(p.at(-1),q)>.025&&(!(a.km>0)||distance(q,a.start)<a.km*1.6+.6))p.push(q)
  }
  p.push(a.stop);a.p=p;
  if(!Number.isFinite(a.km)||a.km<0)a.km=p.slice(1).reduce((s,q,i)=>s+distance(q,p[i]),0)
 }
 if(!trips.length)throw Error('No encontré actividades con inicio y fin. Exporta los datos de Tus rutas desde el teléfono.');
 return trips
}
function point(p,ds,f){
 let l=0,r=p.length-1;while(r-l>1){let m=(l+r)>>1;if(ds[m]<f)l=m;else r=m}
 const g=clamp((f-ds[l])/(ds[r]-ds[l]||1));return [mix(p[l][0],p[r][0],g),mix(p[l][1],p[r][1],g),r]
}
function track(p){let ds=[0];for(let j=1;j<p.length;j++)ds.push(ds.at(-1)+Math.hypot(p[j][0]-p[j-1][0],p[j][1]-p[j-1][1]));return ds.map(x=>x/(ds.at(-1)||1))}
const areas=[['reg',-77,13,7,10.5],['rio',-50,-16.5,14,14],['bog',-74.37,4.91,.52,.52],['buc',-73.39,7.36,.52,.52],['sm',-74.48,11.54,.62,.62]];
for(let j=0;j<8;j++)areas.unshift(['world'+j,-180+j%4*90,90-Math.floor(j/4)*90,90,90]);
const pictures=new Map();
async function loadMaps(){
 await Promise.all([...areas.map(async ([name])=>{let im=new Image();im.src='./assets/'+name+'.jpg';await im.decode();pictures.set(name,im)}),...['700 64px Lora','700 120px Inter','36px Inter'].map(f=>document.fonts.load(f))])
}
function movie(raw,seconds,safe){
 let total=0,wt=0,last=raw[0].start[0];
 const routes=raw.map((a,i)=>{
  let p=a.p.map(([x,y])=>[last=last+dlon(x-last),y]);
  if(a.fly){
   const [[x,y],[u,v]]=p;p=Array.from({length:101},(_,j)=>{const f=j/100,b=.205*f*(1-f);return [mix(x,u,f)+b*(v-y),mix(y,v,f)-b*(u-x)]})
  }
  let ds=track(p),hidden=false;
  if(safe&&!a.fly){
   let start=p[0],end=p.at(-1),parts=[];
   for(let j=1;j<p.length;j++){
    let n=clamp(Math.ceil(distance(p[j-1],p[j])/.12),1,150);
    for(let k=0;k<n;k++){
     let q=[mix(p[j-1][0],p[j][0],k/n),mix(p[j-1][1],p[j][1],k/n)];
     if(distance(start,q)>.35&&distance(end,q)>.35)parts.push(q)
    }
   }
   if(parts.length>1){p=parts;ds=track(p)}else hidden=true;
  }
  let weight=.025+Math.min(12,Math.pow(a.km,.68)*.12)+(a.fly?3:0);
  let r={p,ds,hidden,km:a.km,date:a.date,base:total,w0:wt,w1:wt+weight,color:pal[(i*7+3)%11],xmin:Infinity,xmax:-Infinity,ymin:Infinity,ymax:-Infinity};
  for(let [x,y] of p){r.xmin=Math.min(x,r.xmin);r.xmax=Math.max(x,r.xmax);r.ymin=Math.min(y,r.ymin);r.ymax=Math.max(y,r.ymax)}
  total+=a.km;wt+=weight;return r
 });
 let duration=seconds*.89,frames=Math.round(seconds*30);
 // Find compact runs of city trips before sampling the timeline. Short stays
 // would otherwise disappear between two frames on multi-year exports.
 const stops=[],online=$('online').checked;
 let run;
 function closeRun(){
  if(run&&run.count>=2)stops.push(run);
  run=null
 }
 routes.forEach((r,index)=>{
  if(raw[index].fly){closeRun();return}
  if(r.hidden)return;
  const x=(r.xmin+r.xmax)/2,y=(r.ymin+r.ymax)/2;
  const area=areas.slice(10).find(([,l,t,b])=>Math.abs(dlon(x-l-b/2))<.175&&Math.abs(y-t+b/2)<.175);
  if((!area&&!online)||r.xmax-r.xmin>.18||r.ymax-r.ymin>.17){closeRun();return}
  if(run&&(Math.max(run.e,r.xmax)-Math.min(run.w,r.xmin)>.18||Math.max(run.n,r.ymax)-Math.min(run.s,r.ymin)>.17||run.area!==area))closeRun();
  if(!run)run={area,x,y,w:r.xmin,e:r.xmax,s:r.ymin,n:r.ymax,first:index,count:0};
  run.last=index;run.count++;
  run.w=Math.min(run.w,r.xmin);run.e=Math.max(run.e,r.xmax);
  run.s=Math.min(run.s,r.ymin);run.n=Math.max(run.n,r.ymax);
 });
 closeRun();
 const scenes=[];
 stops.sort((a,b)=>Number(!!b.area)-Number(!!a.area)||b.count-a.count||b.last-a.last);
 for(const stop of stops){
  if(scenes.length>=Math.max(3,Math.floor(seconds/6)))break;
  if(scenes.some(s=>(stop.area&&s.area===stop.area)||Math.hypot(s.x-stop.x,s.y-stop.y)<.22))continue;
  const recent=stops.filter(r=>r.count>=stop.count*.7&&r.first>=stop.first&&
   (stop.area?r.area===stop.area:Math.hypot(r.x-stop.x,r.y-stop.y)<.16))
   .reduce((a,b)=>a.first>b.first?a:b,stop);
  scenes.push(recent)
 }
 scenes.sort((a,b)=>a.first-b.first);
 const reserved=Math.min(3.45,(duration*.59)/Math.max(1,scenes.length));
 const boost=wt*reserved/(duration-.15-reserved*scenes.length);
 let extra=0;
 for(const scene of scenes){
  const first=routes[scene.first],lastRoute=routes[scene.last];
  scene.begin=first.w0+extra;
  scene.finish=lastRoute.w1+extra+boost;
  scene.origin=first.w0;
  scene.length=lastRoute.w1-first.w0;
  scene.focus=[(scene.w+scene.e)/2,(scene.s+scene.n)/2,Math.max(.118,(scene.e-scene.w)*1.36,(scene.n-scene.s)*1.33)];
  extra+=boost;
 }
 const states=[];let i=0;
 for(let j=0;j<frames;j++){
  const t=clamp((j/30-.15)/(duration-.15))*(wt+extra);
  let q=t;
  for(const scene of scenes){
   if(t<scene.begin)break;
   if(t>=scene.finish){q-=boost;continue}
   q=scene.origin+scene.length*(t-scene.begin)/(scene.finish-scene.begin);break
  }
  while(i+1<routes.length&&routes[i].w1<=q)i++;
  const a=routes[i],f=clamp((q-a.w0)/(a.w1-a.w0)),[x,y,k]=point(a.p,a.ds,f);
  states.push({i,x,y,k,f,km:a.base+a.km*f})
 }
 function bounds(pts){
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
  for(let q of pts){a=Math.min(a,q.x);b=Math.max(b,q.x);c=Math.min(c,q.y);d=Math.max(d,q.y)}
  const x=(a+b)/2,y=(c+d)/2;
  const urban=$('online').checked||areas.slice(10).some(([,l,t,w])=>Math.abs(x-l-w/2)<.17&&Math.abs(y-t+w/2)<.17);
  return [x,y,Math.min(370,Math.max(urban?.135:.39,(b-a)*1.36,(d-c)*1.12))]
 }
 let all=bounds(routes.flatMap(r=>[{x:r.xmin,y:r.ymin},{x:r.xmax,y:r.ymax}]));
 let cams=states.map((q,j)=>bounds(states.slice(Math.max(0,j-18),j+21)));
 for(let k=0;k<3;k++)cams=cams.map((q,j)=>{
  let a=0,b=0,d=0,g=0;
  for(let h=-13;h<=13;h++){let [x,y,w]=cams[clamp(j+h,0,frames-1)],z=1/w;a+=x*z;b+=y*z;g+=z;d+=Math.log(w)}
  return [a/g,b/g,Math.exp(d/27)]
 });
 states.forEach((q,j)=>{
  let [x,y,w]=cams[j],u=smooth((j/30-duration)/(seconds*.085)),v=Math.exp(mix(Math.log(w),Math.log(all[2]),u));
  let f=all[2]>1.5*w?(v-w)/(all[2]-w):u;
  q.cam=[mix(x,all[0],f),mix(y,all[1],f),v*(1+.6*(1-smooth(j/30/1.3)))];
 });
 // Keep the full urban extent steady during the visit, easing in and out
 // in screen space so a distant road cannot drag the focus away.
 for(const scene of scenes){
  const start=.15+(duration-.15)*scene.begin/(wt+extra),end=.15+(duration-.15)*scene.finish/(wt+extra);
  const ramp=Math.min(.91,(end-start)*.27);
  const [cx,cy,size]=scene.focus;
  for(let j=Math.ceil(start*30);j<end*30&&j<frames;j++){
   const q=states[j],a=smooth(Math.min(j/30-start,end-j/30)/ramp);
   const [x,y,w]=q.cam,v=Math.exp(mix(Math.log(w),Math.log(size),a));
   const f=Math.abs(size-w)<.0001?a:(v-w)/(size-w);
   q.cam=[mix(x,cx,f),mix(y,cy,f),v]
  }
 }
 return {total,states,routes,seconds,duration,frames}
}
const locals=[['Chapinero',-74.061,4.647],['Engativá',-74.132,4.702],['Teusaquillo',-74.092,4.633],['Usaquén',-74.031,4.695],['Kennedy',-74.15,4.625],['Suba',-74.083,4.746],['Palonegro',-73.184,7.127],['Cabecera',-73.108,7.115],['Girón',-73.17,7.067],['Floridablanca',-73.085,7.063],['El Rodadero',-74.23,11.2],['Taganga',-74.19,11.265]];
function draw(ctx,m,j,title){
 let q=m.states[j],a=m.routes[q.i],[cx,cy,w]=q.cam,scale=900/w;
 const X=x=>450+(x-cx)*scale,Y=y=>976+(cy-y)*scale;
 ctx.setTransform(ctx.canvas.width/900,0,0,ctx.canvas.height/1600,0,0);
 ctx.fillStyle='#0a223a';ctx.fillRect(0,0,900,1600);
 for(let [n,l,t,b,h] of areas){
  l+=360*Math.round((cx-l-b/2)/360);
  let alpha=n.startsWith('world')?1:smooth((b*.88-w)/(b*.46));
  if(!alpha||X(l)>900||X(l+b)<0||Y(t)>1600||Y(t-h)<0)continue;
  ctx.globalAlpha=alpha;ctx.drawImage(pictures.get(n),X(l),Y(t),b*scale+.3,h*scale+.3)
 }
 ctx.globalAlpha=1;if(loaded)streets.draw(ctx,q.cam,X,Y);ctx.lineJoin='round';ctx.lineCap='round';
 const paths=[];
 for(let i=0;i<=q.i;i++){
  const r=m.routes[i];if(r.hidden||X(r.xmin)>905||X(r.xmax)<-5||Y(r.ymax)>1605||Y(r.ymin)<-5||i!==q.i&&r.km<w*.1)continue;
  let path=new Path2D();let end=i===q.i?q.k:r.p.length;
  for(let h=0;h<end;h++){let z=r.p[h];path.lineTo(X(z[0]),Y(z[1]))}
  if(i===q.i)path.lineTo(X(q.x),Y(q.y));
  paths.push([path,r.color])
 }
 ctx.strokeStyle='#131824aa';ctx.lineWidth=7;for(let [p] of paths)ctx.stroke(p);
 ctx.lineWidth=4.5;for(let [p,color] of paths){ctx.strokeStyle=color;ctx.stroke(p)}
 const shade=ctx.createLinearGradient(0,0,0,1600);
 for(const [f,c] of [[0,'#03070af2'],[.25,'#03070a96'],[.46,'#02040708'],[.87,'#02040700'],[1,'#03070aa8']])shade.addColorStop(f,c);
 ctx.fillStyle=shade;ctx.fillRect(0,0,900,1600);
 function dot(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 function txt(s,x,y,z,b=true,f='Inter',max=830){
  ctx.font=(b?'700 ':'400 ')+z+'px '+f;ctx.textAlign='center';ctx.fillStyle='white';ctx.shadowColor='#000c';ctx.shadowBlur=6;ctx.shadowOffsetY=2;ctx.fillText(s,x,y,max);ctx.shadowBlur=ctx.shadowOffsetY=0;
 }
 let placed=[];
 function place([s,l,t]){
  let x=450+dlon(l-cx)*scale,y=Y(t);
  if(x<16||x>884||y<535||y>1480)return;
  let v=Math.min(205,s.length*13),u=x+v+15>885?x-v/2-11:x+v/2+11;
  if(placed.some(([b,h,z])=>Math.abs(y-h)<45&&Math.abs(u-b)<(v+z)/2+24))return;
  placed.push([u,y,v]);dot(x,y,5,'#161918');dot(x,y,3,'white');txt(s,u,y+8,22,true,'Inter',v);
 }
 for(let city of cities){if(placed.length>=8)break;if(city[3]<w*26000&&placed.length>3)break;place(city)}
 if(w<.45)locals.forEach(place);
 const end=j/30>=m.duration;
 if(!end&&!a.hidden&&Y(q.y)>510){
  const x=X(q.x),y=Y(q.y);ctx.shadowColor=a.color;ctx.shadowBlur=24;dot(x,y,16,a.color);dot(x,y,10,'white');ctx.shadowBlur=0;
  if(a.km>=16)txt('+'+fmt(a.km)+' km',clamp(x,105,795),y+55,26)
 }
 const n=fmt(q.km);let z=146;ctx.font='700 146px Inter';let nw=ctx.measureText(n).width;if(nw>630){z*=630/nw;nw=630}
 txt(n,398,271,z);txt('km',456+nw/2,270,49);
 txt(end?fmt(m.routes.length)+(m.routes.length===1?' trayecto · ':' trayectos · ')+(m.routes[0].date.slice(0,4)===a.date.slice(0,4)?'':m.routes[0].date.slice(0,4)+'–')+a.date.slice(0,4):months[+a.date.slice(5,7)-1]+' '+a.date.slice(0,4),450,341,36,false);
 txt(title||'Mi recorrido',450,432,63,true,'Lora',785);
 let pos=168+564*clamp(j/30/m.duration);
 ctx.fillStyle='#ffffff70';ctx.fillRect(168,472,564,7);ctx.fillStyle='white';ctx.fillRect(168,472,pos-168,7);dot(pos,475,10,'white');
 txt(($('online').checked?'OpenFreeMap · © OpenMapTiles · ':'')+'© OpenStreetMap contributors · Natural Earth',450,1541,18,false);
 ctx.globalAlpha=.68;
 txt('https://github.com/davidvillarreal2901/Trama',450,1568,14,false);
 ctx.globalAlpha=1;
}
