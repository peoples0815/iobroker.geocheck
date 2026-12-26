'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const H=require('../lib/history'),P=require('../lib/protocol'),Photo=require('../lib/profile');
const now=1798155894804,HOUR=3600000;
const B=require('./bot-fixture');
const config=B.household(P.config({apiId:123,apiHash:'a'.repeat(32),home:150,near:1000,far:10000},'Test_GeoBot',{common:{latitude:49.9,longitude:10.9}}));
function approved(){const r=P.issue('TestUser',config,now);r.phase='approved';r.telegramId='1234';return r;}
function msg(r,plain,id=1234){return {chat:{id,type:'private'},from:{id,is_bot:true},text:P.seal(r,plain)};}
test('history stores changes only, rolls to 48 hours and preserves baseline without old timestamp',()=>{
 const r={};
 assert.equal(H.record(r,'HOME',now-49*HOUR),true);
 assert.equal(H.record(r,'HOME',now-48*HOUR),false);
 H.record(r,'AWAY',now-47*HOUR);H.record(r,'RETURNING',now-2*HOUR);H.record(r,'HOME',now-HOUR);
 assert.equal(H.prune(r,now),true);
 const actual=JSON.parse(H.payload(r));assert.equal(actual.baseline,'HOME');assert.equal(actual.changes.length,3);
 assert.ok(actual.changes.every(x=>x.ts>now-H.WINDOW));
 assert.equal(H.buckets(r,now).length,48);
 assert.equal(H.buckets(r,now)[0],'HOME');assert.equal(H.buckets(r,now).at(-1),'HOME');
 assert.equal(H.prune(r,now+1),false);
 assert.equal(H.buckets({},now).every(x=>x==='NONE'),true);
 assert.equal(H.buckets({history:[{ts:now-HOUR/2,status:'HOME'}]},now).at(-1),'MIXED');
 for(let i=0;i<2200;i++)H.record(r,i%2?'HOME':'AWAY',now+i);
 assert.equal(r.history.length,H.MAX_CHANGES);assert.equal(r.historyTruncated,true);assert.equal(r.historyBase,null);
});
test('photo: encrypted capped JPEG, correct identity, replay defence, no status changes',()=>{
 const r=approved(),b=fs.readFileSync(path.join(__dirname,'profile-fixture.jpg'));
 const encoded=b.toString('base64url'),hash=crypto.createHash('sha256').update(b).digest('base64url');
 assert.deepEqual(Photo.jpegDimensions(b),{height:64,width:64});
 const plain='GEOCHECK_PROFILE|'+r.person+'|'+now+'|'+hash+'|'+encoded;
 const wire=msg(r,plain);assert.ok(wire.text.length>1024&&wire.text.length<=4096);
 assert.equal(P.handle(r,msg(r,plain,1235),now),null);
 assert.equal(P.handle(r,{...wire,chat:{id:1234,type:'group'}},now),null);
 assert.equal(P.handle({...r,phase:'pending'},wire,now),null);
 assert.equal(P.handle(r,msg(r,plain.replace(hash,'a'.repeat(43))),now),null);
 assert.deepEqual(P.handle(r,wire,now),{kind:'profile',hash});
 assert.equal(r.avatar,b.toString('base64'));assert.equal(r.status,'UNKNOWN');assert.equal(r.lastSeen,0);
 assert.equal(P.open(r,P.profileAck(r,hash,now)),'GEOCHECK_PROFILE_ACK|TestUser|'+hash+'|'+now+'|0.2.2|OK');
 assert.equal(P.handle(r,msg(r,plain.replace(String(now),String(now-1))),now),null);
 assert.equal(Photo.validate(Buffer.from('<svg></svg>').toString('base64url'),'a'.repeat(43)),null);
});
test('web component uses one exact timeline, 24/48 hours, no fake earlier history',async()=>{
 global.HTMLElement=class{};global.customElements={get(){return null;},define(){}};
 const code=fs.readFileSync(path.join(__dirname,'../admin/webcomponents/history.js'));
 const {segments}=await import('data:text/javascript;base64,'+code.toString('base64'));
 const payload={version:1,baseline:null,changes:[{ts:now-2*HOUR,status:'AWAY'},{ts:now-HOUR,status:'HOME'}]};
 const out=segments(payload,24,now);
 assert.deepEqual(out.map(x=>x.status),['NONE','AWAY','HOME']);
 assert.equal(out[0].from,now-24*HOUR);assert.equal(out.at(-1).to,now);
 assert.equal(segments({...payload,baseline:'NEARBY'},48,now)[0].status,'NEARBY');
 assert.equal(segments(null,48,now)[0].status,'NONE');
 const manifest=require('../admin/webcomponents/history.json');
 assert.equal(manifest.tag,'geocheck-history');
 assert.ok(manifest.settings.items.showTelegramId);
 assert.ok(require('../io-package.json').common.webComponents.includes('webcomponents/history.json'));
});
