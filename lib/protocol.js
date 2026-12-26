'use strict';
const crypto = require('node:crypto');
const PREFIX = 'GEOCHECK2', VERSION='0.2.6';
const b64 = b=>b.toString('base64url');
function part(s,n){if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s)) throw Error('format');const b=Buffer.from(s,'base64url');if(b64(b)!==s||(n!==undefined&&b.length!==n))throw Error('format');return b;}
const random=n=>b64(crypto.randomBytes(n));
function seal(r,text,iv=crypto.randomBytes(12)){
 const c=crypto.createCipheriv('aes-256-gcm',part(r.key,32),iv);
 c.setAAD(Buffer.from(PREFIX+'|'+r.kid));const data=Buffer.concat([c.update(text,'utf8'),c.final(),c.getAuthTag()]);
 return [PREFIX,r.kid,b64(iv),b64(data)].join('|');
}
function open(r,wire,maxLength=1024){
 if(typeof wire!=='string'||wire.length>maxLength)throw Error('format');
 const [p,k,n,d,...rest]=wire.split('|');if(p!==PREFIX||k!==r.kid||rest.length)throw Error('format');
 part(k,16);const data=part(d);if(data.length<=16)throw Error('format');
 const c=crypto.createDecipheriv('aes-256-gcm',part(r.key,32),part(n,12));c.setAAD(Buffer.from(PREFIX+'|'+k));c.setAuthTag(data.subarray(-16));
 return Buffer.concat([c.update(data.subarray(0,-16)),c.final()]).toString('utf8');
}
// System coordinates from ioBroker's system.config.common, not instance configuration.
function systemCoordinates(system){
 const common=system?.common;
 const number=v=>{
  if(typeof v==='number')return v;
  if(typeof v==='string' && /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(v.trim()))return Number(v.trim().replace(',','.'));
  return NaN;
 };
 const lat=number(common?.latitude),lon=number(common?.longitude);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(lat===0&&lon===0))
  throw Error('Heimatposition fehlt oder ist ungültig. Bitte Breitengrad und Längengrad in den ioBroker-Systemeinstellungen hinterlegen.');
 return {lat,lon};
}
function config(c, bot, system){
 const {lat,lon}=systemCoordinates(system);
 const home=Number(c.home),near=Number(c.near),far=Number(c.far);
 const wifi=[...new Set(String(c.wifi||'').split('\n').map(s=>s.trim()).filter(Boolean))];
 if(!/^[A-Za-z0-9_]{5,32}$/.test(bot)||wifi.length>12||wifi.some(s=>Buffer.byteLength(s)>32||/[\x00-\x1f\x7f]/.test(s)))throw Error('Haushaltsdaten unvollständig oder ungültig.');
 const min=wifi.length?50:100;
 if(![home,near,far].every(Number.isSafeInteger))throw Error('Entfernungsradien: ganze Meter ohne Komma eingeben.');
 if(home<min||home>99998)throw Error('Heimradius: mindestens '+min+' m '+(wifi.length?'mit':'ohne')+' Heim-WLAN, höchstens 99998 m.');
 if(near<=home||near>99999)throw Error('Nahradius muss größer als der Heimradius sein (max. 99999 m).');
 if(far<=near||far>100000)throw Error('Äußerer Radius muss größer als der Nahradius sein (max. 100000 m).');
 return {bot,lat,lon,home,near,far,wifi};
}
const validName=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s);
function validBot(r){return r?.transport==='bot'&&typeof r.senderId==='string'&&/^\d+$/.test(r.senderId)&&Number.isSafeInteger(Number(r.senderId))&&Number(r.senderId)>0&&/^[A-Za-z0-9_]{5,32}$/.test(r.senderBot||'');}
function issue(person,household,now=Date.now()){
 if(!validName(person))throw Error('Name: 1–48 Buchstaben, Zahlen, _ oder -.');
 const {senderId,senderBot,receiverId,senderToken}=household;
 if(!validBot({transport:'bot',senderId,senderBot})||typeof receiverId!=='string'||!/^\d+$/.test(receiverId)||!Number.isSafeInteger(Number(receiverId))||Number(receiverId)<=0||senderId===receiverId||!/^\d{1,16}:[A-Za-z0-9_-]{20,128}$/.test(senderToken||'')||senderToken.split(':')[0]!==senderId)throw Error('Ungültige V3-Sendebot-Daten.');
 return {person,transport:'bot',senderId,senderBot,kid:random(16),key:random(32),invite:random(24),expires:now+900000,phase:'invited',telegramId:null,lastSeen:0,status:'UNKNOWN',source:'NONE',lastMessage:0,household};
}
function qr(r,now=Date.now()){if(!validBot(r)||r.phase!=='invited'||r.expires<=now||!r.invite)throw Error('Kein gültiger V3-QR-Code. Neue Einladung erstellen.');return 'GEOCHECK-CONFIG3:'+JSON.stringify({...r.household,person:r.person,kid:r.kid,key:r.key,invite:r.invite,expires:r.expires});}
function handle(r,message,now=Date.now()){
 if(!validBot(r)||!message||message.chat?.type!=='private'||message.from?.is_bot!==true||!Number.isSafeInteger(message.from.id)||message.from.id<=0||message.chat.id!==message.from.id||String(message.from.id)!==r.senderId)return null;
 if(!['invited','pending','approved'].includes(r.phase))return null;
 let fields;try{fields=open(r,message.text,4096).split('|');}catch{return null;}
 const [kind,person,a,b,c]=fields;if(person!==r.person)return null;
 const id=String(message.from.id);
 if(kind==='GEOCHECK_PROFILE'&&fields.length===5&&r.phase==='approved'&&r.telegramId===id&&/^\d{13}$/.test(a)&&Math.abs(now-Number(a))<=120000){
  if(Number(a)<(r.avatarStamp||0))return null;
  const image=require('./profile').validate(c,b);if(!image)return null;
  if(Number(a)===(r.avatarStamp||0)&&r.avatarHash!==b)return null;
  r.avatarStamp=Number(a);r.avatarHash=b;r.avatar=image;return {kind:'profile',hash:b};
 }
 if(message.text.length>1024)return null;
 if(kind==='GEOCHECK_CHECK'&&fields.length===6&&fields[5]==='PENDING_V1'&&/^\d{13}$/.test(a)&&/^[a-f0-9]{32}$/.test(b)&&Math.abs(now-Number(a))<=120000){
  if(r.phase==='invited'){
   if(r.expires<=now||!r.invite||c!==r.invite)return null;
   r.phase='pending';r.telegramId=id;r.invite='';delete r.household;
  }
  if(r.telegramId!==id)return null;
  if(r.phase==='pending'){
   const wait=true;
   r.check={nonce:b,time:now,wait};return {kind:'pending',nonce:b,wait};
  }
  return {kind:'ack',nonce:b};
 }
 if(r.phase!=='approved'||r.telegramId!==id||kind!=='PRESENCECHECK'||fields.length!==5||
 !['HOME','NEARBY','RETURNING','AWAY','UNKNOWN'].includes(a)||!/^[0-9]{13}$/.test(b)||!['GPS','WIFI','BOTH','NONE','TEST'].includes(c))return null;
 if(c==='TEST')return null;const stamp=Number(b);if(stamp<=r.lastMessage||(stamp>now+120000||stamp<now-360000))return null;
 r.lastMessage=stamp;r.lastSeen=now;r.status=a;r.source=c;return {kind:'status'};
}
function approve(r,id,now=Date.now()){
 if(!validBot(r)||r.phase!=='pending'||r.telegramId!==String(id)||r.senderId!==String(id))throw Error('Telegram-ID stimmt nicht mit der Registrierungsanfrage überein.');
 r.phase='approved';const check=r.check;delete r.check;return check&&now-check.time<310000?check.nonce:null;
}
function ack(r,nonce,now=Date.now(),status='OK'){return seal(r,['GEOCHECK_ACK',r.person,nonce,now,VERSION,status].join('|'));}
function profileAck(r,hash,now=Date.now()){return seal(r,['GEOCHECK_PROFILE_ACK',r.person,hash,now,VERSION,'OK'].join('|'));}
module.exports={PREFIX,VERSION,seal,open,systemCoordinates,config,validName,validBot,issue,qr,handle,approve,ack,profileAck};
