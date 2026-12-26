// GeoCheck native JSONConfig remote. Uses the Admin host's React and MUI singletons;
// no framework bundle, external assets, separate login or own socket.
import {segments} from '../webcomponents/history.js';
let scope={};
export function init(shared={}){scope=shared;}
async function shared(name){
 const entries=Object.entries(scope[name]||{}).filter(([,v])=>typeof v?.get==='function')
 .sort(([a,x],[b,y])=>Number(!!y.loaded)-Number(!!x.loaded)||b.localeCompare(a,undefined,{numeric:true}));
 if(!entries.length)throw Error('ioBroker Admin stellt '+name+' nicht zur Verfügung. Standardverwaltung verwenden.');
 const factory=await entries[0][1].get();return factory();
}
export async function get(name){
 if(name!=='./Components'&&name!=='Components')throw Error('Unknown GeoCheck component '+name);
 const reactModule=await shared('react'),React=reactModule.default?.createElement?reactModule.default:reactModule;
 const materialModule=await shared('@mui/material'),M=materialModule.default?.Button?materialModule.default:materialModule;
 return ()=>({default:{Residents:makeResidents(React,M),AppDownload:makeAppDownload(React,M)}});
}
const LABEL={HOME:'Zu Hause',NEARBY:'In der Nähe',RETURNING:'Auf dem Heimweg',AWAY:'Abwesend',UNKNOWN:'Unbekannt',NONE:'Keine Daten'};
const COLOR={HOME:'#31965b',NEARBY:'#e2b349',RETURNING:'#4b88c9',AWAY:'#d36d6d',UNKNOWN:'#87929c',NONE:'#c2cbd4'};
const SOURCE={GPS:'GPS',WIFI:'WLAN',BOTH:'GPS + WLAN',NONE:'Keine'};
const PHASE={creating:'Sendebot fehlt',invited:'QR bereit',pending:'Freigabe ausstehend',approved:'Freigegeben',suspended:'Gesperrt',expired:'Einladung abgelaufen',revoked:'Widerrufen',upgradeRequired:'V3-Neuregistrierung erforderlich'};
const ACTION={creationLink:'Bot-Erstellung anzeigen',sendCreationChat:'Telegram-Anfrage senden',retryBotSetup:'Übernahme erneut versuchen',attach:'Sendebot-Token zuordnen',qr:'QR anzeigen',approve:'Freigeben',suspend:'Sperren',resume:'Entsperren',rotate:'Neu registrieren',revoke:'Widerrufen',delete:'Löschen',issue:'Neue Einladung'};
const CONFIRM={approve:'Sendebot-ID mit dem Bewohner abgleichen und freigeben?',suspend:'Bewohner vorübergehend sperren?',rotate:'Bisherigen Schlüssel dauerhaft widerrufen und Bewohner neu registrieren?',revoke:'Schlüssel endgültig widerrufen?',delete:'Bewohner und alle zugehörigen GeoCheck-Datenpunkte unwiderruflich löschen?'};
const HOUR=3600000;
const date=t=>t&&Number.isFinite(Number(t))?new Date(Number(t)).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
const shortDate=t=>new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const time=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
const validPhoto=s=>typeof s==='string'&&s.length<=2850&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
const validQr=s=>typeof s==='string'&&s.length<2000000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
export function telegramAppLink(link){
 const u=new URL(link);
 if(u.origin!=='https://t.me'||!/^\/newbot\/[A-Za-z0-9_]{5,32}\/[A-Za-z0-9_]{5,32}$/.test(u.pathname)||!u.searchParams.get('name'))throw Error('Ungültiger Telegram-Link.');
 const [, ,manager,username]=u.pathname.split('/');
 return 'tg://newbot?'+new URLSearchParams({manager,username,name:u.searchParams.get('name')}).toString().replace(/\+/g,'%20');
}
export async function copyCreationLink(link,nav=globalThis.navigator,doc=globalThis.document){
 try{if(nav?.clipboard?.writeText){await nav.clipboard.writeText(link);return true;}}catch{}
 // ioBroker may run on plain HTTP, where the modern Clipboard API is unavailable.
 if(!doc?.body)return false;
 const previous=doc.activeElement,field=doc.createElement('textarea');
 field.value=link;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none;';
 // Keep focus inside the MUI dialog when present.
 const parent=previous?.closest?.('[role="dialog"]')||doc.body;
 parent.appendChild(field);field.focus();field.select();
 try{return doc.execCommand('copy')===true;}catch{return false;}finally{field.remove();previous?.focus?.();}
}
const validPerson=s=>/^[A-Za-z0-9_-]{1,48}$/.test(String(s));
function request(socket,namespace,command,message,ms){
 let timer;
 return Promise.race([Promise.resolve().then(()=>socket.sendTo(namespace,command,message)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Zeitüberschreitung. GeoCheck-Instanz prüfen; vor einer erneuten Aktion aktualisieren.')),ms);})]).finally(()=>clearTimeout(timer));
}
const statusText=(s,dark)=>({HOME:dark?'#83d7a2':'#247643',NEARBY:dark?'#ffd477':'#936008',RETURNING:dark?'#9bc7ff':'#245e95',AWAY:dark?'#ffa2a2':'#a84040',UNKNOWN:dark?'#c6cfd8':'#657382'}[s]||'inherit');
function mask(id){if(!id)return '—';const v=String(id);return '•'.repeat(Math.max(4,v.length-3))+v.slice(-3);}
export function makeResidents(R,M){
 const h=R.createElement,{useState,useEffect,useRef,useCallback}=R;
 const {Button,IconButton,Dialog,DialogTitle,DialogContent,DialogActions,TextField,Menu,MenuItem,Alert,Tooltip}=M;
 const dot=(color,size=7)=>h('span',{style:{display:'inline-block',width:size,height:size,borderRadius:'50%',background:color,flexShrink:0}});
 function Card({row,now,hours,setHours,palette,dark,onMenu,busy,stale}){
  const c=row.status in COLOR&&row.status!=='NONE'&&!stale?row.status:'UNKNOWN';
  const fg=statusText(c,dark),muted=palette.text?.secondary||'#677582',border=palette.divider||'#dce3e9';
  const reception=stale?'Nicht aktuell':row.reception||'Kein Empfang';
  const from=now-hours*HOUR,history=segments(row.history,hours,now);
  const labelStyle={color:muted,fontSize:12},valueStyle={fontSize:12,textAlign:'right',minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'};
  const fact=(label,value)=>[h('span',{key:label,style:labelStyle},label),h('span',{key:label+'-v',style:valueStyle,title:value},value)];
  return h('article',{style:{boxSizing:'border-box',border:'1px solid '+border,borderRadius:10,padding:13,width:320,maxWidth:'100%',height:280,background:palette.background?.paper||'transparent',display:'flex',flexDirection:'column',gap:9,boxShadow:dark?'none':'0 1px 3px #172a3b09'}},
   h('div',{style:{display:'flex',alignItems:'center',gap:10,minHeight:48}},
    validPhoto(row.profileImage)?h('img',{src:row.profileImage,alt:'Profilbild',style:{height:48,width:48,borderRadius:'50%',objectFit:'cover',flexShrink:0}}):h('div',{style:{height:48,width:48,borderRadius:'50%',display:'grid',placeItems:'center',background:palette.primary?.main||'#17476d',color:palette.primary?.contrastText||'#fff',fontSize:20,fontWeight:600,flexShrink:0}},row.person.slice(0,1).toUpperCase()),
    h('div',{style:{minWidth:0,flex:1}},
     h('div',{style:{fontSize:17,fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'},title:row.person},row.person),
     h('div',{style:{display:'flex',gap:5,alignItems:'center',flexWrap:'wrap',fontSize:11,lineHeight:'14px',color:muted,marginTop:4}},
      dot(reception==='Online'?COLOR.HOME:reception==='Offline'?COLOR.AWAY:COLOR.UNKNOWN),h('span',{style:{color:reception==='Online'?statusText('HOME',dark):muted,fontWeight:600}},reception),h('span',null,'·'),h('span',null,PHASE[row.phase]||'Unbekannt'))),
    h(IconButton,{size:'small',disabled:busy||stale,onClick:e=>onMenu(e,row),'aria-label':'Bewohner verwalten: '+row.person,style:{alignSelf:'flex-start',padding:3}},h('span',{style:{fontSize:23,lineHeight:'22px'}},'⋮'))),
   h('div',{style:{borderRadius:6,background:COLOR[c]+(dark?'25':'20'),color:fg,display:'flex',alignItems:'center',gap:8,padding:'6px 10px',minHeight:34,boxSizing:'border-box'}},dot(fg,8),h('strong',{style:{fontSize:15}},LABEL[c]),h('span',{style:{fontSize:11,marginLeft:'auto',textAlign:'right'}},'Anwesend: '+(stale?'Unklar':c==='HOME'?'Ja':c==='UNKNOWN'?'Unklar':'Nein'))),
   h('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1.65fr)',alignItems:'center',rowGap:7,columnGap:5,lineHeight:'15px'}},
    ...fact('Quelle',stale?'—':SOURCE[row.source]||'—'),...fact('Letzte Meldung',date(row.lastSeen)),...fact(row.transport==='bot'?'Sendebot':'Telegram-ID',row.senderBot?'@'+row.senderBot:mask(row.telegramId))),
   h('div',{style:{borderTop:'1px solid '+border,paddingTop:9,marginTop:1}},
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,fontSize:12,fontWeight:600}},h('span',null,'Anwesenheitsverlauf'),h('select',{value:String(hours),onChange:e=>setHours(Number(e.target.value)),'aria-label':'Zeitraum für '+row.person,style:{font:'inherit',fontWeight:400,color:muted,background:palette.background?.paper,border:'none',cursor:'pointer',padding:0}},h('option',{value:'24'},'24 h'),h('option',{value:'48'},'48 h'))),
    h('div',{role:'img','aria-label':'Statusverlauf der letzten '+hours+' Stunden',style:{display:'flex',height:12,borderRadius:3,overflow:'hidden',marginTop:7}},
     ...history.map((p,i)=>h('div',{key:i,title:shortDate(p.from)+' – '+shortDate(p.to)+' · '+LABEL[p.status],style:{height:12,flex:'0 0 '+(Math.max(0,p.to-p.from)/(now-from)*100)+'%',background:COLOR[p.status],boxSizing:'border-box'}}))),
    h('div',{style:{display:'flex',justifyContent:'space-between',color:muted,fontSize:10,marginTop:5}},...Array.from({length:5},(_,i)=>h('span',{key:i},hours===24?time(from+(now-from)*i/4):shortDate(from+(now-from)*i/4)))),
    row.history?.truncated&&h('div',{style:{fontSize:10,color:muted,marginTop:4}},'Älteste Einträge begrenzt.')));
 }
 function Residents(props){
  const socket=props.socket||props.oContext?.socket;
  const instance=props.instance??props.oContext?.instance;
  const namespace='geocheck.'+String(instance);
  const theme=props.theme||props.oContext?.theme||{};
  const palette=theme.palette||{},dark=(palette.mode||props.themeType)==='dark';
  const [rows,setRows]=useState([]),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[stale,setStale]=useState(true),[now,setNow]=useState(Date.now()),[periods,setPeriods]=useState({});
  const tokenInput=useRef('');const [copyFeedback,setCopyFeedback]=useState('');
  const [menu,setMenu]=useState(null),[dialog,setDialog]=useState(null),[person,setPerson]=useState(''),[dialogError,setDialogError]=useState('');
  const update=useRef(()=>{}),alive=useRef(false),actionBusy=useRef(false),generation=useRef(0);
  useEffect(()=>{
   ++generation.current;alive.current=true;actionBusy.current=false;setBusy(false);setLoaded(false);setStale(true);setError('');setRows([]);setMenu(null);setDialog(null);
   if(!socket||!/^geocheck\.\d+$/.test(namespace)){setError('ioBroker-Verbindung oder Instanz nicht verfügbar.');return ()=>{alive.current=false;};}
   let gone=false,inFlight=false,dirty=false,delay=null;
   const pattern=namespace+'.residents.*',aliveId='system.adapter.'+namespace+'.alive',subscriptions=[];
   const refresh=async()=>{
    if(gone)return;if(inFlight){dirty=true;return;}inFlight=true;
    try{
     const answer=await request(socket,namespace,'cardsOverview',{},12000);
     if(gone)return;
     if(!answer||answer.error||!Array.isArray(answer.residents))throw Error(answer?.error||'Keine Antwort von GeoCheck. Instanz starten.');
     setRows(answer.residents.filter(r=>r&&validPerson(r.person)));setError('');setStale(false);setLoaded(true);setNow(Date.now());
    }catch(e){if(!gone){setError(e.message||'GeoCheck nicht erreichbar.');setStale(true);setLoaded(true);}}
    finally{inFlight=false;if(dirty&&!gone){dirty=false;schedule();}}
   };
   function schedule(){if(gone)return;clearTimeout(delay);delay=setTimeout(refresh,200);}
   const watch=(kind,id,cb)=>{
    const sub='subscribe'+kind,unsub='unsubscribe'+kind;
    if(typeof socket[sub]!=='function'||typeof socket[unsub]!=='function')return;
    subscriptions.push([unsub,id,cb]);
    try{Promise.resolve(socket[sub](id,cb)).then(()=>{if(gone)return socket[unsub](id,cb);}).catch(()=>{});}catch{}
   };
   watch('Object',pattern,schedule);watch('State',pattern,schedule);
   watch('State',aliveId,(_id,state)=>{if(state?.val===false&&!gone)setStale(true);schedule();});
   update.current=refresh;void refresh();
   const timer=setInterval(()=>{setNow(Date.now());void refresh();},60000);
   return ()=>{gone=true;alive.current=false;clearInterval(timer);clearTimeout(delay);update.current=()=>{};
    for(const [fn,id,cb] of subscriptions)try{Promise.resolve(socket[fn](id,cb)).catch(()=>{});}catch{}};
  },[socket,namespace]);
  const open=(d)=>{setMenu(null);setDialogError('');setCopyFeedback('');setDialog(d);};
  const creatingPerson=dialog?.kind==='createBot'?dialog.person:null;
  useEffect(()=>{
   if(!creatingPerson)return;
   const timer=setInterval(()=>void update.current(),5000);
   return ()=>clearInterval(timer);
  },[creatingPerson]);
  const currentCreation=creatingPerson?rows.find(r=>r.person===creatingPerson):null;
  const creationReady=currentCreation?.phase==='invited';
  const creationPending=!currentCreation||currentCreation.phase==='creating';
  const creationInfo=currentCreation||dialog||{};
  const stage=creationInfo.creationStage||'waiting';
  const recognized=['recognized','configuring','failed'].includes(stage);
  const sent=creationInfo.chatState==='sent';

  const run=async(action,row,newPerson)=>{
   if(actionBusy.current||stale)return;
   const gen=generation.current;actionBusy.current=true;setBusy(true);setDialogError('');
   try{
    const reply=await request(socket,namespace,'cardsAction',{action,person:row?.person||newPerson,
     ...(row?{revision:row.revision,telegramId:row.telegramId}:{}),...(CONFIRM[action]?{confirm:'JA'}:{}),...(action==='attach'?{token:tokenInput.current}:{})},45000);
    if(!alive.current||generation.current!==gen)return;
    if(!reply||reply.error)throw Error(reply?.error||'Keine Antwort von GeoCheck.');
    if(reply.createLink){
     if(!/^https:\/\/t\.me\/newbot\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\?name=/.test(reply.createLink))throw Error('Ungültiger Telegram-Link.');
     if(!validQr(reply.creationQr))throw Error('Erstellungs-QR konnte nicht geladen werden. Bitte erneut öffnen.');
     open({kind:'createBot',title:'Sendebot erstellen – '+reply.person,person:reply.person,link:reply.createLink,appLink:telegramAppLink(reply.createLink),creationQr:reply.creationQr,name:reply.requestedBot,expires:reply.creatorExpires,chatState:reply.chatState,chatAvailable:reply.chatAvailable,chatError:reply.chatError,chatRetryAt:reply.chatRetryAt,creationStage:reply.creationStage,creationError:reply.creationError});
    }else if(reply.qr){
     if(!validQr(reply.qr))throw Error('Ungültiger QR-Code. Bitte erneut anzeigen.');
     open({kind:'qr',title:'Einladung für '+(reply.person||row?.person||newPerson),qr:reply.qr,expires:reply.expires});
    }else open({kind:'message',title:'GeoCheck',message:reply.result||'Aktion ausgeführt.'});
   }catch(e){if(alive.current&&generation.current===gen)open({kind:'message',title:'Aktion nicht bestätigt',message:e.message||'Unbekannter Fehler.',error:true});}
   finally{tokenInput.current='';if(alive.current&&generation.current===gen){actionBusy.current=false;setBusy(false);void update.current();}}
  };
  const choose=(action,row)=>{
   if(action==='attach'){tokenInput.current='';open({kind:'attach',row,title:'Separaten Sendebot zuordnen'});return;}
   if(action==='details'){open({kind:'details',row,title:'Bewohner – '+row.person});return;}
   if(CONFIRM[action])open({kind:'confirm',action,row,title:ACTION[action]+' – '+row.person});
   else{setMenu(null);void run(action,row);}
  };
  const disabled=busy||stale;
  const close=()=>{if(!busy)setDialog(null);};
  return h('div',{style:{width:'100%',boxSizing:'border-box',padding:'8px 0 16px',color:palette.text?.primary||'inherit'}},
   h('div',{style:{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center',marginBottom:16}},
    h(Button,{variant:'contained',size:'small',disabled,onClick:()=>{setPerson('');open({kind:'new',title:'Bewohner hinzufügen'});}},'＋  Bewohner hinzufügen'),
    h(Button,{variant:'outlined',size:'small',disabled:busy,onClick:()=>void update.current()},'↻  Aktualisieren')),
   error&&h(Alert,{severity:'warning',style:{marginBottom:12}},error+' Die Standardverwaltung steht als Rückfalloption zur Verfügung.'),
   !loaded&&!error&&h('div',{style:{padding:12}},'Bewohner werden geladen …'),
   loaded&&!rows.length&&!error&&h('div',{style:{padding:'12px 0'}},'Noch keine Bewohner vorhanden.'),
   h('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'flex-start',justifyContent:'flex-start',gap:16}},
    ...rows.map(row=>h(Card,{key:row.person,row,now,hours:periods[row.person]===48?48:24,setHours:v=>setPeriods(p=>({...p,[row.person]:v})),palette,dark,stale,busy,onMenu:(e,r)=>setMenu({anchor:e.currentTarget,row:r})}))),
   rows.length>0&&h('div',{style:{display:'flex',flexWrap:'wrap',gap:'6px 15px',marginTop:10,fontSize:11,color:palette.text?.secondary||'#6b7682'}},
    ...Object.keys(LABEL).map(k=>h('span',{key:k,style:{display:'flex',alignItems:'center',gap:4}},dot(COLOR[k],8),LABEL[k]))),
   h(Menu,{anchorEl:menu?.anchor||null,open:!!menu,onClose:()=>setMenu(null)},
    ...(menu?[h(MenuItem,{key:'details',onClick:()=>choose('details',menu.row)},'Details / Historie'),...(menu.row.actions||[]).filter(a=>ACTION[a]).map(a=>h(MenuItem,{key:a,onClick:()=>choose(a,menu.row),style:a==='delete'||a==='revoke'?{color:palette.error?.main}:{}},ACTION[a]))]:[])),
   h(Dialog,{open:!!dialog,onClose:close,fullWidth:true,maxWidth:['details','qr'].includes(dialog?.kind)?'sm':'xs'},
    h(DialogTitle,null,dialog?.title||'GeoCheck'),
    h(DialogContent,null,
     dialog?.kind==='new'&&h(R.Fragment,null,h(TextField,{label:'Bewohnername',autoFocus:true,fullWidth:true,margin:'dense',value:person,onChange:e=>setPerson(e.target.value),error:!!person&&!validPerson(person.trim()),helperText:'1–48 Zeichen: Buchstaben, Ziffern, _ oder -',onKeyDown:e=>{if(e.key==='Enter'&&validPerson(person.trim()))void run('issue',null,person.trim());}})),
     dialog?.kind==='confirm'&&h(R.Fragment,null,h('p',null,CONFIRM[dialog.action]),dialog.action==='approve'&&h(Alert,{severity:'info'},'Telegram-ID: '+dialog.row.telegramId),['rotate','revoke','delete'].includes(dialog.action)&&h(Alert,{severity:'warning'},'Dies kann eine erneute Einrichtung in der App erforderlich machen.')),
     dialog?.kind==='createBot'&&h(R.Fragment,null,
      h('strong',null,'1 · Sendebot in Telegram erstellen'),
      creationPending&&!recognized&&h(R.Fragment,null,
       sent?h(Alert,{severity:'success',style:{marginTop:8}},'Anfrage im Telegram-Chat des Administrators zugestellt. Dort „Sendebot erstellen“ wählen und den vorgeschlagenen Benutzernamen bestätigen.'):
       h(Alert,{severity:creationInfo.chatState==='failed'?'warning':'info',style:{marginTop:8}},creationInfo.chatError||(creationInfo.chatAvailable?'Telegram-Anfrage wird vorbereitet.':'Für die direkte Anfrage die Telegram-ID des Administrators in den Einstellungen hinterlegen und den Empfangsbot in Telegram einmal starten.')),
       creationInfo.chatAvailable&&currentCreation&&h(Button,{size:'small',variant:'outlined',disabled:disabled||now<Number(creationInfo.chatRetryAt||0),onClick:()=>void run('sendCreationChat',currentCreation)},sent?'Anfrage erneut senden':'Telegram-Anfrage senden')),
      creationPending&&!recognized&&h('details',{open:!sent,style:{marginTop:12}},
       h('summary',{style:{cursor:'pointer',fontWeight:600}},'Alternative: QR-Code / Link'),
       h('p',null,'Mit der normalen Smartphone-Kamera des Administrators scannen (nicht mit GeoCheck). Link in Telegram öffnen und die Erstellung bestätigen.'),
       h('img',{src:dialog.creationQr,alt:'QR-Code für den Telegram-Sendebot-Erstellungslink',style:{width:'100%',maxWidth:270,display:'block',margin:'0 auto',imageRendering:'pixelated',background:'#fff',borderRadius:6}}),
       h('p',{style:{fontSize:12,overflowWrap:'anywhere'}},'Vorgeschlagener Name: @'+dialog.name+' · nicht ändern. Gültig bis '+date(dialog.expires)),
       h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h(Button,{component:'a',href:dialog.appLink,variant:'contained'},'Telegram öffnen'),h(Button,{component:'a',href:dialog.link,target:'_blank',rel:'noopener noreferrer',variant:'outlined'},'Browser öffnen'),h(Button,{variant:'outlined',onClick:async()=>setCopyFeedback(await copyCreationLink(dialog.link)?'Link kopiert. In Telegram unter „Gespeicherte Nachrichten“ einfügen.':'Kopieren nicht möglich. Link unten markieren und manuell kopieren.')} ,'Link kopieren')),
       h('input',{readOnly:true,value:dialog.link,onFocus:e=>e.target.select(),'aria-label':'Telegram-Erstellungslink',style:{boxSizing:'border-box',marginTop:10,width:'100%',padding:8,font:'inherit',fontSize:12,border:'1px solid '+(palette.divider||'#ddd'),borderRadius:4,background:palette.background?.paper||'transparent',color:'inherit'}}),
       copyFeedback&&h('p',{role:'status',style:{fontSize:12}},copyFeedback)),
      h('hr',{style:{border:'none',borderTop:'1px solid '+(palette.divider||'#ddd'),margin:'16px 0'}}),
      h('strong',null,'2 · GeoCheck einrichten'),
      creationReady?h(Alert,{severity:'success',style:{marginTop:8}},'Sendebot erkannt! Der persönliche GeoCheck-Einrichtungs-QR ist bereit.'):
      creationPending?h(R.Fragment,null,
       h(Alert,{severity:stage==='failed'?'warning':'info',style:{marginTop:8}},stage==='failed'?creationInfo.creationError||'Übernahme fehlgeschlagen. Keinen weiteren Bot erstellen.':recognized?'Sendebot erkannt. Übernahme und Konfiguration laufen …':'Warte auf Telegram-Bestätigung. Status wird automatisch alle 5 Sekunden geprüft.'),
       stage==='failed'&&currentCreation&&h(Button,{variant:'contained',size:'small',disabled,onClick:()=>void run('retryBotSetup',currentCreation)},'Übernahme erneut versuchen')):
      h(Alert,{severity:'warning',style:{marginTop:8}},'Aktueller Status: '+(PHASE[currentCreation?.phase]||'Unbekannt')+'. Bitte Bewohnerliste prüfen.'),
      h(Button,{size:'small',disabled:busy,onClick:()=>void update.current()},'Status prüfen')),
     dialog?.kind==='attach'&&h(R.Fragment,null,h('p',null,'Nur einen neuen, separaten Bot-Token aus BotFather verwenden. Niemals den Empfangsbot-Token.'),h(TextField,{label:'Sendebot-Token',type:'password',fullWidth:true,autoComplete:'off',onChange:e=>{tokenInput.current=e.target.value;}})),
     dialog?.kind==='qr'&&h(R.Fragment,null,h('p',null,'Persönlichen QR-Code mit GeoCheck scannen. Nicht öffentlich teilen.'),h('img',{src:dialog.qr,alt:'Persönlicher Einrichtungs-QR-Code',style:{width:'100%',maxWidth:480,display:'block',margin:'0 auto',imageRendering:'pixelated'}}),h('p',null,'Gültig bis '+date(dialog.expires)),h('p',null,'In der App Verbindungstest ausführen, anschließend die Telegram-ID prüfen und hier freigeben.')),
     dialog?.kind==='message'&&h(Alert,{severity:dialog.error?'error':'success'},dialog.message),
     dialog?.kind==='details'&&h(R.Fragment,null,h('p',null,'Telegram-ID: '+(dialog.row.telegramId||'—')),h('p',null,'Registrierung: '+(PHASE[dialog.row.phase]||'Unbekannt')),h('strong',null,'Letzte Statuswechsel (48 Stunden)'),
      ...((dialog.row.history?.changes||[]).slice(-20).reverse().map((e,i)=>h('div',{key:i,style:{padding:'4px 0',borderBottom:'1px solid '+(palette.divider||'#ddd')}},date(e.ts)+' · '+(LABEL[e.status]||'Unbekannt')))),!dialog.row.history?.changes?.length&&h('p',null,'Noch keine Historie vorhanden.')),
     dialogError&&h(Alert,{severity:'error'},dialogError)),
    h(DialogActions,null,
     h(Button,{onClick:close,disabled:busy},dialog?.kind==='new'||dialog?.kind==='confirm'?'Abbrechen':'Schließen'),
     dialog?.kind==='createBot'&&creationReady&&h(Button,{variant:'contained',disabled,onClick:()=>void run('qr',currentCreation)},'GeoCheck-QR anzeigen'),
     dialog?.kind==='new'&&h(Button,{variant:'contained',disabled:disabled||!validPerson(person.trim()),onClick:()=>void run('issue',null,person.trim())},'Sendebot vorbereiten'),
     dialog?.kind==='attach'&&h(Button,{variant:'contained',disabled,onClick:()=>void run('attach',dialog.row)},'Zuordnen'),
     dialog?.kind==='confirm'&&h(Button,{variant:'contained',color:dialog.action==='delete'||dialog.action==='revoke'?'error':'primary',disabled,onClick:()=>void run(dialog.action,dialog.row)},ACTION[dialog.action]))));
 }
 return Residents;
}

const RELEASE_URL='https://github.com/peoples0815/GeoCheck/releases/latest';
const APK_URL=RELEASE_URL+'/download/GeoCheck.apk';
export function makeAppDownload(R,M){
 const h=R.createElement,{useState,useEffect}=R,{Button,Alert}=M;
 return function AppDownload(props){
  const socket=props.socket||props.oContext?.socket,instance=props.instance??props.oContext?.instance;
  const namespace='geocheck.'+String(instance),palette=(props.theme||props.oContext?.theme)?.palette||{};
  const [release,setRelease]=useState(null),[feedback,setFeedback]=useState('');
  useEffect(()=>{
   let active=true;setRelease(null);
   if(!socket||!/^geocheck\.\d+$/.test(namespace)){setRelease({state:'offline'});return;}
   request(socket,namespace,'appRelease',{},11000).then(result=>{
    if(active)setRelease(result&&!result.error?result:{state:'offline'});
   }).catch(()=>{if(active)setRelease({state:'offline'});});
   return ()=>{active=false;};
  },[socket,namespace]);
  const paper=palette.background?.paper||'transparent',border=palette.divider||'#dce3e9',muted=palette.text?.secondary||'#687582';
  const displayVersion=release&&/^\d+\.\d+\.\d+$/.test(release.version||'')?'V'+release.version:'—';
  const available=release?.state==='available',missing=['missingApk','unavailable'].includes(release?.state);
  const info=!release?'GitHub-Version wird geprüft …':release.stale?'Letzter bekannter Stand – GitHub derzeit nicht erreichbar.':
   available?'APK veröffentlicht.':missing?'Noch kein öffentlich abrufbares Release mit GeoCheck.apk. Zuerst eine Version auf GitHub veröffentlichen.':
    'Versionsabfrage nicht verfügbar. Der Link bleibt unverändert. Instanz starten oder GitHub direkt öffnen.';
  const linkProps={target:'_blank',rel:'noopener noreferrer',component:'a'};
  const line=(label,value)=>h('div',{style:{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',padding:'8px 0',borderBottom:'1px solid '+border}},h('span',{style:{color:muted}},label),h('strong',{style:{fontWeight:500}},value));
  return h('section',{style:{padding:'10px 0',boxSizing:'border-box',maxWidth:900}},
   h('div',{style:{display:'flex',gap:12,alignItems:'center',marginBottom:16}},
    h('img',{src:new URL('../geocheck.svg',import.meta.url).href,alt:'',width:48,height:48}),
    h('div',null,h('h2',{style:{fontSize:21,margin:0,fontWeight:600}},'GeoCheck für Android'),h('div',{style:{color:muted,marginTop:4}},'Installation und Aktualisierung'))),
   h('div',{style:{display:'flex',flexWrap:'wrap',gap:24,alignItems:'flex-start',padding:16,border:'1px solid '+border,borderRadius:10,background:paper}},
    h('div',{style:{flex:'0 1 270px',minWidth:0,textAlign:'center'}},
     h('img',{src:new URL('../geocheck-download.png',import.meta.url).href,alt:'Permanenter QR-Code zum Download der GeoCheck-APK',style:{width:'100%',maxWidth:270,height:'auto',display:'block',margin:'0 auto',imageRendering:'pixelated',background:'#fff',borderRadius:6}}),
     h('div',{style:{fontSize:12,color:muted,marginTop:6}},'Mit der Smartphone-Kamera scannen')),
    h('div',{style:{flex:'1 1 290px',minWidth:0,fontSize:14}},
     h('h3',{style:{fontSize:17,margin:'2px 0 8px'}},'Aktuelle Android-Version'),
     line('Veröffentlichte Version',displayVersion),
     line('Veröffentlichung',release?.published?date(Date.parse(release.published)):'—'),
     line('Adapter-Kompatibilität','GeoCheck V3.0.1 empfohlen'),
     h('p',{style:{lineHeight:1.55,margin:'12px 0'}},'Der QR-Code verweist dauerhaft auf die neueste veröffentlichte APK. Bei einem signierten Update bleiben die Einstellungen und die Registrierung erhalten.'),
     h(Alert,{severity:available&&!release.stale?'success':missing?'warning':'info',style:{marginBottom:12}},info),
     h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
      h(Button,{...linkProps,href:APK_URL,variant:'contained'},'APK herunterladen'),
      h(Button,{...linkProps,href:RELEASE_URL,variant:'outlined'},'Release / Änderungen'),
      h(Button,{variant:'outlined',onClick:async()=>setFeedback(await copyCreationLink(APK_URL)?'Download-Link kopiert.':'Kopieren nicht möglich. Link unten markieren.')} ,'Link kopieren')),
     h('input',{readOnly:true,value:APK_URL,onFocus:e=>e.target.select(),'aria-label':'Dauerhafter APK-Download-Link',style:{boxSizing:'border-box',marginTop:10,width:'100%',padding:8,font:'inherit',fontSize:12,border:'1px solid '+border,borderRadius:4,background:paper,color:'inherit'}}),
     feedback&&h('p',{role:'status',style:{margin:'6px 0'}},feedback))),
   h('p',{style:{color:muted,fontSize:13,lineHeight:1.55}},'Dieser öffentliche Download-QR enthält keine persönlichen Daten. Für die Einrichtung eines Bewohners den separaten Einrichtungs-QR unter „Bewohner“ verwenden.'),
   h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
    h(Button,{...linkProps,href:'https://github.com/peoples0815/GeoCheck',size:'small'},'GitHub-Repository'),
    h(Button,{...linkProps,href:'https://github.com/peoples0815/GeoCheck#readme',size:'small'},'Bedienungsanleitung')));
 };
}
