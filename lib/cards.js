'use strict';
const crypto=require('node:crypto'),H=require('./history'),P=require('./protocol'),M=require('./managed');
const {receptionText}=require('./resident-manager');
const phaseActions={
 creating:['creationLink','sendCreationChat','retryBotSetup','attach','rotate','revoke','delete'],
 invited:['qr','rotate','revoke','delete'],
 pending:['approve','rotate','revoke','delete'],
 approved:['suspend','rotate','revoke','delete'],
 suspended:['resume','rotate','revoke','delete'],
 revoked:['issue','delete'],
 expired:['issue','delete'],
 upgradeRequired:['issue','delete']
};
const confirmed=new Set(['approve','suspend','rotate','revoke','delete']);
function revision(r){
 // Identifies the exact registration and phase; no encryption material or invitation code leaves the server.
 return crypto.createHash('sha256').update(JSON.stringify([r.kid,r.phase,r.telegramId||null,r.expires||0,r.requestedBot||null,r.creatorExpires||0,r.senderId||null,r.recognizedBotId||null,r.creationStage||null])).digest('base64url');
}
function card(r,now,ttl){
 const status=r.phase==='approved'&&Object.hasOwn(H.labels,r.status)?r.status:'UNKNOWN';
 return {person:r.person,phase:r.phase,telegramId:r.telegramId||null,senderBot:r.senderBot||null,transport:r.transport||'retired',reception:receptionText(r,now,ttl),status,
  available:status==='HOME',source:status==='UNKNOWN'?'NONE':r.source,lastSeen:r.lastSeen||0,expires:r.phase==='invited'?r.expires:0,
  profileImage:r.avatar?'data:image/jpeg;base64,'+r.avatar:'',history:JSON.parse(H.payload(r)),revision:revision(r),actions:(phaseActions[r.phase]||[]).filter(a=>a==='retryBotSetup'?r.creationStage==='failed':['sendCreationChat','attach'].includes(a)?!r.recognizedBotId:true)};
}
function overview(adapter,now=Date.now()){
 return {version:P.VERSION,residents:[...adapter.records.values()].sort((a,b)=>a.person.localeCompare(b.person,'de')).map(r=>({...card(r,now,adapter.statusTtl()),...(r.phase==='creating'?M.chatInfo(adapter,r):{})}))};
}
async function action(adapter,data){
 const person=String(data.person||'').trim(),cmd=data.action;
 if(!P.validName(person))throw Error('Bitte gültigen Bewohnernamen eintragen (1–48 Zeichen, Buchstaben, Ziffern, _ oder -).');
 const r=adapter.records.get(person);
 if(!r){
  if(cmd!=='issue'||data.revision)throw Error('Bewohner nicht gefunden. Bitte aktualisieren.');
 }else{
  if(typeof data.revision!=='string'||data.revision!==revision(r))throw Error('Registrierung wurde zwischenzeitlich geändert. Bitte aktualisieren.');
  if(!(phaseActions[r.phase]||[]).includes(cmd))throw Error('Diese Aktion ist für den aktuellen Registrierungsstatus nicht zulässig.');
 }
 if(['sendCreationChat','attach'].includes(cmd)&&r?.recognizedBotId)throw Error('Sendebot bereits erkannt. Bitte Übernahme prüfen.');
 if(cmd==='retryBotSetup'&&(!r?.recognizedBotId||r.creationStage!=='failed'))throw Error('Keine fehlgeschlagene Übernahme.');
 if(confirmed.has(cmd)&&data.confirm!=='JA')throw Error('Aktion muss bestätigt werden.');
 if(cmd==='approve'&&(!r||!data.telegramId||String(data.telegramId)!==String(r.telegramId)))throw Error('Telegram-ID stimmt nicht mit der aktuellen Anfrage überein.');
 return adapter.command(cmd,{person,confirm:data.confirm,telegramId:data.telegramId,token:cmd==='attach'?data.token:undefined});
}
module.exports={revision,card,overview,action};
