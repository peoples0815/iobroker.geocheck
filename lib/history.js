'use strict';
const WINDOW=48*3600000, HOUR=3600000, MAX_CHANGES=2048;
const labels={HOME:'Zu Hause',NEARBY:'In der Nähe',RETURNING:'Auf dem Heimweg',AWAY:'Abwesend',UNKNOWN:'Unbekannt'};
const marks={HOME:'🟩',NEARBY:'🟨',RETURNING:'🟦',AWAY:'🟥',UNKNOWN:'⬛',MIXED:'🟪',NONE:'⬜'};
function prune(r,now=Date.now()){
 if(!Array.isArray(r.history))return false;
 const cutoff=now-WINDOW;let n=0;
 while(n<r.history.length&&r.history[n].ts<=cutoff)n++;
 if(!n)return false;
 r.historyBase=r.history[n-1].status;r.history.splice(0,n);r.historyTruncated=false;return true;
}
function record(r,status,now=Date.now()){
 if(!Object.hasOwn(labels,status))return false;
 if(!Array.isArray(r.history))r.history=[];
 const last=r.history.at(-1),previous=last?.status??r.historyBase??null;
 if(previous===status)return false;
 // Never insert out of order if the host clock changed.
 const ts=Math.max(now,last?.ts??0);
 r.history.push({ts,status});
 if(r.history.length>MAX_CHANGES){r.history.splice(0,r.history.length-MAX_CHANGES);r.historyBase=null;r.historyTruncated=true;}
 return true;
}
function payload(r){return JSON.stringify({version:1,windowHours:48,baseline:r.historyBase??null,truncated:!!r.historyTruncated,changes:r.history??[]});}
function statusAt(r,ts){
 let value=r.historyBase??null;
 for(const e of r.history??[]){if(e.ts>ts)break;value=e.status;}
 return value;
}
function buckets(r,now=Date.now()){
 const from=now-WINDOW,events=r.history??[];let active=statusAt(r,from),i=0;
 while(i<events.length&&events[i].ts<=from)i++;
 const list=[];
 for(let h=0;h<48;h++){
  const start=from+h*HOUR,end=start+HOUR;
  while(i<events.length&&events[i].ts<=start){active=events[i++].status;}
  const values=new Set([active]);
  while(i<events.length&&events[i].ts<end){active=events[i++].status;values.add(active);}
  list.push(values.size>1?'MIXED':([...values][0]??'NONE'));
 }
 return list;
}
function schema(r,now=Date.now()){
 const cells=buckets(r,now),items={_intro:{type:'staticText',text:'Letzte 48 Stunden · jedes Feld = 1 Stunde',sm:12}};
 const fmt=t=>new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 for(let line=0;line<4;line++){
  const start=now-WINDOW+line*12*HOUR;
  items['_time'+line]={type:'staticText',text:fmt(start)+' – '+fmt(start+12*HOUR),sm:12};
  items['_bar'+line]={type:'staticText',text:cells.slice(line*12,line*12+12).map(x=>marks[x]).join(' '),sm:12,style:{fontSize:16}};
 }
 items._legend={type:'staticText',text:'🟩 Zu Hause · 🟨 In der Nähe · 🟦 Heimweg · 🟥 Abwesend · ⬛ Unbekannt · 🟪 Wechsel innerhalb der Stunde · ⬜ keine Daten',sm:12};
 if(r.historyTruncated)items._limit={type:'staticText',text:'Bei sehr vielen Wechseln wurden ältere Einträge begrenzt.',sm:12};
 items._title={type:'header',text:'Letzte Statuswechsel',size:3,sm:12};
 const last=(r.history??[]).slice(-20).reverse();
 if(!last.length)items._none={type:'staticText',text:'Noch keine gespeicherten Statuswechsel im Zeitraum.',sm:12};
 for(const [i,e] of last.entries())items['_event'+i]={type:'staticText',text:fmt(e.ts)+' · '+labels[e.status],sm:12};
 return {type:'panel',i18n:{},items};
}
module.exports={WINDOW,HOUR,MAX_CHANGES,record,prune,payload,buckets,schema,labels};
