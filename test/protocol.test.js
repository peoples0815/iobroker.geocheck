const test=require('node:test'),assert=require('node:assert/strict'),P=require('../lib/protocol');
const now=1798155894804,household=P.config({apiId:123,apiHash:'a'.repeat(32),lat:49.9,lon:10.9,home:150,near:1000,far:10000,wifi:'Heim'},'Test_GeoBot',{common:{latitude:49.9,longitude:10.9}});
const make=(r,text,id=1234)=>({chat:{id,type:'private'},from:{id},text:P.seal(r,text)});
const nonce='a'.repeat(32);
test('QR personal and single use; pending cannot send status; approval binds ID',()=>{
 const r=P.issue('MaxMustermann',household,now);const other=P.issue('Robin',household,now);
 assert.notEqual(r.key,other.key);assert.notEqual(r.kid,other.kid);
 assert.equal(JSON.parse(P.qr(r,now).split(':').slice(1).join(':')).person,r.person);
 const check='GEOCHECK_CHECK|'+r.person+'|'+now+'|'+nonce+'|'+r.invite;
 assert.equal(P.handle(r,make(r,check),now).kind,'pending');assert.throws(()=>P.qr(r,now));
 const msg=make(r,'PRESENCECHECK|'+r.person+'|HOME|'+now+'|BOTH');
 assert.equal(P.handle(r,msg,now),null);assert.throws(()=>P.approve(r,'9999',now));
 assert.equal(P.approve(r,'1234',now),nonce);assert.equal(P.handle(r,make(r,'PRESENCECHECK|'+r.person+'|HOME|'+now+'|BOTH',9999),now),null);
 assert.equal(P.handle(r,msg,now).kind,'status');assert.equal(r.status,'HOME');assert.equal(P.handle(r,msg,now),null);
 assert.equal(P.open(r,P.ack(r,nonce,now)),['GEOCHECK_ACK',r.person,nonce,now,'0.1.7','OK'].join('|'));
 r.phase='suspended';assert.equal(P.handle(r,make(r,'PRESENCECHECK|'+r.person+'|AWAY|'+(now+1)+'|GPS'),now+1),null);
 r.phase='revoked';assert.equal(P.handle(r,make(r,check),now),null);
 assert.throws(()=>P.open(other,msg.text));
});
test('expired, tampering, group, invalid identity and test message rejected',()=>{
 const r=P.issue('MaxMustermann',household,now);
 const text='GEOCHECK_CHECK|'+r.person+'|'+now+'|'+nonce+'|'+r.invite;
 assert.throws(()=>P.qr(r,now+900001));
 assert.equal(P.handle(r,make(r,text),now+900001),null);
 let msg=make(r,text);msg.chat.type='group';assert.equal(P.handle(r,msg,now),null);
 msg=make(r,text);msg.text=msg.text.slice(0,-5)+'AAAAA';assert.equal(P.handle(r,msg,now),null);
 assert.equal(P.handle(r,make(r,text),now).kind,'pending');P.approve(r,'1234',now);
 assert.equal(P.handle(r,make(r,'PRESENCECHECK|other|HOME|'+now+'|GPS'),now),null);
 assert.equal(P.handle(r,make(r,'PRESENCECHECK|'+r.person+'|UNKNOWN|'+now+'|TEST'),now),null);
 assert.equal(r.status,'UNKNOWN');
});
test('shared Android vector',()=>{
 const r={kid:Buffer.alloc(16,1).toString('base64url'),key:Buffer.alloc(32,2).toString('base64url')};
 const actual=P.seal(r,'PRESENCECHECK|MaxMustermann|HOME|1798155894804|GPS',Buffer.alloc(12,3));
 assert.equal(P.open(r,actual),'PRESENCECHECK|MaxMustermann|HOME|1798155894804|GPS');
 console.log('Vector',actual);
});

test('system location only; numbers, decimal strings, missing and invalid values',()=>{
 const source={common:{latitude:'49,123456',longitude:'10.654321'}};
 assert.deepEqual(P.systemCoordinates(source),{lat:49.123456,lon:10.654321});
 assert.deepEqual(P.systemCoordinates({common:{latitude:0,longitude:15}}),{lat:0,lon:15});
 for(const bad of [undefined,{}, {common:{latitude:'',longitude:10}}, {common:{latitude:null,longitude:10}}, {common:{latitude:false,longitude:10}}, {common:{latitude:91,longitude:10}}, {common:{latitude:40,longitude:181}}, {common:{latitude:0,longitude:0}}]){
  assert.throws(()=>P.systemCoordinates(bad),/Heimatposition/);
 }
 const cfg={apiId:123,apiHash:'a'.repeat(32),lat:11,lon:22,home:150,near:1000,far:10000};
 assert.throws(()=>P.config(cfg,'Test_GeoBot'),/Heimatposition/);
 const resolved=P.config(cfg,'Test_GeoBot',source);
 assert.equal(resolved.lat,49.123456);assert.equal(resolved.lon,10.654321);
 const payload=JSON.parse(P.qr(P.issue('Test',resolved,now),now).split(':').slice(1).join(':'));
 assert.equal(payload.lat,49.123456);assert.equal(payload.lon,10.654321);
});
test('pending confirmation extends manual approval for new apps; legacy stays compatible',()=>{
 const r=P.issue('LiveTest',household,now);
 const request='GEOCHECK_CHECK|'+r.person+'|'+now+'|'+nonce+'|'+r.invite;
 assert.deepEqual(P.handle(r,make(r,request+'|PENDING_V1'),now),{kind:'pending',nonce,wait:true});
 assert.equal(P.open(r,P.ack(r,nonce,now,'PENDING')),['GEOCHECK_ACK',r.person,nonce,now,'0.1.7','PENDING'].join('|'));
 assert.equal(r.phase,'pending');
 assert.equal(P.handle(r,make(r,request,555),now),null);
 assert.equal(P.handle(r,make(r,request),now+8000).wait,true);
 assert.equal(P.approve(r,'1234',now+280000),nonce);
 const legacy=P.issue('Legacy',household,now);
 const old='GEOCHECK_CHECK|'+legacy.person+'|'+now+'|'+nonce+'|'+legacy.invite;
 assert.equal(P.handle(legacy,make(legacy,old),now).wait,false);
 assert.equal(P.approve(legacy,'1234',now+60000),null);
 const expired=P.issue('Expired',household,now);
 P.handle(expired,make(expired,'GEOCHECK_CHECK|'+expired.person+'|'+now+'|'+nonce+'|'+expired.invite+'|PENDING_V1'),now);
 assert.equal(P.approve(expired,'1234',now+311000),null);
});
