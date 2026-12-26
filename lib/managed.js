'use strict';
const crypto=require('node:crypto'),P=require('./protocol'),H=require('./history');
const tokenPattern=/^\d{1,16}:[A-Za-z0-9_-]{20,128}$/;
const botName=/^[A-Za-z0-9_]{5,32}$/;
function validId(id){return Number.isSafeInteger(Number(id))&&Number(id)>0;}
function adminId(adapter){
 const raw=String(adapter.config?.ownerId||'').trim();
 if(!raw)return null;
 if(!/^[1-9]\d{0,15}$/.test(raw)||!validId(raw))throw Error('Telegram-ID des Administrators muss numerisch sein.');
 return raw;
}
function suggestedName(){return 'GC_'+crypto.randomBytes(9).toString('hex')+'_bot';}
function link(manager,r){return 'https://t.me/newbot/'+manager+'/'+r.requestedBot+'?name='+encodeURIComponent('GeoCheck '+r.person);}
async function central(adapter){
 const me=await adapter.api('getMe');if(!me?.is_bot||!botName.test(me.username)||!validId(me.id))throw Error('Empfangsbot ungültig.');
 // Official Bot API settings; changes only the two necessary modes.
 await adapter.api('setMySettings',{can_manage_bots:true,can_communicate_with_bots:true});
 adapter.bot=me.username;adapter.centralId=String(me.id);
 return me;
}
async function request(adapter,name,old){
 await central(adapter);
 P.config(adapter.config,adapter.bot,await adapter.getForeignObjectAsync('system.config'));
 const owner=adminId(adapter);
 const r={person:name,transport:'bot',phase:'creating',requestedBot:suggestedName(),creatorId:owner||null,creationStage:'waiting',creatorExpires:Date.now()+86400000,status:'UNKNOWN',source:'NONE',lastSeen:0,history:old?.history,historyBase:old?.historyBase,historyTruncated:old?.historyTruncated,avatar:old?.avatar,avatarHash:old?.avatarHash};
 if(Array.isArray(r.history))H.record(r,'UNKNOWN');
 return r;
}
async function attach(adapter,r,token,managed,expectedId){
 if(!r||r.phase!=='creating'||r.creatorExpires<Date.now())throw Error('Bot-Erstellung abgelaufen. Neue Einladung erzeugen.');
 if(!tokenPattern.test(token)||token===adapter.config.token)throw Error('Gültigen separaten Sendebot-Token verwenden, niemals den Empfangsbot-Token.');
 const me=await adapter.api('getMe',{},15000,token);
 if(!me?.is_bot||!validId(me.id)||!botName.test(me.username)||String(me.id)===adapter.centralId||(expectedId&&String(me.id)!==String(expectedId)))throw Error('Sendebot-Identität ungültig.');
 if([...adapter.records.values()].some(x=>x!==r&&String(x.senderId)===String(me.id)))throw Error('Dieser Sendebot ist bereits einem anderen Bewohner zugeordnet.');
 await adapter.api('setMySettings',{can_communicate_with_bots:true,can_manage_bots:false,can_join_groups:false},15000,token);
 const base=P.config(adapter.config,adapter.bot,await adapter.getForeignObjectAsync('system.config'));
 const next=P.issue(r.person,{...base,receiverId:adapter.centralId,senderId:String(me.id),senderBot:me.username,senderToken:token});
 Object.assign(next,{transport:'bot',senderId:String(me.id),senderBot:me.username,managed:!!managed,history:r.history,historyBase:r.historyBase,historyTruncated:r.historyTruncated,avatar:r.avatar,avatarHash:r.avatarHash,lastSeen:r.lastSeen||0});
 adapter.records.set(r.person,next);
 try{await adapter.save();}catch(e){adapter.records.set(r.person,r);throw e;}
 await adapter.publish(next);
 return next;
}
// Send only to the explicitly configured administrator; no user-controlled chat IDs.
const RESEND_MS=30000;
function chatInfo(adapter,r){
 let owner=null;try{owner=adminId(adapter);}catch{}
 return {chatAvailable:!!owner&&(!r.creatorId||owner===r.creatorId),chatState:r.chatState||'notSent',chatError:r.chatError||'',chatRetryAt:(r.chatAttemptAt||0)+RESEND_MS,creationStage:r.creationStage||'waiting',creationError:r.creationError||''};
}
async function requestChat(adapter,r){
 if(!r||r.phase!=='creating'||r.creatorExpires<=Date.now()||r.recognizedBotId)throw Error('Keine gültige offene Bot-Erstellung.');
 const owner=adminId(adapter);
 if(!owner)return chatInfo(adapter,r);
 if(r.creatorId&&r.creatorId!==owner)throw Error('Administrator-ID wurde geändert. Bitte neue Einladung erstellen.');
 if(r.chatAttemptAt&&Date.now()-r.chatAttemptAt<RESEND_MS)return chatInfo(adapter,r);
 const requestId=crypto.randomInt(1,2147483647);
 // Persist the owner binding before sending the external creation request.
 r.creatorId=owner;r.chatAttemptAt=Date.now();r.chatRequestId=requestId;r.chatState='sending';r.chatError='';
 await adapter.save();
 try{
  await adapter.api('sendMessage',{chat_id:Number(owner),text:'GeoCheck – Sendebot für '+r.person+' erstellen.\nBitte den vorgeschlagenen Bot-Benutzernamen nicht ändern. Nach erfolgreicher Übernahme erscheint der GeoCheck-QR-Code in ioBroker.',
   reply_markup:{keyboard:[[{text:'Sendebot erstellen – '+r.person,request_managed_bot:{request_id:requestId,suggested_name:'GeoCheck '+r.person,suggested_username:r.requestedBot}}]],resize_keyboard:true,one_time_keyboard:true}},10000);
  r.chatState='sent';r.chatError='';
 }catch(e){
  r.chatState='failed';r.chatError=e?.code===429?'Telegram-Sendelimit erreicht. Später erneut versuchen oder QR-Alternative nutzen.':'Telegram-Anfrage nicht zugestellt. Empfangsbot in deinem Telegram-Konto öffnen, Start drücken, Administrator-ID prüfen oder QR-Alternative verwenden.';
 }
 await adapter.save();await adapter.publish(r);return chatInfo(adapter,r);
}
async function notifyReady(adapter,r,next){
 let owner;try{owner=adminId(adapter);}catch{return;}
 // Only notify the configured owner, even if a public creation link was used.
 if(!owner||r.creatorId!==owner)return;
 const other=[...adapter.records.values()].some(x=>x.phase==='creating'&&x.creatorId===owner&&x.chatState==='sent');
 try{
  const body={chat_id:Number(owner),text:'✅ GeoCheck: Sendebot für '+r.person+' erfolgreich eingerichtet. Der persönliche GeoCheck-Einrichtungs-QR ist jetzt in ioBroker bereit.'};
  if(!other)body.reply_markup={remove_keyboard:true};
  await adapter.api('sendMessage',body,10000);
 }catch{adapter.log?.warn?.('Telegram-Bereitschaftsmeldung konnte nicht gesendet werden; der GeoCheck-QR ist trotzdem bereit.');}
}
async function finishRecognized(adapter,r){
 if(!r||r.phase!=='creating'||!validId(r.recognizedBotId)||r.creatorExpires<=Date.now())throw Error('Kein gültiger bereits erkannter Sendebot.');
 r.creationStage='configuring';r.creationError='';await adapter.save();await adapter.publish(r);
 let next;
 try{
  const token=await adapter.api('getManagedBotToken',{user_id:Number(r.recognizedBotId)});
  next=await attach(adapter,r,token,true,r.recognizedBotId);
 }catch{
  // Keep the verified ID and association, so a failed network/configuration call
  // can be retried without creating a duplicate bot.
  if(adapter.records.get(r.person)===r){r.creationStage='failed';r.creationError='Bot erkannt, Übernahme fehlgeschlagen. Jetzt Übernahme erneut versuchen, keinen zweiten Bot erstellen.';await adapter.save();await adapter.publish(r);}
  else {return adapter.records.get(r.person);}
  return null;
 }
 await notifyReady(adapter,r,next);
 return next;
}
async function update(adapter,event){
 const bot=event?.bot,user=event?.user;
 if(!bot?.is_bot||!validId(bot.id)||!validId(user?.id)||!botName.test(bot.username||''))return;
 const r=[...adapter.records.values()].find(x=>x.phase==='creating'&&x.requestedBot.toLowerCase()===bot.username.toLowerCase()&&x.creatorExpires>Date.now()&&(!x.creatorId||x.creatorId===String(user.id)));
 if(!r||r.recognizedBotId)return; // service message and managed_bot update may both arrive
 r.recognizedBotId=String(bot.id);r.recognizedOwnerId=String(user.id);r.creationStage='recognized';
 await adapter.save();await adapter.publish(r);
 return finishRecognized(adapter,r);
}
async function rotateToken(adapter,r){
 if(!r?.managed||!r.senderId)return false;
 try{await adapter.api('replaceManagedBotToken',{user_id:Number(r.senderId)});return true;}
 catch{adapter.log.warn('Sendebot-Token konnte nicht bei Telegram widerrufen werden. Registrierung wird lokal gesperrt; Token ggf. in BotFather widerrufen.');return false;}
}
module.exports={central,request,link,attach,update,rotateToken,validId,suggestedName,adminId,chatInfo,requestChat,finishRecognized};
