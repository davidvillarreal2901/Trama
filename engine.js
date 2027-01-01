'use strict';
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),mix=(x,y,f)=>x+(y-x)*f;
const pal=['#66ffc3','#718cff','#ff9856','#fa60b8','#b8fc63','#65dfff','#ff6961','#bd84ff','#ffde59','#40f0de','#f99380'];
const months='Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' ');
const fmt=n=>Math.round(n).toLocaleString('en-US').replaceAll(',','.');
const cityLabels={'Bogota':'Bogotá','Rio de Janeiro':'Río de Janeiro','Mexico City':'Ciudad de México','Panama City':'Ciudad de Panamá'};

function geo(s){
 if(typeof s==='object')s=s?.latLng??s?.point;
 if(typeof s!=='string')return null;
 const v=s.replace(/geo:|°/g,'').split(',').map(Number);
 return v.length===2&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180?[v[1],v[0]]:null;
}
const dlon=x=>((x%360+540)%360)-180;
const distance=(a,b)=>111.195*Math.hypot(dlon(a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1]);
const degSpan=(x1,y1,x2,y2)=>{
 const c=Math.max(.2,Math.cos((y1+y2)*Math.PI/360));
 return Math.hypot(dlon(x1-x2)*c,y1-y2);
};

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
   const q=gps[h][1];if(distance(p.at(-1),q)>.025&&(!(a.km>0)||distance(q,a.start)<a.km*1.6+.6))p.push(q);
  }
  p.push(a.stop);a.p=p;
  if(!Number.isFinite(a.km)||a.km<0)a.km=p.slice(1).reduce((s,q,i)=>s+distance(q,p[i]),0);
 }
 if(!trips.length)throw Error('No encontré actividades con inicio y fin. Exporta los datos de Tus rutas desde el teléfono.');
 return trips;
}

function point(p,ds,f){
 let l=0,r=p.length-1;while(r-l>1){let m=(l+r)>>1;if(ds[m]<f)l=m;else r=m}
 const g=clamp((f-ds[l])/(ds[r]-ds[l]||1));return [mix(p[l][0],p[r][0],g),mix(p[l][1],p[r][1],g),r];
}
function track(p){
 let ds=[0];for(let j=1;j<p.length;j++)ds.push(ds.at(-1)+Math.hypot(p[j][0]-p[j-1][0],p[j][1]-p[j-1][1]));
 return ds.map(x=>x/(ds.at(-1)||1));
}

const areas=[['reg',-77,13,7,10.5],['rio',-50,-16.5,14,14],['bog',-74.37,4.91,.52,.52],['buc',-73.39,7.36,.52,.52],['sm',-74.48,11.54,.62,.62]];
for(let j=0;j<8;j++)areas.unshift(['world'+j,-180+j%4*90,90-Math.floor(j/4)*90,90,90]);
const pictures=new Map();
async function loadMaps(){
 await Promise.all([...areas.map(async ([name])=>{let im=new Image();im.src='./assets/'+name+'.jpg';await im.decode();pictures.set(name,im)}),...['700 64px Lora','700 120px Inter','36px Inter'].map(f=>document.fonts.load(f))]);
}

function matchCity(lon,lat){
 let bestMetro=-1,bestScore=Infinity,nearest=-1,nearestKm=Infinity;
 for(let k=0;k<cities.length;k++){
  const c=cities[k];
  if(Math.abs(c[2]-lat)>1.4||Math.abs(dlon(c[1]-lon))>1.8)continue;
  const km=distance([lon,lat],[c[1],c[2]]);
  if(km<nearestKm){nearestKm=km;nearest=k}
  if(km<=30){
   const score=km/Math.pow(Math.max(c[3]||0,40000),.17);
   if(score<bestScore){bestScore=score;bestMetro=k}
  }
 }
 const idx=bestMetro>=0?bestMetro:nearestKm<=135?nearest:-1;
 if(idx>=0){
  const rawName=cities[idx][0];
  return {id:'city:'+idx,name:cityLabels[rawName]||rawName,cityIndex:idx,cityLon:cities[idx][1],cityLat:cities[idx][2]};
 }
 const la=Math.abs(lat).toFixed(1)+'°'+(lat>=0?'N':'S'),lo=Math.abs(lon).toFixed(1)+'°'+(lon>=0?'E':'O');
 return {id:`coord:${Math.round(lat*4)}_${Math.round(lon*4)}`,name:`Zona ${la} ${lo}`,cityIndex:-1,cityLon:lon,cityLat:lat};
}

