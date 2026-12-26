'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../lib/protocol'),M=require('../lib/managed'),C=require('../lib/cards');
test('managed bot creation binds owner, sender, invitation, encrypted ACK and revocation',async()=>{
 const calls=[],records=new Map(),centralId=111,senderId=222,token=senderId+':'+ 'x'.repeat(35);
 const a={records,config:{ownerId:'777',home:150,near:1000,far:10000},bot:'ExampleGeoBot',statusTtl:()=>900000,getForeignObjectAsync:async()=>({common:{latitude:49.9,longitude:10.9}}),save:async()=>{},publish:async()=>{},log:{warn(){}},api:async(method,body,timeout,t)=>{
  calls.push([method,body]);if(method==='getMe')return {id:t?senderId:centralId,is_bot:true,username:t?records.get('Test').requestedBot:'ExampleGeoBot'};
  if(method==='getManagedBotToken')return token;return true;
 }};
 const old={history:[],avatar:'previous'};const r=await M.request(a,'Test',old);records.set('Test',r);
 assert.match(M.link(a.bot,r),/^https:\/\/t.me\/newbot\/ExampleGeoBot\//);
 const event={bot:{id:senderId,is_bot:true,username:r.requestedBot},user:{id:778}};
 await M.update(a,event);assert.equal(records.get('Test'),r);
 event.user.id=777;await M.update(a,event);const next=records.get('Test');
 assert.equal(next.phase,'invited');assert.equal(next.managed,true);assert.equal(next.avatar,'previous');
 const payload=JSON.parse(P.qr(next).substring('GEOCHECK-CONFIG3:'.length));assert.equal(payload.senderToken,token);assert.equal(payload.receiverId,'111');assert.equal(payload.senderId,'222');
 const now=Date.now(),nonce='a'.repeat(32);
 const msg=(from,text)=>({from:{id:from,is_bot:true},chat:{id:from,type:'private'},text:P.seal(next,text)});
 const check='GEOCHECK_CHECK|Test|'+now+'|'+nonce+'|'+payload.invite+'|PENDING_V1';
 assert.equal(P.handle(next,msg(223,check),now),null);
 assert.equal(P.handle(next,msg(222,check),now).kind,'pending');
 assert.equal(P.open(next,P.ack(next,nonce,now,'PENDING')).split('|')[5],'PENDING');
 assert.equal(P.approve(next,'222',now),nonce);assert.equal(P.open(next,P.ack(next,nonce,now)).split('|')[4],'0.2.6');
 const status='PRESENCECHECK|Test|HOME|'+now+'|GPS';
 assert.equal(P.handle(next,msg(222,status),now).kind,'status');assert.equal(P.handle(next,msg(222,status),now),null);
 const overview=JSON.stringify(C.overview(a,now));for(const hidden of [token,payload.key,payload.invite])assert.ok(!overview.includes(hidden));
 assert.equal(await M.rotateToken(a,next),true);assert.ok(calls.some(([method,body])=>method==='replaceManagedBotToken'&&body.user_id===222));
});

test('native private chat creation, owner binding, cooldown and duplicate event protection',async()=>{
 const records=new Map(),calls=[],token='222:'+ 'x'.repeat(35);
 let failSend=false,failToken=false;
 const a={records,config:{ownerId:'777',home:150,near:1000,far:10000},statusTtl:()=>900000,getForeignObjectAsync:async()=>({common:{latitude:49.9,longitude:10.9}}),save:async()=>{},publish:async()=>{},log:{warn(){}},api:async(method,body,timeout,t)=>{
  calls.push([method,body]);
  if(method==='getMe')return {id:t?222:111,is_bot:true,username:t?records.get('Test').requestedBot:'ExampleGeoBot'};
  if(method==='getManagedBotToken'){if(failToken)throw Error('offline');return token;}
  if(method==='sendMessage'&&failSend)throw Error('403');
  return true;
 }};
 const r=await M.request(a,'Test');records.set('Test',r);
 failSend=true;assert.equal((await M.requestChat(a,r)).chatState,'failed');assert.match(M.link(a.bot,r),/^https:/);
 failSend=false;r.chatAttemptAt=0;
 assert.equal((await M.requestChat(a,r)).chatState,'sent');
 const body=calls.filter(([m])=>m==='sendMessage').at(-1)[1];
 assert.equal(body.chat_id,777);const button=body.reply_markup.keyboard[0][0].request_managed_bot;
 assert.equal(button.suggested_username,r.requestedBot);assert.equal(button.suggested_name,'GeoCheck Test');assert.ok(Number.isInteger(button.request_id));
 const count=calls.length;await M.requestChat(a,r);assert.equal(calls.length,count);
 a.config.ownerId='778';await assert.rejects(M.requestChat(a,r),/Administrator-ID/);a.config.ownerId='777';
 const event={bot:{id:222,is_bot:true,username:r.requestedBot},user:{id:778}};
 await M.update(a,event);assert.equal(r.recognizedBotId,undefined);event.user.id=777;
 failToken=true;await M.update(a,event);assert.equal(r.creationStage,'failed');assert.equal(r.recognizedBotId,'222');
 await assert.rejects(M.requestChat(a,r),/offene Bot-Erstellung/);
 failToken=false;const next=await M.finishRecognized(a,r);assert.equal(next.phase,'invited');
 const ready=calls.filter(([m,b])=>m==='sendMessage'&&b.text.includes('erfolgreich eingerichtet'));
 assert.equal(ready.length,1);assert.equal(ready[0][1].chat_id,777);assert.ok(!JSON.stringify(ready).includes(token));
 await M.update(a,event);assert.equal(calls.filter(([m,b])=>m==='sendMessage'&&b.text.includes('erfolgreich eingerichtet')).length,1);
});
test('without configured owner no direct chat is sent',async()=>{
 const a={config:{},api:async()=>assert.fail('Unexpected Telegram request')};
 const r={phase:'creating',creatorExpires:Date.now()+60000};
 assert.equal((await M.requestChat(a,r)).chatAvailable,false);
});
