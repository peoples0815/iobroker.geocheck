// GeoCheck: read-only native ioBroker web component. No network connection of its own.
const LABELS={HOME:'Zu Hause',NEARBY:'In der Nähe',RETURNING:'Auf dem Heimweg',AWAY:'Abwesend',UNKNOWN:'Unbekannt',NONE:'Keine Daten'};
const COLORS={HOME:'#31965b',NEARBY:'#e2b349',RETURNING:'#4b88c9',AWAY:'#d36d6d',UNKNOWN:'#87929c',NONE:'#c2cbd4'};
const STATUS_TEXT={HOME:'#247643',NEARBY:'#936008',RETURNING:'#245e95',AWAY:'#a84040',UNKNOWN:'#657382'};
const DARK_TEXT={HOME:'#83d7a2',NEARBY:'#ffd477',RETURNING:'#9bc7ff',AWAY:'#ffa2a2',UNKNOWN:'#c6cfd8'};
const SOURCES={GPS:'GPS',WIFI:'WLAN',BOTH:'GPS + WLAN',NONE:'Keine'};
const HOUR=3600000;
const valid=s=>Object.prototype.hasOwnProperty.call(LABELS,s)&&s!=='NONE';
export function segments(payload,hours,now=Date.now()){
 const from=now-(hours===24?24:48)*HOUR;
 if(!payload||payload.version!==1||!Array.isArray(payload.changes)||payload.changes.length>2048)return [{from,to:now,status:'NONE'}];
 let current=valid(payload.baseline)?payload.baseline:'NONE',cursor=from;
 const result=[];
 const changes=payload.changes.filter(x=>x&&Number.isFinite(x.ts)&&valid(x.status)).sort((a,b)=>a.ts-b.ts);
 for(const e of changes){
  if(e.ts<=from){current=e.status;continue;}
  if(e.ts>now)break;
  if(e.status===current)continue;
  if(e.ts>cursor)result.push({from:cursor,to:e.ts,status:current});
  current=e.status;cursor=e.ts;
 }
 if(now>cursor)result.push({from:cursor,to:now,status:current});
 return result;
}
class GeoCheckHistory extends HTMLElement {
 constructor(){
  super();this.attachShadow({mode:'open'});this._settings={};this._socket=null;this._theme=null;
  this._subscriptions=[];this._generation=0;this._values={};this._resident=null;this._timer=null;this._renderQueued=false;
 }
 set socket(v){if(this._socket!==v){this._socket=v;this._start();}}
 get socket(){return this._socket;}
 set settings(v){const next=v||{},oidChanged=next.oid!==this._settings.oid;this._settings=next;if(oidChanged)this._start();else this.render();}
 get settings(){return this._settings;}
 set theme(v){this._theme=v;this.render();}
 get theme(){return this._theme;}
 set editMode(v){this._editMode=v;this.render();}
 connectedCallback(){
  for(const name of ['socket','settings','theme','editMode'])if(Object.prototype.hasOwnProperty.call(this,name)){
   const value=this[name];delete this[name];this[name]=value;
  }
  this._start();
  if(!this._timer)this._timer=setInterval(()=>this.render(),60000);
 }
 disconnectedCallback(){this._stop();clearInterval(this._timer);this._timer=null;}
 _stop(){
  this._generation++;
  for(const sub of this._subscriptions){
   try{Promise.resolve(sub.socket[sub.unsubscribe](sub.id,sub.callback)).catch(()=>{});}catch{}
  }
  this._subscriptions=[];
 }
 _redraw(){
  if(this._renderQueued)return;
  this._renderQueued=true;queueMicrotask(()=>{this._renderQueued=false;if(this.isConnected)this.render();});
 }
 _start(){
  this._stop();this._values={};this._resident=null;this.render();
  if(!this.isConnected||!this._socket||!this._settings.oid)return;
  const oid=String(this._settings.oid);
  if(!/^geocheck\.\d+\.residents\.[A-Za-z0-9_-]+\.history$/.test(oid))return;
  const base=oid.slice(0,-'.history'.length);
  for(const suffix of ['history','status','available','last_seen','source'])void this._watch(base+'.'+suffix,'State',v=>{this._values[suffix]=v?.val??null;});
  void this._watch(base,'Object',v=>{this._resident=v??null;});
  void this._watch('system.adapter.'+base.split('.').slice(0,2).join('.')+'.alive','State',v=>{this._values.alive=v?.val??null;});
 }
 async _watch(id,kind,apply){
  const socket=this._socket,generation=this._generation,unsubscribe='unsubscribe'+kind;
  let received=false;
  const callback=(changed,value)=>{if(generation===this._generation&&changed===id){received=true;apply(value);this._redraw();}};
  this._subscriptions.push({socket,id,callback,unsubscribe});
  try{
   await socket['subscribe'+kind](id,callback);
   if(generation!==this._generation){await socket[unsubscribe](id,callback);return;}
   const value=await socket['get'+kind](id);
   if(!received&&generation===this._generation){apply(value);this._redraw();}
  }catch{if(generation===this._generation){apply(null);this._redraw();}}
 }
 render(){
  if(!this.shadowRoot)return;
  const root=this.shadowRoot;root.replaceChildren();
  const style=document.createElement('style');style.textContent=`
    :host{display:block;width:100%;height:100%;box-sizing:border-box;font:inherit;color:inherit}
    .panel{border:1px solid var(--gc-border, #a4a9ad66);border-radius:10px;background:var(--gc-paper,transparent);color:var(--gc-text,inherit);box-sizing:border-box;padding:13px;width:100%;height:100%;display:flex;flex-direction:column;gap:9px;overflow:auto}
    .head{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:600;min-height:48px}
    .avatar{width:48px;height:48px;border-radius:50%;object-fit:cover;flex-shrink:0;background:#c8d6df}
    .initial{display:grid;place-items:center; color:#174c70;font-size:20px}
    .identity{min-width:0;display:flex;flex-direction:column;gap:4px;overflow-wrap:anywhere}
    .minor{font-size:11px;opacity:.75;font-weight:400}.online{display:flex;gap:6px;align-items:center;font-size:12px;font-weight:500}
    .status{border-radius:6px;padding:6px 10px;font-weight:600;font-size:15px;display:flex;align-items:center;gap:7px;min-height:34px;box-sizing:border-box}.presence{font-weight:400;font-size:11px;margin-left:auto;text-align:right}
    .facts{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.65fr);gap:7px 5px;font-size:12px}
    .factvalue{text-align:right;font-weight:500;overflow-wrap:anywhere}.historyhead{display:flex;justify-content:space-between;font-size:12px;font-weight:600;border-top:1px solid var(--gc-border,#a4a9ad66);padding-top:8px}
    .track{display:flex;height:12px;min-height:12px;border-radius:3px;overflow:hidden}
    .segment{height:100%;min-width:0;box-sizing:border-box}.ticks{display:flex;justify-content:space-between;gap:3px;font-size:9px;opacity:.78}
    .legend{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:10px}.entry{display:flex;align-items:center;gap:4px}
    .dot{width:9px;height:9px;border-radius:50%;flex-shrink:0}.summary{display:flex;gap:6px;flex-wrap:wrap;font-size:10px;opacity:.8}
  `;root.append(style);
  const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
  const panel=el('div','panel');root.append(panel);
  const theme=this._theme;
  if(theme&&typeof theme==='object'){
   if(theme.paper)panel.style.setProperty('--gc-paper',theme.paper);
   if(theme.divider)panel.style.setProperty('--gc-border',theme.divider);
   if(theme.text)panel.style.setProperty('--gc-text',theme.text);
  }
  const native=this._resident?.native??{},common=this._resident?.common??{};
  const commonName=typeof common.name==='string'?common.name:(common.name?.de||common.name?.en);
  const person=this._settings.heading||commonName||String(this._settings.oid||'').split('.').at(-2)||'GeoCheck';
  const picture=native.profileImage;
  const head=el('div','head');
  if(typeof picture==='string'&&picture.length<=2850&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(picture)){
   const avatar=el('img','avatar');avatar.src=picture;avatar.alt='Profilbild';head.append(avatar);
  }else head.append(el('div','avatar initial',person.slice(0,1).toUpperCase()));
  const identity=el('div','identity');identity.append(el('div','',person));
  const parts=String(native.cardSummary||'').split(' · '),stale=this._values.alive===false,reception=stale?'Nicht aktuell':parts[0]||'Kein Empfang';
  const line=el('div','online'),light=el('span','dot');light.style.backgroundColor=reception==='Online'?COLORS.HOME:reception==='Offline'?COLORS.AWAY:COLORS.UNKNOWN;
  line.append(light,el('span','',reception),el('span','minor','· '+(parts[1]||'—')));identity.append(line);head.append(identity);panel.append(head);
  const status=!stale&&valid(this._values.status)?this._values.status:'UNKNOWN';
  const statusBox=el('div','status'),dark=theme?.type==='dark'||theme?.mode==='dark'||theme?.themeType==='dark';statusBox.style.backgroundColor=COLORS[status]+(dark?'25':'20');statusBox.style.color=(dark?DARK_TEXT:STATUS_TEXT)[status];const statusDot=el('span','dot');statusDot.style.backgroundColor='currentColor';statusBox.append(statusDot,el('span','',LABELS[status]),el('span','presence','Anwesend: '+(status==='HOME'?'Ja':status==='UNKNOWN'?'Unklar':'Nein')));panel.append(statusBox);
  const facts=el('div','facts');const fact=(name,value)=>facts.append(el('span','minor',name),el('span','factvalue',value));
  const seen=new Date(this._values.last_seen||'');
  fact('Quelle',stale?'—':SOURCES[this._values.source]??'—');
  fact('Letzte Meldung',Number.isFinite(seen.getTime())?seen.toLocaleString('de-DE'):'—');
  if(this._settings.showTelegramId!==false&&parts[2]&&/^\d+$/.test(parts[2]))fact('Telegram-ID','•'.repeat(Math.max(4,parts[2].length-3))+parts[2].slice(-3));
  panel.append(facts);
  const hours=String(this._settings.hours)==='24'?24:48,now=Date.now(),from=now-hours*HOUR;
  const hh=el('div','historyhead');hh.append(el('span','','Anwesenheitsverlauf'),el('span','minor',hours+' h'));panel.append(hh);
  let p=null;try{p=typeof this._values.history==='string'?JSON.parse(this._values.history):this._values.history;}catch{}
  const intervals=segments(p,hours,now),track=el('div','track');
  track.setAttribute('role','img');track.setAttribute('aria-label','Anwesenheitsverlauf der letzten '+hours+' Stunden');
  const duration={};
  const fmt=t=>new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  for(const x of intervals){
   const part=el('div','segment');part.style.backgroundColor=COLORS[x.status];part.style.flexBasis=((x.to-x.from)/(now-from)*100)+'%';
   part.title=fmt(x.from)+' – '+fmt(x.to)+' · '+LABELS[x.status];track.append(part);
   duration[x.status]=(duration[x.status]||0)+(x.to-x.from);
  }
  panel.append(track);
  const ticks=el('div','ticks');for(let i=0;i<5;i++)ticks.append(el('span','',hours===24?new Date(from+i*(now-from)/4).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):fmt(from+i*(now-from)/4)));panel.append(ticks);
  const legend=el('div','legend');
  for(const key of Object.keys(LABELS)){
   const entry=el('div','entry'),dot=el('span','dot');dot.style.backgroundColor=COLORS[key];entry.append(dot,el('span','',LABELS[key]));legend.append(entry);
  }panel.append(legend);
  if(!p)panel.append(el('span','minor',this._settings.oid?'Keine Historie verfügbar.':'Bitte einen GeoCheck-Historien-Datenpunkt auswählen.'));
  else if(p.truncated)panel.append(el('span','minor','Viele Statuswechsel: ältere Einträge begrenzt.'));
 }
}
if(!customElements.get('geocheck-history'))customElements.define('geocheck-history',GeoCheckHistory);
