'use strict';
const utils=require('@iobroker/adapter-core');
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),P=require('./lib/protocol'),H=require('./lib/history'),M=require('./lib/managed');
class GeoCheck extends utils.Adapter{
 constructor(options={}){
  super({...options,name:'geocheck'});this.records=new Map();this.cardSummaries=new Map();this.historyValues=new Map();this.profileValues=new Map();this.offset=0;this.geoClosing=false;this.queue=Promise.resolve();this.bot='';this.telegramConnected=false;this.geoReady=false;this.requests=new Set();this.lastError='Telegram-Empfang noch nicht bestätigt.';this.lastWarning='';this.lastWarnAt=0;this.nextIdReplyAt=0;
  this.on('ready',()=>this.start().catch(()=>this.log.error('GeoCheck konnte nicht gestartet werden. Systemschlüssel und gespeicherte Bewohnerdaten prüfen.')));
  this.on('message',o=>this.admin(o));
  this.appRelease=require('./lib/app-release').createReleaseLookup();
  this.on('unload',cb=>{this.geoClosing=true;clearInterval(this.timer);for(const request of this.requests)request.abort();this.cancelWait?.();try{this.setStateAsync('info.connection',false,true).catch(()=>{});}catch{}cb();});
 }
 serial(fn){const next=this.queue.then(fn);this.queue=next.catch(()=>{});return next;}
 async start(){
  await this.setStateAsync('info.connection',false,true);
  const secret=(await this.getForeignObjectAsync('system.config'))?.native?.secret;
  if(typeof secret!=='string'||secret.length<8)throw Error('secret');
  this.storeKey=crypto.createHash('sha256').update('GeoCheck:'+this.namespace+':'+secret).digest();
  const dir=utils.getAbsoluteInstanceDataDir(this);await fs.mkdir(dir,{recursive:true,mode:0o700});this.file=path.join(dir,'residents.enc');
  try{const b=await fs.readFile(this.file);const d=crypto.createDecipheriv('aes-256-gcm',this.storeKey,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));const data=JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]));
   this.offset=data.offset||0;this.records=new Map(data.records.map(r=>[r.person,r]));
  }catch(e){if(e.code!=='ENOENT')throw e;}
  await this.setObjectNotExistsAsync('residents',{type:'channel',common:{name:'Bewohner'},native:{}});
  // Retire old Telegram-user registrations before publishing any status or accepting traffic.
  let retired=0;
  for(const r of this.records.values()){
   if(r.transport==='bot'||r.transport==='retired')continue;
   r.transport='retired';
   if(!['revoked','expired'].includes(r.phase))r.phase='upgradeRequired';
   r.status='UNKNOWN';r.source='NONE';
   if(Array.isArray(r.history)||r.lastSeen)H.record(r,'UNKNOWN');
   r.telegramId=null;r.key='';r.invite='';delete r.kid;delete r.household;delete r.check;
   retired++;
  }
  let interrupted=false;
  for(const r of this.records.values())if(r.phase==='creating'){
   if(r.recognizedBotId&&['recognized','configuring'].includes(r.creationStage)){r.creationStage='failed';r.creationError='Übernahme durch Adapter-Neustart unterbrochen. Bitte Übernahme erneut versuchen.';interrupted=true;}
   if(r.chatState==='sending'){r.chatState='failed';r.chatError='Versand durch Neustart unterbrochen. Telegram prüfen, bei Bedarf erneut senden.';interrupted=true;}
  }
  if(retired||interrupted)await this.save();
  if(retired)this.log.warn(retired+' alte GeoCheck-Registrierung(en) deaktiviert. GeoCheck V3 mit neuem QR-Code einrichten.');
  await this.expire();
  let initialized=false;
  for(const r of this.records.values()){
   if(r.phase==='approved'&&!Array.isArray(r.history)){initialized=H.record(r,r.status)||initialized;}
   await this.publish(r);
  }
  if(initialized)await this.save();
  if(this.geoClosing)return;
  const {ResidentManager}=require('./lib/resident-manager');this.dm=new ResidentManager(this);this.geoReady=true;
  this.timer=setInterval(()=>this.serial(()=>this.expire()).catch(()=>this.log.error('Statusprüfung fehlgeschlagen.')),15000);
  this.poll().catch(()=>this.log.error('Telegram-Abfrage gestoppt.'));
  this.log.warn('GeoCheck nur für Komfortautomation verwenden, nicht für Alarm oder Zutrittssteuerung.');
 }
 async save(){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',this.storeKey,iv);const data=Buffer.concat([c.update(JSON.stringify({offset:this.offset,records:[...this.records.values()]})),c.final()]);const tmp=this.file+'.tmp';await fs.writeFile(tmp,Buffer.concat([iv,c.getAuthTag(),data]),{mode:0o600});await fs.rename(tmp,this.file);}
 async api(method,body={},timeout=15000,token=this.config.token){
  if(this.geoClosing)throw Error('Adapter wird beendet.');
  if(!/^\d+:[A-Za-z0-9_-]+$/.test(token||''))throw Object.assign(Error('Bot-Token fehlt oder hat ein ungültiges Format.'),{code:401});
  const controller=new AbortController();this.requests.add(controller);const timer=setTimeout(()=>controller.abort(),timeout);
  try{
   let response;try{response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});}
   catch{throw Error('Telegram-Netzwerkverbindung oder Zeitüberschreitung. Internetzugang/DNS prüfen.');}
   let j;try{j=await response.json();}catch{throw Error('Telegram liefert keine gültige Antwort (HTTP '+response.status+').');}
   if(!response.ok||!j.ok){
    const code=Number(j.error_code||response.status);
    const msg=code===401||code===404?'Bot-Token ungültig. Token bei BotFather prüfen.':code===409?(String(j.description).toLowerCase().includes('webhook')?'Telegram-Konflikt (409): Webhook aktiv. Ein Bot kann nicht gleichzeitig Webhook und GeoCheck-Polling verwenden.':'Telegram-Konflikt (409): Eine weitere Instanz fragt denselben Bot ab. Nur GeoCheck darf ihn abrufen.'):code===429?'Telegram-Sendelimit erreicht (429).':('Telegram-API-Fehler (HTTP '+code+').');
    throw Object.assign(Error(msg),{code,retryAfter:Number(j.parameters?.retry_after)||0});
   }return j.result;
  }finally{clearTimeout(timer);this.requests.delete(controller);}
 }
 wait(ms){return new Promise(resolve=>{const t=setTimeout(()=>{this.cancelWait=null;resolve();},ms);this.cancelWait=()=>{clearTimeout(t);this.cancelWait=null;resolve();};});}
 async poll(){
  while(!this.geoClosing){
   try{
    if(!this.bot){const me=await this.api('getMe');if(!me?.is_bot||!me.username)throw Error('Token gehört nicht zu einem gültigen Telegram-Bot.');this.bot=me.username;this.centralId=String(me.id);this.log.info('Telegram-Bot erkannt: @'+this.bot+' – warte auf Empfangsbestätigung.');}
    this.log.debug?.('Telegram: Nachrichtenabruf gestartet.');
    const list=await this.api('getUpdates',{offset:this.offset,timeout:25,allowed_updates:['message','managed_bot']},35000);
    if(this.geoClosing)return;if(!Array.isArray(list))throw Error('Telegram-Empfang liefert ungültige Daten.');
    this.log.debug?.('Telegram: Nachrichtenabruf erfolgreich ('+list.length+' Updates).');
    if(!this.telegramConnected){await this.setStateAsync('info.connection',true,true);this.log.info('Telegram-Empfang aktiv: @'+this.bot);}
    this.telegramConnected=true;this.lastError='';this.lastWarning='';
    for(const u of list){if(this.geoClosing)return;await this.serial(async()=>{if(u.update_id<this.offset)return;if(u.managed_bot){try{await M.update(this,u.managed_bot);}catch{this.log.warn('Verwalteter Sendebot konnte nicht übernommen werden. Bitte erneut einladen oder Token manuell zuordnen.');}}else await this.process(u.message);this.offset=u.update_id+1;await this.save();});}
   }catch(e){
    if(this.geoClosing)return;this.telegramConnected=false;await this.setStateAsync('info.connection',false,true).catch(()=>{});
    this.lastError=e.message||'Telegram-Empfang gestört.';
    if(this.lastError!==this.lastWarning||Date.now()-this.lastWarnAt>300000){this.log.warn(this.lastError);this.lastWarning=this.lastError;this.lastWarnAt=Date.now();}
    if(e.code===401||e.code===404)this.bot='';
    await this.wait(Math.max(10000,Math.min(3600000,(e.retryAfter||0)*1000)));
   }
  }
 }
 async process(m){
  // ID discovery does not grant any permission. Only reply to the originating private account.
  if(m?.chat?.type==='private'&&m.from?.is_bot===false&&m.chat.id===m.from.id&&M.validId(m.from.id)&&typeof m.text==='string'&&/^\/id(?:@[A-Za-z0-9_]+)?$/i.test(m.text.trim())){
   let owner;try{owner=M.adminId(this);}catch{return;}
   if((!owner||owner===String(m.from.id))&&Date.now()>=this.nextIdReplyAt){
    this.nextIdReplyAt=Date.now()+10000;
    try{await this.api('sendMessage',{chat_id:m.from.id,text:'Deine Telegram-ID: '+m.from.id+'\nDiese ID kann der Administrator in ioBroker unter GeoCheck → Einstellungen eintragen. Das ist keine Freigabe und ändert keine Berechtigung.'},10000);}catch{this.log.warn('Telegram-ID-Antwort konnte nicht gesendet werden.');}
   }
   return;
  }
  if(m?.managed_bot_created?.bot&&m.chat?.type==='private'&&m.from?.is_bot===false&&m.chat.id===m.from.id){
   try{await M.update(this,{user:m.from,bot:m.managed_bot_created.bot});}catch{this.log.warn('Telegram-Bot-Erstellung konnte nicht übernommen werden. Bitte Bewohnerstatus prüfen.');}
   return;
  }
  if(m?.from?.is_bot!==true||typeof m.text!=='string'||!m.text.startsWith(P.PREFIX+'|'))return;
  const kid=m.text.split('|')[1],r=[...this.records.values()].find(x=>x.kid===kid);
  const old=r?.status,oldPhase=r?.phase,result=P.handle(r,m);if(!result)return;
  if(result.kind==='status'){H.record(r,r.status,r.lastSeen);H.prune(r);}
  await this.save();
  if(result.kind==='profile'){
   await this.publishProfile(r);
   try{await this.api('sendMessage',{chat_id:'@'+r.senderBot,text:P.profileAck(r,result.hash)});}catch{this.log.warn('Profilbild-Bestätigung konnte nicht gesendet werden.');}
   return;
  }
  if(result.kind==='pending'){await this.publish(r);if(oldPhase!=='pending')this.log.info('Registrierungsanfrage für '+r.person+' – Freigabe im Admin erforderlich.');if(result.wait)await this.reply(r,result.nonce,'PENDING');}
  if(result.kind==='status'){await this.publish(r);if(old!==r.status)this.log.info(r.person+': '+old+' → '+r.status+' ('+r.source+')');}
  if(result.kind==='ack')await this.reply(r,result.nonce);
 }
 async reply(r,nonce,status='OK'){try{await this.api('sendMessage',{chat_id:'@'+r.senderBot,text:P.ack(r,nonce,Date.now(),status)});}catch{this.log.warn('Prüfantwort konnte nicht gesendet werden; bitte erneut testen.');}}
 async publish(r){
  const base='residents.'+r.person;
  await this.setObjectNotExistsAsync(base,{type:'channel',common:{name:r.person},native:{}});
  await this.publishCardSummary(r);await this.publishProfile(r);await this.publishHistory(r);
  const status=r.phase==='approved'?r.status:'UNKNOWN';
  for(const [suffix,type,role,value] of [['status','string','text',status],['available','boolean','indicator',status==='HOME'],['last_seen','string','value.time',r.lastSeen?new Date(r.lastSeen).toISOString():''],['source','string','text',status==='UNKNOWN'?'NONE':r.source]]){
   const id=base+'.'+suffix;await this.setObjectNotExistsAsync(id,{type:'state',common:{name:suffix,type,role,read:true,write:false},native:{}});await this.setStateAsync(id,value,true);
  }
 }
 async publishHistory(r){
  const id='residents.'+r.person+'.history',value=H.payload(r);
  if(this.historyValues.get(r.person)===value)return;
  await this.setObjectNotExistsAsync(id,{type:'state',common:{name:'Statushistorie (48 h)',type:'string',role:'json',read:true,write:false},native:{}});
  await this.setStateAsync(id,value,true);this.historyValues.set(r.person,value);
 }
 async publishProfile(r){
  const value=r.avatar?'data:image/jpeg;base64,'+r.avatar:'';
  if(this.profileValues.get(r.person)===value)return;
  await this.extendObjectAsync('residents.'+r.person,{native:{profileImage:value}});this.profileValues.set(r.person,value);
 }
 statusTtl(){return Math.max(360,Math.min(86400,Number(this.config.timeout)||900))*1000;}
 async publishCardSummary(r,now=Date.now()){
  const native=require('./lib/resident-manager').cardSummary(r,now,this.statusTtl());
  const fingerprint=JSON.stringify(native);
  if(this.cardSummaries.get(r.person)!==fingerprint){
   await this.extendObjectAsync('residents.'+r.person,{native});this.cardSummaries.set(r.person,fingerprint);
  }
 }
 async expire(){let changed=false;const now=Date.now(),ttl=this.statusTtl();
  for(const r of this.records.values()){
   if(r.phase==='creating'&&r.creatorExpires<=now){r.phase='expired';delete r.requestedBot;await this.publish(r);changed=true;}
   if(r.phase==='invited'&&r.expires<=now){r.phase='expired';r.key='';r.invite='';delete r.household;await this.publish(r);changed=true;}
   if(r.phase==='approved'&&r.status!=='UNKNOWN'&&now-r.lastSeen>ttl){r.status='UNKNOWN';r.source='NONE';if(Array.isArray(r.history))H.record(r,'UNKNOWN',Math.min(now,r.lastSeen+ttl));await this.publish(r);changed=true;this.log.info(r.person+': Meldung abgelaufen → UNKNOWN');}
   // UNKNOWN can also be a fresh, valid heartbeat. Update reception when it expires, even if the status itself does not change.
   if(this.cardSummaries.has(r.person))await this.publishCardSummary(r,now);
   if(H.prune(r,now)){await this.publishHistory(r);changed=true;}
  }if(changed)await this.save();
 }
 admin(o){
  if(typeof o?.command==='string'&&o.command.startsWith('dm:'))return;
  if(!o?.callback||!/^system\.adapter\.admin\.\d+$/.test(o.from||''))return;
  if(o.user&&o.user!=='system.user.admin'){this.sendTo(o.from,o.command,{error:'Bewohnerverwaltung nur mit dem ioBroker-Administratorkonto.'},o.callback);return;}
  if(o.command==='appRelease'){
   this.appRelease().then(result=>this.sendTo(o.from,o.command,result,o.callback)).catch(()=>{});return;
  }
  // Read-only card snapshots are not queued behind slow Telegram API calls.
  // Expiration is still handled by the existing serialized 15-second timer.
  if(o.command==='cardsOverview'&&this.geoReady&&!this.geoClosing){
   try{this.sendTo(o.from,o.command,require('./lib/cards').overview(this),o.callback);}catch{this.sendTo(o.from,o.command,{error:'Bewohnerliste konnte nicht geladen werden.'},o.callback);}
   return;
  }
  this.serial(async()=>{try{if(!this.geoReady||this.geoClosing)throw Error('GeoCheck-Instanz ist noch nicht bereit. Bitte starten und erneut versuchen.');const cmd=o.command==='nativeLocation'?'location':o.command==='nativeValidate'?'validate':o.command;const result=await this.command(cmd,o.message||{});return o.command==='nativeValidate'?{result:result.result}:result;}catch(e){return o.command==='nativeLocation'?{text:String(e.message||'Standort nicht verfügbar')}:{error:String(e.message||'Unbekannter Fehler')};}}).then(result=>this.sendTo(o.from,o.command,result,o.callback)).catch(()=>{});
 }
 async makeQr(r){try{return await require('./lib/qr').dataURL(P.qr(r),600);}catch(e){throw Error('QR-Code konnte nicht erstellt werden. '+(r.phase==='invited'?'QR-Bibliothek und Einladungsdaten prüfen.':'Neue Einladung erstellen.'));}}
 async creationDetails(r){
  if(!r||r.phase!=='creating'||r.creatorExpires<=Date.now())throw Error('Keine gültige ausstehende Bot-Erstellung. Bitte Bewohnerliste aktualisieren.');
  const createLink=M.link(this.bot,r);
  const creationQr=await require('./lib/qr').dataURL(createLink,420);
  return {result:'Sendebot-Erstellung vorbereitet.',createLink,creationQr,person:r.person,requestedBot:r.requestedBot,creatorExpires:r.creatorExpires,...M.chatInfo(this,r)};
 }
 async command(cmd,data){
  if(cmd==='cardsOverview'){await this.expire();return require('./lib/cards').overview(this);}
  if(cmd==='cardsAction')return require('./lib/cards').action(this,data);
  const name=String(data.person||'').trim(),r=this.records.get(name);
  if(cmd==='overview'){
   let location=null,locationError='';try{location=P.systemCoordinates(await this.getForeignObjectAsync('system.config'));}catch(e){locationError=e.message;}
   await this.expire();
   return {version:P.VERSION,bot:this.bot,connected:this.telegramConnected,lastError:this.lastError,location,locationError,
    residents:[...this.records.values()].map(x=>({person:x.person,phase:x.phase,telegramId:x.telegramId||null,status:x.phase==='approved'?x.status:'UNKNOWN',source:x.phase==='approved'?x.source:'NONE',lastSeen:x.lastSeen||0,expires:x.phase==='invited'?x.expires:0})).sort((a,b)=>a.person.localeCompare(b.person,'de'))};
  }
  if(cmd==='location'){
   const {lat,lon}=P.systemCoordinates(await this.getForeignObjectAsync('system.config'));
   return 'Breitengrad: '+lat.toFixed(6)+' · Längengrad: '+lon.toFixed(6)+' (aus ioBroker)';
  }
  if(cmd==='validate'){const system=await this.getForeignObjectAsync('system.config');const me=await M.central(this);P.config(this.config,me.username,system);return {result:'Bot @'+me.username+' bereit: Bot-zu-Bot und Bot-Verwaltung aktiviert.'};}
  if(!P.validName(name))throw Error('Bitte gültigen Bewohnernamen eintragen.');
  if(cmd==='issue'||cmd==='rotate'){
   if(!this.bot)throw Error('Bot noch nicht verbunden. Einstellungen speichern und Adapter starten.');
   if(cmd==='issue'&&r&&!['expired','revoked','upgradeRequired'].includes(r.phase))throw Error('Bewohner existiert bereits. Bei Schlüsselwechsel Neu registrieren verwenden.');
   if(cmd==='rotate'&&(!r||data.confirm!=='JA'))throw Error('Neu registrieren: Bewohner angeben und JA als Bestätigung eingeben.');
   const next=await M.request(this,name,r);
   const details=await this.creationDetails(next);
   if(r)await M.rotateToken(this,r);
   this.records.set(name,next);try{await this.save();}catch(e){if(r)this.records.set(name,r);else this.records.delete(name);throw e;}await this.publish(next);
   // Direct chat is preferred when the owner ID has been configured.
   if(next.creatorId)await M.requestChat(this,next);
   return {...details,...M.chatInfo(this,next)};
  }
  if(cmd==='creationLink'){
   return this.creationDetails(r);
  }
  if(cmd==='sendCreationChat'){
   if(!r||r.phase!=='creating')throw Error('Keine ausstehende Bot-Erstellung.');
   await M.requestChat(this,r);
   return this.creationDetails(r);
  }
  if(cmd==='retryBotSetup'){
   if(!r||r.phase!=='creating'||!r.recognizedBotId)throw Error('Kein erkannter Sendebot vorhanden.');
   if(!this.centralId)await M.central(this);
   const next=await M.finishRecognized(this,r);
   if(next?.phase==='invited')return {qr:await this.makeQr(next),person:name,expires:next.expires};
   return this.creationDetails(r);
  }
  if(cmd==='attach'){
   if(!r||r.phase!=='creating'||r.recognizedBotId)throw Error('Keine offene manuelle Bot-Zuordnung.');
   await M.central(this);
   const next=await M.attach(this,r,String(data.token||'').trim(),false);
   return {qr:await this.makeQr(next),person:name,expires:next.expires};
  }
  if(cmd==='qr'){
   if(!r)throw Error('Zuerst Einladung erstellen.');
   P.qr(r); // check invitation before accessing its household snapshot
   const location=P.systemCoordinates(await this.getForeignObjectAsync('system.config'));
   if(r.household.lat!==location.lat||r.household.lon!==location.lon){
    r.household={...r.household,...location};await this.save();
   }
   return {qr:await this.makeQr(r),person:name,expires:r.expires};
  }
  if(!r)throw Error('Bewohner nicht gefunden.');
  if(r.transport!=='bot'&&cmd!=='delete')throw Error('Alte Registrierung ist deaktiviert. Bitte neue V3-Einladung erstellen.');
  if(cmd==='approve'){if([...this.records.values()].some(x=>x!==r&&x.telegramId===String(data.telegramId)&&['pending','approved','suspended'].includes(x.phase)))throw Error('Telegram-ID bereits einem anderen Bewohner zugeordnet.');const nonce=P.approve(r,String(data.telegramId||'').trim());H.record(r,'UNKNOWN');await this.save();await this.publish(r);if(nonce)await this.reply(r,nonce);return {result:'Bewohner freigegeben. Bei Bedarf Verbindungstest erneut ausführen.'};}
  if(cmd==='suspend'){if(r.phase!=='approved')throw Error('Nur aktive Bewohner sperren.');r.phase='suspended';}
  else if(cmd==='resume'){if(r.phase!=='suspended')throw Error('Bewohner ist nicht gesperrt.');r.phase='approved';}
  else if(cmd==='revoke'){if(data.confirm!=='JA')throw Error('Widerruf mit JA bestätigen.');await M.rotateToken(this,r);r.phase='revoked';r.key='';r.invite='';r.telegramId=null;delete r.household;delete r.check;delete r.avatar;delete r.avatarHash;delete r.avatarStamp;}
  else if(cmd==='delete'){if(data.confirm!=='JA')throw Error('Löschen mit JA bestätigen.');await M.rotateToken(this,r);this.records.delete(name);this.cardSummaries.delete(name);this.historyValues.delete(name);this.profileValues.delete(name);await this.save();await this.delObjectAsync('residents.'+name,{recursive:true});return {result:'Bewohner und Datenpunkte gelöscht.'};}
  else throw Error('Unbekannter Befehl.');
  r.status='UNKNOWN';r.source='NONE';if(Array.isArray(r.history)||r.phase==='approved')H.record(r,'UNKNOWN');await this.save();await this.publish(r);return {result:'Änderung gespeichert.'};
 }
}
if(require.main===module)new GeoCheck();else module.exports=options=>new GeoCheck(options);
