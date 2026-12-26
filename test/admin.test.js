'use strict';
const B=require('./bot-fixture');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),P=require('../lib/protocol');
const original=Module._load;let factory;
try{Module._load=function(name,...args){if(name==='@iobroker/adapter-core')return {Adapter:class{on(){}},getAbsoluteInstanceDataDir:a=>a.testDir};return original.call(this,name,...args);};factory=require('../main');}finally{Module._load=original;}
function adapter(){
 const a=factory();a.geoReady=true;a.bot='ExampleGeoBot';a.telegramConnected=true;a.config={apiId:123,apiHash:'a'.repeat(32),home:150,near:1000,far:10000};
 a.getForeignObjectAsync=async()=>({common:{latitude:49.9,longitude:10.9}});a.save=async()=>{};a.publish=async()=>{};a.delObjectAsync=async()=>{};a.reply=async()=>{};
 B.mock(a);a.makeQr=async r=>{P.qr(r);return 'data:image/png;base64,AAAA';};return a;
}
test('overview returns all residents, never personal keys or Telegram credentials',async()=>{
 const a=adapter();let id=12345;for(const person of ['Alpha','Beta','Gamma'])await B.issue(a,person,id++);
 const r=a.records.get('Alpha');r.phase='approved';r.telegramId='123';r.status='HOME';r.lastSeen=Date.now();a.records.get('Beta').phase='suspended';
 const o=await a.command('overview',{});assert.equal(o.residents.length,3);assert.equal(o.residents[0].status,'HOME');assert.equal(o.residents[1].phase,'suspended');
 const serialized=JSON.stringify(o);for(const secret of [r.key,r.invite,a.config.apiHash])assert.ok(!serialized.includes(secret));assert.ok(!JSON.stringify(o).includes('household'));
});
test('creating a bot offers a link; attaching yields QR; failures preserve other residents',async()=>{
 const a=adapter();const q=await a.command('issue',{person:'Alpha'});assert.match(q.createLink,/^https:\/\/t.me\/newbot\//);assert.equal(q.person,'Alpha');
 assert.match(q.creationQr,/^data:image\/png;base64,/);assert.equal(q.creationQr,await require('qrcode').toDataURL(q.createLink,{width:360,margin:4,errorCorrectionLevel:'M'}));
 const reopened=await a.command('creationLink',{person:'Alpha'});assert.equal(reopened.createLink,q.createLink);assert.equal(reopened.creationQr,q.creationQr);
 const qr=await a.command('attach',{person:'Alpha',token:B.token(12345)});assert.match(qr.qr,/^data:image\/png/);assert.equal((await a.command('qr',{person:'Alpha'})).qr,qr.qr);
 await assert.rejects(a.command('creationLink',{person:'Alpha'}),/ausstehende/);assert.notEqual(q.creationQr,qr.qr);
 const before=a.records.get('Alpha');await assert.rejects(a.command('rotate',{person:'Alpha'}),/Bestätigung/);assert.equal(a.records.get('Alpha'),before);
 await a.command('issue',{person:'Beta'});await assert.rejects(a.command('attach',{person:'Beta',token:B.token(12345)}),/bereits/);assert.equal(a.records.get('Beta').phase,'creating');a.records.get('Beta').creatorExpires=Date.now()-1;await assert.rejects(a.command('creationLink',{person:'Beta'}),/gültige/);
});
test('admin callback responds explicitly; other adapters cannot get QR',async()=>{
 const a=adapter();
 function rpc(command,message={},from='system.adapter.admin.0',user='system.user.admin'){return new Promise(resolve=>{a.sendTo=(dest,cmd,result,cb)=>resolve(result);a.admin({callback:{id:1},from,user,command,message});});}
 assert.equal((await rpc('issue',{person:'Alpha'})).person,'Alpha');
 assert.match((await rpc('qr',{person:'Missing'})).error,/Einladung/);
 assert.match((await rpc('overview',{},'system.adapter.admin.0','system.user.other')).error,/Administrator/);
 let called=false;a.sendTo=()=>{called=true;};a.admin({callback:{id:1},from:'system.adapter.javascript.0',command:'overview'});await new Promise(r=>setImmediate(r));assert.equal(called,false);
});
test('Telegram 409 identifies conflict without logging token; 429 retry metadata',async()=>{
 const a=adapter();a.config.token='123:example-test-token';delete a.api;const original=global.fetch;
 try{global.fetch=async()=>({ok:false,status:409,json:async()=>({ok:false,error_code:409,description:'Conflict: terminated by other getUpdates request'})});
 await assert.rejects(a.api('getUpdates'),e=>e.code===409&&e.message.includes('weitere Instanz')&&!e.message.includes(a.config.token));
 global.fetch=async()=>({ok:false,status:429,json:async()=>({ok:false,error_code:429,parameters:{retry_after:33}})});
 await assert.rejects(a.api('getUpdates'),e=>e.code===429&&e.retryAfter===33);
 }finally{global.fetch=original;}
});

test('encrypted old residents are retired on upgrade while V3 registrations and history are preserved',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
 const a=factory();const dir=await fs.mkdtemp(path.join(process.cwd(),'.resident-test-'));
 try{
  a.testDir=dir;a.namespace='geocheck.0';a.geoClosing=true;a.config={timeout:900};
  a.setStateAsync=async()=>{};a.setObjectNotExistsAsync=async()=>{};a.publish=async()=>{};
  const secret='fake-system-secret-for-test';a.getForeignObjectAsync=async()=>({native:{secret}});a.log={info(){},warn(){},error(){}};
  const old=P.issue('Existing',B.household({},12345));delete old.transport;delete old.senderId;delete old.senderBot;old.phase='approved';old.telegramId='12345';old.invite='';old.status='HOME';old.lastSeen=Date.now();delete old.household;old.avatar='old-photo';old.history=[{ts:Date.now()-10000,status:'HOME'}];old.historyBase='AWAY';
  const bot=P.issue('V3Existing',B.household({},12346));bot.phase='approved';bot.telegramId='12346';bot.status='HOME';bot.lastSeen=Date.now();delete bot.household;bot.invite='';bot.history=[{ts:Date.now()-10000,status:'HOME'}];
  const oldKey=old.key;const v3Key=bot.key;
  const key=crypto.createHash('sha256').update('GeoCheck:'+a.namespace+':'+secret).digest();
  const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);
  const bytes=Buffer.concat([c.update(JSON.stringify({offset:99,records:[old,bot]})),c.final()]);
  await fs.writeFile(path.join(dir,'residents.enc'),Buffer.concat([iv,c.getAuthTag(),bytes]));
  await a.start();assert.equal(a.offset,99);const retired=a.records.get('Existing');assert.equal(retired.phase,'upgradeRequired');assert.equal(retired.transport,'retired');assert.equal(retired.telegramId,null);assert.equal(retired.key,'');assert.equal(retired.status,'UNKNOWN');assert.equal(retired.history[0].status,'HOME');assert.equal(retired.history.at(-1).status,'UNKNOWN');assert.equal(retired.historyBase,'AWAY');assert.equal(retired.avatar,'old-photo');assert.equal(a.records.get('V3Existing').key,v3Key);assert.equal(a.records.get('V3Existing').phase,'approved');assert.equal(a.records.get('V3Existing').status,'HOME');
  assert.equal(require('../lib/cards').overview(a).residents.find(v=>v.person==='Existing').available,false);
  assert.throws(()=>P.qr(retired));
  const saved=await fs.readFile(path.join(dir,'residents.enc'));const decipher=crypto.createDecipheriv('aes-256-gcm',key,saved.subarray(0,12));decipher.setAuthTag(saved.subarray(12,28));const clear=Buffer.concat([decipher.update(saved.subarray(28)),decipher.final()]).toString();assert.ok(!clear.includes(oldKey));assert.ok(clear.includes(v3Key));
  const legacyOld={...old,key:oldKey};const stamp=Date.now();await a.process({from:{id:12345,is_bot:false},chat:{id:12345,type:'private'},text:P.seal(legacyOld,'PRESENCECHECK|Existing|HOME|'+stamp+'|GPS')});assert.equal(retired.status,'UNKNOWN');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('retired residents can be re-enrolled into V3 without losing identity, image or history',async()=>{
 const a=adapter(),ts=Date.now()-10000;
 const r={person:'OldUser',transport:'retired',phase:'upgradeRequired',status:'UNKNOWN',source:'NONE',lastSeen:ts,history:[{ts,status:'HOME'},{ts:ts+1000,status:'UNKNOWN'}],historyBase:'AWAY',avatar:'previous-image'};
 a.records.set(r.person,r);
 const card=require('../lib/cards').overview(a).residents[0];
 assert.deepEqual(card.actions,['issue','delete']);assert.equal(card.available,false);
 await assert.rejects(a.command('approve',{person:r.person,telegramId:'1234'}),/deaktiviert/);
 const result=await a.command('issue',{person:r.person});assert.match(result.creationQr,/^data:image\/png/);
 await a.command('attach',{person:r.person,token:B.token(12345)});
 const next=a.records.get(r.person);assert.equal(next.phase,'invited');assert.equal(next.transport,'bot');assert.equal(next.historyBase,'AWAY');assert.equal(next.history[0].status,'HOME');assert.equal(next.avatar,r.avatar);assert.match(P.qr(next),/^GEOCHECK-CONFIG3:/);
});

test('Telegram polling keeps controller connected property separate, green on empty response and red on failure',async()=>{
 const a=factory(),states=[],logs=[];
 // Simulate js-controller database connection already being established before ready.
 a.connected=true;
 a.bot='ExampleGeoBot';a.config={};a.log={info:s=>logs.push(s),debug:s=>logs.push(s),warn:s=>logs.push(s)};
 a.setStateAsync=async(id,value,ack)=>states.push([id,value,ack]);
 a.wait=async()=>{a.geoClosing=true;};
 let polls=0;
 a.api=async(method)=>{assert.equal(method,'getUpdates');if(++polls===1)return [];throw Object.assign(Error('Telegram-Konflikt (409)'),{code:409});};
 await a.poll();
 assert.equal(a.connected,true,'controller DB connection must not be changed');
 assert.deepEqual(states,[['info.connection',true,true],['info.connection',false,true]]);
 assert.equal(a.telegramConnected,false);assert.ok(logs.some(s=>s.includes('Telegram-Empfang aktiv')));
 assert.ok(logs.some(s=>s.includes('Telegram-Konflikt (409)')));
 assert.ok(logs.some(s=>s.includes('Nachrichtenabruf erfolgreich (0 Updates)')));
});

test('ID discovery replies to own private sender only, does not grant administrator permissions',async()=>{
 const a=factory(),sent=[];
 a.config={};a.log={warn(){}};a.api=async(method,body)=>sent.push([method,body]);
 const m=(id,chat=id,type='private',bot=false)=>({text:'/id',from:{id,is_bot:bot},chat:{id:chat,type}});
 await a.process(m(777,123,'group'));await a.process(m(777,888));await a.process(m(777,777,'private',true));
 assert.equal(sent.length,0);
 await a.process(m(777));assert.equal(sent.length,1);assert.equal(sent[0][1].chat_id,777);assert.match(sent[0][1].text,/777/);
 assert.equal(a.config.ownerId,undefined);assert.equal(a.records.size,0);
 await a.process(m(778));assert.equal(sent.length,1,'rate limited');
 a.nextIdReplyAt=0;a.config.ownerId='777';await a.process(m(778));assert.equal(sent.length,1,'other users ignored');
 await a.process(m(777));assert.equal(sent.length,2);
});
