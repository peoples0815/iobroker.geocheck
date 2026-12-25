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
 assert.equal(P.approve(next,'222',now),nonce);assert.equal(P.open(next,P.ack(next,nonce,now)).split('|')[4],'0.2.0');
 const status='PRESENCECHECK|Test|HOME|'+now+'|GPS';
 assert.equal(P.handle(next,msg(222,status),now).kind,'status');assert.equal(P.handle(next,msg(222,status),now),null);
 const overview=JSON.stringify(C.overview(a,now));for(const hidden of [token,payload.key,payload.invite])assert.ok(!overview.includes(hidden));
 assert.equal(await M.rotateToken(a,next),true);assert.ok(calls.some(([method,body])=>method==='replaceManagedBotToken'&&body.user_id===222));
});