function buildRoutesAndCities(raw,safe){
 if(!raw?.length)return {routes:[],total:0,detected:[]};
 let total=0,last=raw[0].start[0];
 const routes=raw.map((a,i)=>{
  let p=a.p.map(([x,y])=>[last=last+dlon(x-last),y]);
  if(a.fly){
   const [[x,y],[u,v]]=p;
   p=Array.from({length:101},(_,j)=>{const f=j/100,b=.205*f*(1-f);return [mix(x,u,f)+b*(v-y),mix(y,v,f)-b*(u-x)]});
  }
  let ds=track(p),hidden=false;
  if(safe&&!a.fly){
   let start=p[0],end=p.at(-1),parts=[];
   for(let j=1;j<p.length;j++){
    let n=clamp(Math.ceil(distance(p[j-1],p[j])/.12),1,150);
    for(let k=0;k<n;k++){
     let q=[mix(p[j-1][0],p[j][0],k/n),mix(p[j-1][1],p[j][1],k/n)];
     if(distance(start,q)>.35&&distance(end,q)>.35)parts.push(q);
    }
   }
   if(parts.length>1){p=parts;ds=track(p)}else hidden=true;
  }
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for(const [x,y] of p){xmin=Math.min(x,xmin);xmax=Math.max(x,xmax);ymin=Math.min(y,ymin);ymax=Math.max(y,ymax)}
  const mx=(xmin+xmax)/2,my=(ymin+ymax)/2,cosLat=Math.max(.2,Math.cos(my*Math.PI/180));
  const urban=!a.fly&&!hidden&&(xmax-xmin)*cosLat<=.36&&(ymax-ymin)<=.36&&a.km<=65;
  const rawMid=[dlon((a.start[0]+a.stop[0])/2),(a.start[1]+a.stop[1])/2];
  const r={index:i,p,ds,hidden,fly:!!a.fly,urban,km:a.km,date:a.date,base:total,color:pal[(i*7+3)%11],xmin,xmax,ymin,ymax,mx,my,lon:dlon(mx),lat:my,rawMid,cityId:null};
  total+=a.km;
  return r;
 });

 // Pass 1: Seed micro-clusters of non-aerial visible urban routes (~0.20° radius).
 const clusters=[];
 for(const r of routes){
  if(!r.urban)continue;
  let best=null,bestD=Infinity;
  for(const c of clusters){
   const d=degSpan(r.lon,r.lat,c.lon,c.lat);
   if(d<bestD){bestD=d;best=c}
  }
  if(best&&bestD<=.21){
   const dx=dlon(r.lon-best.anchorLon);
   const nx=Math.min(best.minDx,dx),xx=Math.max(best.maxDx,dx);
   const ny=Math.min(best.minLat,r.lat),xy=Math.max(best.maxLat,r.lat);
   const cLat=Math.max(.2,Math.cos(((ny+xy)/2)*Math.PI/180));
   if((xx-nx)*cLat<=.38&&(xy-ny)<=.38){
    best.items.push(r);
    const n=best.items.length;
    best.lon=dlon(best.lon+dlon(r.lon-best.lon)/n);
    best.lat+=(r.lat-best.lat)/n;
    best.minDx=nx;best.maxDx=xx;best.minLat=ny;best.maxLat=xy;
    continue;
   }
  }
  clusters.push({anchorLon:r.lon,lon:r.lon,lat:r.lat,minDx:0,maxDx:0,minLat:r.lat,maxLat:r.lat,items:[r]});
 }

 // Pass 2: Merge adjacent urban clusters within metropolitan span (~0.35°–0.40°).
 let merged=true;
 while(merged&&clusters.length>1){
  merged=false;
  let bi=-1,bj=-1,bd=Infinity;
  for(let i=0;i<clusters.length;i++){
   for(let j=i+1;j<clusters.length;j++){
    const a=clusters[i],b=clusters[j],d=degSpan(a.lon,a.lat,b.lon,b.lat);
    if(d>.34||d>=bd)continue;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const q of a.items){const dx=dlon(q.lon-a.lon);minX=Math.min(minX,dx);maxX=Math.max(maxX,dx);minY=Math.min(minY,q.lat);maxY=Math.max(maxY,q.lat)}
    for(const q of b.items){const dx=dlon(q.lon-a.lon);minX=Math.min(minX,dx);maxX=Math.max(maxX,dx);minY=Math.min(minY,q.lat);maxY=Math.max(maxY,q.lat)}
    const cLat=Math.max(.2,Math.cos(((minY+maxY)/2)*Math.PI/180));
    if((maxX-minX)*cLat<=.40&&(maxY-minY)<=.40){bd=d;bi=i;bj=j}
   }
  }
  if(bi>=0){
   const a=clusters[bi],b=clusters[bj],na=a.items.length,nb=b.items.length,nt=na+nb;
   a.lon=dlon(a.lon+dlon(b.lon-a.lon)*(nb/nt));
   a.lat=(a.lat*na+b.lat*nb)/nt;
   a.anchorLon=a.lon;
   a.items.push(...b.items);
   a.minDx=Infinity;a.maxDx=-Infinity;a.minLat=Infinity;a.maxLat=-Infinity;
   for(const q of a.items){
    const dx=dlon(q.lon-a.anchorLon);
    a.minDx=Math.min(a.minDx,dx);a.maxDx=Math.max(a.maxDx,dx);
    a.minLat=Math.min(a.minLat,q.lat);a.maxLat=Math.max(a.maxLat,q.lat);
   }
   clusters.splice(bj,1);
   merged=true;
  }
 }

 // Pass 3: Match each cluster against `cities` and consolidate same-metropolis subclusters.
 const byId=new Map();
 for(const c of clusters){
  const match=matchCity(c.lon,c.lat);
  const prev=byId.get(match.id);
  if(prev&&degSpan(prev.lon,prev.lat,c.lon,c.lat)<=.52){
   const na=prev.items.length,nb=c.items.length,nt=na+nb;
   prev.lon=dlon(prev.lon+dlon(c.lon-prev.lon)*(nb/nt));
   prev.lat=(prev.lat*na+c.lat*nb)/nt;
   prev.items.push(...c.items);
  }else{
   let id=match.id,suffix=2;
   while(byId.has(id))id=`${match.id}#${suffix++}`;
   byId.set(id,{id,name:match.name,lon:c.lon,lat:c.lat,labelLon:match.cityLon,labelLat:match.cityLat,items:c.items.slice()});
  }
 }

 // Keep clusters with at least 2 visible urban routes, ordered by prominence.
 const detected=[];
 for(const c of byId.values()){
  if(c.items.length<2)continue;
  c.items.sort((a,b)=>a.index-b.index);
  detected.push({id:c.id,name:c.name,count:c.items.length,lon:c.lon,lat:c.lat,labelLon:c.labelLon,labelLat:c.labelLat,first:c.items[0].index,_items:c.items});
 }
 detected.sort((a,b)=>b.count-a.count||a.first-b.first);

 // Disambiguate rare duplicate display names.
 const nameCounts=new Map();
 for(const c of detected)nameCounts.set(c.name,(nameCounts.get(c.name)||0)+1);
 const seenNames=new Map();
 for(const c of detected){
  if(nameCounts.get(c.name)>1){
   const k=(seenNames.get(c.name)||0)+1;
   seenNames.set(c.name,k);
   c.name=`${c.name} (${k})`;
  }
  for(const r of c._items)r.cityId=c.id;
  delete c._items;
 }

 return {routes,total,detected};
}

