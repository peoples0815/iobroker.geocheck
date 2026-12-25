'use strict';
const {DeviceManagement}=require('@iobroker/dm-utils');
const P=require('./protocol');
const phaseNames={invited:'QR bereit',pending:'Freigabe ausstehend',approved:'Freigegeben',suspended:'Gesperrt',expired:'Einladung abgelaufen',revoked:'Widerrufen'};
const statusNames={HOME:'Zu Hause',NEARBY:'In der Nähe',RETURNING:'Auf dem Heimweg',AWAY:'Abwesend',UNKNOWN:'Unbekannt'};
const text=(label,more={})=>({type:'staticText',text:label,sm:12,...more});
const form=items=>({type:'panel',i18n:{},items});
const allowed=o=>!!o?.callback&&/^system\.adapter\.admin\.\d+$/.test(o.from||'')&&(!o.user||o.user==='system.user.admin');
const fail=message=>({error:{code:403,message}});
class ResidentManager extends DeviceManagement{
 constructor(adapter){super(adapter);this.originOwners=new Map();}
 // dm-utils accepts any message by default. Restrict its entry point before the library handles it.
 onMessage(o){
  if(typeof o?.command!=='string'||!o.command.startsWith('dm:'))return;
  if(!allowed(o)){if(o.callback&&/^system\.adapter\.admin\.\d+$/.test(o.from||''))this.adapter.sendTo(o.from,o.command,fail('Nur das ioBroker-Administratorkonto darf Bewohner verwalten.'),o.callback);return;}
  if(!this.adapter.ready||this.adapter.closed){this.adapter.sendTo(o.from,o.command,fail('GeoCheck-Instanz ist nicht bereit.'),o.callback);return;}
  const owner=o.from+'|'+(o.user||'');
  if(['dm:actionProgress','dm:deviceLoadProgress'].includes(o.command)){
   const origin=o.message?.origin,entry=this.originOwners.get(origin);
   if(!entry||entry.owner!==owner||entry.expires<Date.now()){this.adapter.sendTo(o.from,o.command,fail('Dieser Dialog ist abgelaufen oder gehört zu einer anderen Sitzung.'),o.callback);return;}
   entry.expires=Date.now()+900000;
  }else if(['dm:instanceAction','dm:deviceAction','dm:loadDevices'].includes(o.command)){
   for(const [id,entry] of this.originOwners)if(entry.expires<Date.now())this.originOwners.delete(id);
   this.originOwners.set(o._id,{owner,expires:Date.now()+900000});
  }
  super.onMessage(o);
 }
 getInstanceInfo(){
  return {apiVersion:'v3',smallCards:true,identifierLabel:'Registrierung / Telegram-ID',actions:[
   {id:'addResident',icon:'add',title:'Bewohner hinzufügen',description:'Persönlichen Einrichtungs-QR-Code erzeugen',handler:context=>this.add(context)},
   {id:'refreshResidents',icon:'refresh',title:'Aktualisieren',handler:()=>({refresh:'devices'})}
  ]};
 }
 async loadDevices(context){
  const list=[...this.adapter.records.values()].sort((a,b)=>a.person.localeCompare(b.person,'de'));
  context.setTotalDevices(list.length);for(const r of list)context.addDevice(this.card(r));
 }
 getDeviceInfo(id){const r=this.adapter.records.get(id);if(!r)throw Error('Bewohner nicht gefunden. Bitte aktualisieren.');return this.card(r);}
 getDeviceStatus(id){const r=this.adapter.records.get(id);return r?this.card(r).status:{};}
 card(r){
  const actions=[];const add=(id,icon,label,command,confirmation)=>actions.push({id,icon,title:label,description:label,handler:(id,context)=>this.run(context,id,command,confirmation)});
  if(r.phase==='invited')add('showQr','qrcode','QR anzeigen','qr');
  if(r.phase==='pending')add('approve','user','Freigeben','approve');
  if(r.phase==='approved')add('suspend','stop','Sperren','suspend','Bewohner vorübergehend sperren?');
  if(r.phase==='suspended')add('resume','play','Entsperren','resume');
  if(['revoked','expired'].includes(r.phase))add('issueAgain','qrcode','Neue Einladung','issue');
  else add('rotate','pairDevice','Neu registrieren','rotate','Bisherigen Schlüssel widerrufen und Bewohner neu registrieren?');
  if(!['revoked','expired'].includes(r.phase))add('revoke','unpairDevice','Widerrufen','revoke','Schlüssel endgültig widerrufen?');
  add('deleteResident','delete','Löschen','delete','Bewohner und seine GeoCheck-Datenpunkte unwiderruflich löschen?');
  return {id:r.person,name:r.person,identifier:phaseNames[r.phase]+(r.telegramId?' · '+r.telegramId:''),
   model:{stateId:this.adapter.namespace+'.residents.'+r.person+'.status',mapping:statusNames},
   status:r.phase==='approved'?{}:{warning:phaseNames[r.phase]},hasDetails:true,actions};
 }
 getDeviceDetails(id){
  const r=this.adapter.records.get(id);if(!r)throw Error('Bewohner nicht gefunden.');
  return {id,schema:form({
   _phase:text('Registrierung: '+phaseNames[r.phase]),
   _telegram:text('Telegram-ID: '+(r.telegramId||'—')),
   _status:{type:'state',label:'Anwesenheitsstatus',oid:this.adapter.namespace+'.residents.'+id+'.status',foreign:true,control:'text',sm:6},
   _source:{type:'state',label:'Quelle',oid:this.adapter.namespace+'.residents.'+id+'.source',foreign:true,control:'text',sm:6},
   _seen:text('Letzte Meldung: '+(r.lastSeen?new Date(r.lastSeen).toLocaleString('de-DE'):'—')),
   ...(r.phase==='invited'?{_expiry:text('Einladung gültig bis: '+new Date(r.expires).toLocaleString('de-DE'))}:{})
  })};
 }
 async add(context){
  try{
   const data=await context.showForm(form({person:{type:'text',label:'Bewohnername',sm:12,maxLength:48,validator:'/^[A-Za-z0-9_-]{1,48}$/.test(data.person || "")',validatorNoSaveOnError:true,validatorErrorText:'1–48 Buchstaben, Ziffern, _ oder -.'}}),{title:'Bewohner hinzufügen',data:{person:''}});
   if(!data)return {refresh:'none'};
   const name=String(data.person||'').trim();if(!P.validName(name))throw Error('Bitte gültigen Bewohnernamen eintragen.');
   return await this.run(context,name,'issue',null);
  }catch(e){await context.showMessage(e.message||'Einladung konnte nicht erstellt werden.');return {refresh:'none'};}
 }
 async run(context,id,command,confirmation){
  try{
   const original=this.adapter.records.get(id);
   const request={person:id};
   if(command==='approve'){
    if(!original||original.phase!=='pending')throw Error('Keine offene Registrierungsanfrage vorhanden.');
    const telegramId=original.telegramId;
    if(!await context.showConfirmation('Telegram-ID '+telegramId+' für '+id+' freigeben? Identität mit dem Bewohner abgleichen.'))return {refresh:'none'};
    request.telegramId=telegramId;
   }else if(confirmation){
    if(!await context.showConfirmation(id+': '+confirmation))return {refresh:'none'};
    request.confirm='JA';
   }
   const result=await this.adapter.serial(async()=>{
    if(!this.adapter.ready||this.adapter.closed)throw Error('Instanz nicht bereit.');
    // Never apply a stale approval or destructive action to a replacement registration.
    if(original&&this.adapter.records.get(id)!==original)throw Error('Registrierung wurde zwischenzeitlich geändert. Liste aktualisieren.');
    const result=await this.adapter.command(command,request);
    if(result.qr)result.payload=P.qr(this.adapter.records.get(id));
    return result;
   });
   if(result.payload){
    // Native qrCode renderer accepts the raw payload; staticImage would prepend the adapter URL to a data URI.
    await context.showForm(form({
     _intro:text('Den persönlichen QR-Code mit GeoCheck scannen. Nur dem vorgesehenen Bewohner zeigen.'),
     _qr:{type:'qrCode',data:result.payload,size:320,level:'M',sm:12},
     _expiry:text('Gültig bis '+new Date(result.expires).toLocaleString('de-DE')),
     _next:text('In der App Verbindungstest ausführen, anschließend hier die Telegram-ID prüfen und freigeben.')
    }),{title:'Einladung für '+id,ignoreApplyDisabled:true});
   }else if(result.result)await context.showMessage(result.result);
   return {refresh:'devices'};
  }catch(e){await context.showMessage(e.message||'Aktion fehlgeschlagen.');return {refresh:'devices'};}
 }
}
module.exports={ResidentManager,allowed};
