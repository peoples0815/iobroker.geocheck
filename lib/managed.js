'use strict';
const crypto=require('node:crypto'),P=require('./protocol'),H=require('./history');
const tokenPattern=/^\d{1,16}:[A-Za-z0-9_-]{20,128}$/;
const botName=/^[A-Za-z0-9_]{5,32}$/;
function validId(id){return Number.isSafeInteger(Number(id))&&Number(id)>0;}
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
 const owner=String(adapter.config.ownerId||'').trim();
 if(owner&&!validId(owner))throw Error('Telegram-ID des Administrators muss numerisch sein.');
 const r={person:name,transport:'bot',phase:'creating',requestedBot:suggestedName(),creatorId:owner||null,creatorExpires:Date.now()+86400000,status:'UNKNOWN',source:'NONE',lastSeen:0,history:old?.history,historyBase:old?.historyBase,historyTruncated:old?.historyTruncated,avatar:old?.avatar,avatarHash:old?.avatarHash};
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
async function update(adapter,event){
 const bot=event?.bot,user=event?.user;
 if(!bot?.is_bot||!validId(bot.id)||!validId(user?.id)||!botName.test(bot.username||''))return;
 const r=[...adapter.records.values()].find(x=>x.phase==='creating'&&x.requestedBot.toLowerCase()===bot.username.toLowerCase()&&x.creatorExpires>Date.now()&&(!x.creatorId||x.creatorId===String(user.id)));
 if(!r)return;
 const token=await adapter.api('getManagedBotToken',{user_id:bot.id});
 await attach(adapter,r,token,true,bot.id);
}
async function rotateToken(adapter,r){
 if(!r?.managed||!r.senderId)return false;
 try{await adapter.api('replaceManagedBotToken',{user_id:Number(r.senderId)});return true;}
 catch{adapter.log.warn('Sendebot-Token konnte nicht bei Telegram widerrufen werden. Registrierung wird lokal gesperrt; Token ggf. in BotFather widerrufen.');return false;}
}
module.exports={central,request,link,attach,update,rotateToken,validId,suggestedName};