function detectCities(raw,safe=false){
 return buildRoutesAndCities(raw,safe).detected;
}

function logLerp(c1,c2,t){
 const a=smooth(t),[x1,y1,w1]=c1,[x2,y2,w2]=c2;
 const v=Math.exp(mix(Math.log(w1),Math.log(w2),a));
 const f=Math.abs(w2-w1)<1e-4?a:(v-w1)/(w2-w1);
 return [mix(x1,x2,f),mix(y1,y2,f),v];
}

function boxCamera(pts,minW=.46,padX=1.34,padY=1.20){
 let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
 for(const [x,y] of pts){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}
 if(!Number.isFinite(a))return [0,0,minW];
 return [(a+b)/2,(c+d)/2,clamp(Math.max(minW,(b-a)*padX,(d-c)*padY),minW,360)];
}

function movie(raw,seconds,safe,excluded=null){
 const {routes,total,detected}=buildRoutesAndCities(raw,safe);
 const excludedSet=excluded instanceof Set?excluded:new Set(excluded||[]);
 const citiesInfo=detected.map(c=>({...c,active:!excludedSet.has(c.id)}));
 const activeIds=new Set(citiesInfo.filter(c=>c.active).map(c=>c.id));
 const cityCenter=new Map(detected.map(c=>[c.id,[c.lon,c.lat]]));

 const duration=seconds*.89,frames=Math.round(seconds*30),tStart=.15,activeTime=Math.max(1,duration-tStart);

 // Count how many multi-route runs each active city has so 1-route stays are
 // only promoted when that checked city has no >=2-route stay of its own.
 const rawRuns=[];
 let cur=null;
 const pushCur=()=>{if(cur)rawRuns.push(cur);cur=null};
 for(let idx=0;idx<routes.length;idx++){
  const r=routes[idx],cid=r.cityId&&activeIds.has(r.cityId)?r.cityId:null;
  if(cid){
   if(cur&&cur.type==='stay'&&cur.cityId===cid){
    cur.last=idx;cur.visibleCount++;
    cur.w=Math.min(cur.w,r.xmin);cur.e=Math.max(cur.e,r.xmax);
    cur.s=Math.min(cur.s,r.ymin);cur.n=Math.max(cur.n,r.ymax);
   }else{
    pushCur();
    cur={type:'stay',cityId:cid,first:idx,last:idx,visibleCount:1,w:r.xmin,e:r.xmax,s:r.ymin,n:r.ymax};
   }
  }else if(r.hidden&&!r.fly&&cur&&cur.type==='stay'){
   const ctr=cityCenter.get(cur.cityId);
   if(ctr&&degSpan(r.rawMid[0],r.rawMid[1],ctr[0],ctr[1])<=.38){
    cur.last=idx;
   }else{
    pushCur();
    cur={type:'transfer',first:idx,last:idx};
   }
  }else{
   if(cur&&cur.type==='transfer')cur.last=idx;
   else{pushCur();cur={type:'transfer',first:idx,last:idx}}
  }
 }
 pushCur();

 const hasMultiStay=new Set();
 for(const seg of rawRuns)if(seg.type==='stay'&&seg.visibleCount>=2)hasMultiStay.add(seg.cityId);

 // Demote isolated 1-trip airport/departure runs when that city already has full stays,
 // and merge adjacent transfers cleanly.
 const mergedSegs=[];
 for(const seg of rawRuns){
  const keepStay=seg.type==='stay'&&(seg.visibleCount>=2||!hasMultiStay.has(seg.cityId));
  if(keepStay){
   seg.focus=[(seg.w+seg.e)/2,(seg.s+seg.n)/2,clamp(Math.max(.115,(seg.e-seg.w)*1.35,(seg.n-seg.s)*1.20),.115,1.15)];
   mergedSegs.push(seg);
  }else{
   const prev=mergedSegs.at(-1);
   if(prev&&prev.type==='transfer')prev.last=seg.last;
   else mergedSegs.push({type:'transfer',first:seg.first,last:seg.last});
  }
 }

 // Insert a brief flyover bridge if two stays in different cities touch without a logged transfer.
 const segments=[];
 for(let s=0;s<mergedSegs.length;s++){
  const seg=mergedSegs[s];
  segments.push(seg);
  const nxt=mergedSegs[s+1];
  if(seg.type==='stay'&&nxt?.type==='stay'&&seg.cityId!==nxt.cityId){
   segments.push({type:'bridge',prevStay:seg,nextStay:nxt,anchorRoute:seg.last});
  }
 }

 const stays=segments.filter(s=>s.type==='stay');
 const transfers=segments.filter(s=>s.type!=='stay');

 // Allocate ~75% of active time to checked principal cities and ~25% to transfers.
 let stayBudget=0,transferBudget=0;
 if(stays.length&&transfers.length){
  let rawTransferCap=0;
  for(const tr of transfers){
   if(tr.type==='bridge'){rawTransferCap+=Math.min(1.4,seconds*.05);continue}
   let kmSum=0,hasFly=false;
   for(let k=tr.first;k<=tr.last;k++){kmSum+=routes[k].km;if(routes[k].fly)hasFly=true}
   const legCap=hasFly||kmSum>220?Math.max(4.5,seconds*.14):Math.min(Math.max(2.4,seconds*.08),1.1+(tr.last-tr.first+1)*.45+kmSum*.01);
   rawTransferCap+=legCap;
  }
  transferBudget=rawTransferCap>=activeTime*.22?activeTime*.25:Math.max(Math.min(activeTime*.22,rawTransferCap),Math.min(activeTime*.14,rawTransferCap));
  stayBudget=activeTime-transferBudget;
 }else if(stays.length){
  stayBudget=activeTime;
 }else{
  transferBudget=activeTime;
 }

 // Sublinear time distribution across cities (`Math.pow(count, 0.45)`) and across repeated visits.
 if(stays.length){
  const byCity=new Map();
  for(const st of stays){
   if(!byCity.has(st.cityId))byCity.set(st.cityId,[]);
   byCity.get(st.cityId).push(st);
  }
  let cityWeightSum=0;
  const cityEntries=[];
  for(const [cid,list] of byCity){
   const totVis=list.reduce((acc,s)=>acc+s.visibleCount,0);
   const cw=Math.pow(totVis,.45)*Math.pow(list.length,.18);
   cityWeightSum+=cw;
   cityEntries.push({cid,list,cw});
  }
  for(const entry of cityEntries){
   const cTime=stayBudget*(entry.cw/(cityWeightSum||1));
   let innerSum=0;
   for(const st of entry.list){st._w=Math.pow(st.visibleCount,.45);innerSum+=st._w}
   for(const st of entry.list)st.dur=cTime*(st._w/(innerSum||1));
  }
  // Ensure short-stay cities (e.g. Río) never dip below a clear readable floor when budget allows.
  const minFloor=Math.min(seconds>=28?1.25:.78,(stayBudget*.62)/stays.length);
  let deficit=0,surplusPool=0;
  for(const st of stays){
   if(st.dur<minFloor){deficit+=minFloor-st.dur;st.dur=minFloor}
   else surplusPool+=st.dur-minFloor;
  }
  if(deficit>0&&surplusPool>0){
   const scale=Math.max(0,(surplusPool-deficit)/surplusPool);
   for(const st of stays)if(st.dur>minFloor)st.dur=minFloor+(st.dur-minFloor)*scale;
  }
 }

 if(transfers.length){
  let twSum=0;
  for(const tr of transfers){
   if(tr.type==='bridge'){
    const dKm=distance([dlon(tr.prevStay.focus[0]),tr.prevStay.focus[1]],[dlon(tr.nextStay.focus[0]),tr.nextStay.focus[1]]);
    tr._w=.35+Math.pow(Math.max(10,dKm),.24)*.15;
   }else{
    let kmSum=0,vis=0,hasFly=false;
    for(let k=tr.first;k<=tr.last;k++){
     kmSum+=routes[k].km;
     if(!routes[k].hidden)vis++;
     if(routes[k].fly)hasFly=true;
    }
    tr._w=.42+Math.pow(Math.max(5,kmSum),.26)*.22+Math.pow(Math.max(1,vis),.42)*.36+(hasFly?.35:0);
   }
   twSum+=tr._w;
  }
  for(const tr of transfers)tr.dur=transferBudget*(tr._w/(twSum||1));
 }

 // Assign exact chronological timestamps [t0, t1] and internal per-route weights.
 let clock=tStart;
 for(const seg of segments){
  seg.t0=clock;
  seg.t1=clock+(seg.dur||0);
  clock=seg.t1;
  if(seg.type==='bridge')continue;
  let wSum=0;
  for(let k=seg.first;k<=seg.last;k++){
   const r=routes[k];
   const w=seg.type==='stay'
    ?(r.hidden?.05:1+.14*Math.min(3,Math.pow(Math.max(.2,r.km),.35)))
    :(r.hidden?.05:.35+Math.pow(Math.max(.5,r.km),.42)*.25+(r.fly?.65:0));
   r._sw0=wSum;wSum+=w;r._sw1=wSum;
  }
  seg.wTotal=wSum||1;
 }

 // Sample route progress state for every frame.
 const states=[];
 let segIdx=0;
 for(let j=0;j<frames;j++){
  const tSec=j/30;
  if(tSec<=tStart){
   const r0=routes[0];
   states.push({i:0,x:r0.p[0][0],y:r0.p[0][1],k:1,f:0,km:0,segIdx:0});
   continue;
  }
  if(tSec>=duration||!segments.length){
   const idx=routes.length-1,rl=routes[idx],pt=rl.p.at(-1);
   states.push({i:idx,x:pt[0],y:pt[1],k:rl.p.length-1,f:1,km:total,segIdx:Math.max(0,segments.length-1)});
   continue;
  }
  while(segIdx+1<segments.length&&segments[segIdx].t1<=tSec)segIdx++;
  const seg=segments[segIdx],span=Math.max(1e-5,seg.t1-seg.t0),u=clamp((tSec-seg.t0)/span);
  if(seg.type==='bridge'){
   const idx=seg.anchorRoute,rb=routes[idx],pt=rb.p.at(-1);
   states.push({i:idx,x:pt[0],y:pt[1],k:rb.p.length-1,f:1,km:rb.base+rb.km,segIdx});
   continue;
  }
  let uDraw=u;
  if(seg.type==='stay'){
   const lead=span>=1.1?.08:.04,tail=span>=1.1?.08:.04;
   uDraw=clamp((u-lead)/Math.max(.2,1-lead-tail));
  }else{
   uDraw=mix(u,smooth(u),.42);
  }
  const q=uDraw*seg.wTotal;
  let lo=seg.first,hi=seg.last;
  while(lo<hi){
   const mid=(lo+hi)>>1;
   if(routes[mid]._sw1<q)lo=mid+1;else hi=mid;
  }
  const a=routes[lo],f=clamp((q-a._sw0)/Math.max(1e-6,a._sw1-a._sw0)),[x,y,k]=point(a.p,a.ds,f);
  states.push({i:lo,x,y,k,f,km:a.base+a.km*f,segIdx});
 }

 // Precompute regional overview cameras for transfer/bridge segments.
 for(let s=0;s<segments.length;s++){
  const seg=segments[s];
  seg.f0=clamp(Math.round(seg.t0*30),0,frames-1);
  seg.f1=clamp(Math.round(seg.t1*30),0,frames-1);
  if(seg.type==='stay')continue;
  const prevStay=segments[s-1]?.type==='stay'?segments[s-1]:null;
  const nextStay=segments[s+1]?.type==='stay'?segments[s+1]:null;
  if(seg.type==='bridge'){
   const [x1,y1,w1]=seg.prevStay.focus,[x2,y2,w2]=seg.nextStay.focus;
   const spanW=clamp(Math.max(.52,w1,w2,Math.abs(x2-x1)*1.34,Math.abs(y2-y1)*1.22),.52,360);
   seg.overview=[(x1+x2)/2,(y1+y2)/2,spanW];
   seg.multi=false;
   continue;
  }
  let visCount=0;
  const pts=[];
  if(prevStay)pts.push([prevStay.focus[0],prevStay.focus[1]]);
  if(nextStay)pts.push([nextStay.focus[0],nextStay.focus[1]]);
  for(let k=seg.first;k<=seg.last;k++){
   const r=routes[k];
   if(!r.hidden){visCount++;pts.push([r.xmin,r.ymin],[r.xmax,r.ymax])}
  }
  if(!pts.length){
   for(let k=seg.first;k<=seg.last;k++){const r=routes[k];pts.push([r.xmin,r.ymin],[r.xmax,r.ymax])}
  }
  seg.overview=boxCamera(pts,stays.length?.46:.28,1.34,1.20);
  seg.multi=visCount>6&&(seg.t1-seg.t0)>1.8;
  if(seg.multi){
   // Regional moving track for long multi-route transfers (e.g. several unchecked cities).
   const win=20,minW=stays.length?.68:.22,sub=[];
   for(let j=seg.f0;j<=seg.f1;j++){
    const l=Math.max(seg.f0,j-win),h=Math.min(seg.f1,j+win+4),wpts=[];
    for(let z=l;z<=h;z++)wpts.push([states[z].x,states[z].y]);
    sub.push(boxCamera(wpts,minW,1.38,1.22));
   }
   let sm=sub;
   for(let pass=0;pass<2;pass++){
    sm=sm.map((_,idx)=>{
     let ax=0,ay=0,aw=0,gz=0;
     for(let h=-10;h<=10;h++){
      const [x,y,w]=sm[clamp(idx+h,0,sm.length-1)],z=1/w;
      ax+=x*z;ay+=y*z;gz+=z;aw+=Math.log(w);
     }
     return [ax/gz,ay/gz,Math.exp(aw/21)];
    });
   }
   seg.track=sm;
  }
 }

 const transferCamAt=(seg,j)=>seg.multi?seg.track[clamp(j-seg.f0,0,seg.track.length-1)]:seg.overview;

 // Build base camera trajectory with steady stays and log-space zoom-out / zoom-in transitions.
 const allPts=routes.filter(r=>!r.hidden).flatMap(r=>[[r.xmin,r.ymin],[r.xmax,r.ymax]]);
 const all=boxCamera(allPts.length?allPts:routes.flatMap(r=>[[r.xmin,r.ymin],[r.xmax,r.ymax]]),.16,1.34,1.16);

 let cams=new Array(frames);
 for(let j=0;j<frames;j++){
  const tSec=j/30;
  if(!segments.length){cams[j]=all.slice();continue}
  const sIdx=states[j].segIdx,seg=segments[sIdx];
  if(seg.type==='stay'){
   let cam=seg.focus.slice();
   const prev=segments[sIdx-1],next=segments[sIdx+1];
   const settleIn=prev?Math.min(.24,(seg.t1-seg.t0)*.14):0;
   const leadOut=next?Math.min(.14,(seg.t1-seg.t0)*.09):0;
   if(prev&&tSec<seg.t0+settleIn){
    const boundary=logLerp(transferCamAt(prev,prev.f1),seg.focus,.74);
    cam=logLerp(boundary,seg.focus,(tSec-seg.t0)/Math.max(1e-4,settleIn));
   }else if(next&&tSec>seg.t1-leadOut){
    const boundary=logLerp(seg.focus,transferCamAt(next,next.f0),.24);
    cam=logLerp(seg.focus,boundary,(tSec-(seg.t1-leadOut))/Math.max(1e-4,leadOut));
   }
   cams[j]=cam;
  }else{
   const dT=Math.max(1e-4,seg.t1-seg.t0);
   const prevStay=segments[sIdx-1]?.type==='stay'?segments[sIdx-1]:null;
   const nextStay=segments[sIdx+1]?.type==='stay'?segments[sIdx+1]:null;
   const base=transferCamAt(seg,j);
   if(seg.type==='bridge'){
    const mid=seg.t0+dT*.5;
    const startCam=logLerp(seg.prevStay.focus,base,.24);
    const endCam=logLerp(base,seg.nextStay.focus,.74);
    cams[j]=tSec<=mid
     ?logLerp(startCam,base,(tSec-seg.t0)/Math.max(1e-4,dT*.5))
     :logLerp(base,endCam,(tSec-mid)/Math.max(1e-4,dT*.5));
   }else{
    const rampOut=prevStay?Math.min(.52,dT*.38):0;
    const rampIn=nextStay?Math.min(.56,dT*.40):0;
    let cam=base.slice();
    if(prevStay&&tSec<seg.t0+rampOut){
     const startCam=logLerp(prevStay.focus,transferCamAt(seg,seg.f0),.24);
     cam=logLerp(startCam,base,(tSec-seg.t0)/Math.max(1e-4,rampOut));
    }else if(nextStay&&tSec>seg.t1-rampIn){
     const endCam=logLerp(transferCamAt(seg,seg.f1),nextStay.focus,.74);
     cam=logLerp(base,endCam,(tSec-(seg.t1-rampIn))/Math.max(1e-4,rampIn));
    }
    // Keep the active route tip comfortably framed during high-speed flights/highways.
    const q=states[j],ar=routes[q.i];
    if(tSec<duration&&!ar.hidden){
     const needW=Math.max(cam[2],Math.abs(q.x-cam[0])*2.38,(q.y-cam[1])*2.12,(cam[1]-q.y)*1.92);
     if(needW>cam[2])cam=[mix(cam[0],q.x,.18),mix(cam[1],q.y,.18),Math.min(360,needW)];
    }
    cams[j]=cam;
   }
  }
 }

 // Gentle symmetric log-space polish (±4 frames = ±0.13s) for C2-continuous zoom curves without drifting steady holds.
 const weights=[1,2,3,4,5,4,3,2,1];
 cams=cams.map((_,j)=>{
  let ax=0,ay=0,aw=0,gz=0,wSum=0;
  for(let h=-4;h<=4;h++){
   const wt=weights[h+4],[x,y,w]=cams[clamp(j+h,0,frames-1)],z=wt/w;
   ax+=x*z;ay+=y*z;gz+=z;aw+=Math.log(w)*wt;wSum+=wt;
  }
  return [ax/gz,ay/gz,Math.exp(aw/wSum)];
 });

 // Apply intro settle and final full-map reveal in screen-consistent log space.
 states.forEach((q,j)=>{
  const tSec=j/30,[x,y,w]=cams[j];
  const uOut=smooth((tSec-duration)/(seconds*.085));
  const [ox,oy,ow]=logLerp([x,y,w],all,uOut);
  const intro=1+.46*(1-smooth(tSec/1.05));
  q.cam=[ox,oy,Math.min(365,ow*intro)];
 });

 let previewFrame=Math.floor(frames*(stays.length?.5:.265));
 if(stays.length){
  const targetT=duration*.5;
  let bestStay=stays[0],bestDist=Infinity;
  for(const st of stays){
   const mid=(st.t0+st.t1)*.5,d=Math.abs(mid-targetT);
   if(d<bestDist){bestDist=d;bestStay=st}
  }
  previewFrame=clamp(Math.round((bestStay.t0+(bestStay.t1-bestStay.t0)*.72)*30),0,frames-1);
 }

 return {
  total,states,routes,seconds,duration,frames,previewFrame,cities:citiesInfo,
  stats:{
   stays:stays.length,
   transfers:transfers.length,
   stayShare:activeTime>0?stayBudget/activeTime:0,
   transferShare:activeTime>0?transferBudget/activeTime:0
  }
 };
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
  ctx.globalAlpha=alpha;ctx.drawImage(pictures.get(n),X(l),Y(t),b*scale+.3,h*scale+.3);
 }
 ctx.globalAlpha=1;if(loaded)streets.draw(ctx,q.cam,X,Y);ctx.lineJoin='round';ctx.lineCap='round';
 const paths=[];
 for(let i=0;i<=q.i;i++){
  const r=m.routes[i];if(r.hidden||X(r.xmin)>905||X(r.xmax)<-5||Y(r.ymax)>1605||Y(r.ymin)<-5||i!==q.i&&r.km<w*.1)continue;
  let path=new Path2D();let end=i===q.i?q.k:r.p.length;
  for(let h=0;h<end;h++){let z=r.p[h];path.lineTo(X(z[0]),Y(z[1]))}
  if(i===q.i)path.lineTo(X(q.x),Y(q.y));
  paths.push([path,r.color]);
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
 let placed=[],placedNames=new Set();
 function place([s,l,t]){
  const label=cityLabels[s]||s;
  if(placedNames.has(label))return;
  let x=450+dlon(l-cx)*scale,y=Y(t);
  if(x<16||x>884||y<535||y>1480)return;
  let v=Math.min(205,label.length*13),u=x+v+15>885?x-v/2-11:x+v/2+11;
  if(placed.some(([b,h,z])=>Math.abs(y-h)<45&&Math.abs(u-b)<(v+z)/2+24))return;
  placed.push([u,y,v]);placedNames.add(label);dot(x,y,5,'#161918');dot(x,y,3,'white');txt(label,u,y+8,22,true,'Inter',v);
 }
 for(const c of m.cities||[]){if(placed.length>=6)break;if(c.active)place([c.name,c.labelLon??c.lon,c.labelLat??c.lat])}
 for(let city of cities){if(placed.length>=8)break;if(city[3]<w*26000&&placed.length>3)break;place(city)}
 if(w<.45)locals.forEach(place);
 const end=j/30>=m.duration;
 if(!end&&!a.hidden&&Y(q.y)>510){
  const x=X(q.x),y=Y(q.y);ctx.shadowColor=a.color;ctx.shadowBlur=24;dot(x,y,16,a.color);dot(x,y,10,'white');ctx.shadowBlur=0;
  if(a.km>=16)txt('+'+fmt(a.km)+' km',clamp(x,105,795),y+55,26);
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
