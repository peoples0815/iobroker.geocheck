'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),P=require('../lib/protocol');
const original=Module._load;let factory;
try{Module._load=function(name,...args){if(name==='@iobroker/adapter-core')return {Adapter:class{on(){}},getAbsoluteInstanceDataDir:a=>a.testDir};return original.call(this,name,...args);};factory=require('../main');}finally{Module._load=original;}
function adapter(){
 const a=factory();a.ready=true;a.bot='ExampleGeoBot';a.connected=true;a.config={apiId:123,apiHash:'a'.repeat(32),home:150,near:1000,far:10000};
 a.getForeignObjectAsync=async()=>({common:{latitude:49.9,longitude:10.9}});a.save=async()=>{};a.publish=async()=>{};a.delObjectAsync=async()=>{};a.reply=async()=>{};
 a.makeQr=async r=>{P.qr(r);return 'data:image/png;base64,AAAA';};return a;
}
test('overview returns all residents, never personal keys or Telegram credentials',async()=>{
 const a=adapter();for(const person of ['Alpha','Beta','Gamma'])await a.command('issue',{person});
 const r=a.records.get('Alpha');r.phase='approved';r.telegramId='123';r.status='HOME';r.lastSeen=Date.now();a.records.get('Beta').phase='suspended';
 const o=await a.command('overview',{});assert.equal(o.residents.length,3);assert.equal(o.residents[0].status,'HOME');assert.equal(o.residents[1].phase,'suspended');
 const serialized=JSON.stringify(o);for(const secret of [r.key,r.invite,a.config.apiHash])assert.ok(!serialized.includes(secret));assert.ok(!JSON.stringify(o).includes('household'));
});
test('single-click invitation returns QR and errors do not create or replace residents',async()=>{
 const a=adapter();const q=await a.command('issue',{person:'Alpha'});assert.match(q.qr,/^data:image\/png/);assert.equal(q.person,'Alpha');assert.equal((await a.command('qr',{person:'Alpha'})).qr,q.qr);
 const before=a.records.get('Alpha');a.makeQr=async()=>{throw Error('QR-Bibliothek fehlt');};
 await assert.rejects(a.command('rotate',{person:'Alpha',confirm:'JA'}),/QR-Bibliothek/);assert.equal(a.records.get('Alpha'),before);
 await assert.rejects(a.command('issue',{person:'Beta'}),/QR-Bibliothek/);assert.ok(!a.records.has('Beta'));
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
 const a=adapter();a.config.token='123:example-test-token';const original=global.fetch;
 try{global.fetch=async()=>({ok:false,status:409,json:async()=>({ok:false,error_code:409,description:'Conflict: terminated by other getUpdates request'})});
 await assert.rejects(a.api('getUpdates'),e=>e.code===409&&e.message.includes('weitere Instanz')&&!e.message.includes(a.config.token));
 global.fetch=async()=>({ok:false,status:429,json:async()=>({ok:false,error_code:429,parameters:{retry_after:33}})});
 await assert.rejects(a.api('getUpdates'),e=>e.code===429&&e.retryAfter===33);
 }finally{global.fetch=original;}
});

test('encrypted 0.1.2 resident file is readable without resetting the registration',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
 const a=factory();const dir=await fs.mkdtemp(path.join(process.cwd(),'.resident-test-'));
 try{
  a.testDir=dir;a.namespace='geocheck.0';a.closed=true;a.config={timeout:900};
  a.setStateAsync=async()=>{};a.setObjectNotExistsAsync=async()=>{};a.publish=async()=>{};
  const secret='fake-system-secret-for-test';a.getForeignObjectAsync=async()=>({native:{secret}});a.log={info(){},warn(){},error(){}};
  const old=P.issue('Existing',{});old.phase='approved';old.telegramId='12345';old.invite='';old.status='HOME';old.lastSeen=Date.now();delete old.household;
  const key=crypto.createHash('sha256').update('GeoCheck:'+a.namespace+':'+secret).digest();
  const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);
  const bytes=Buffer.concat([c.update(JSON.stringify({offset:99,records:[old]})),c.final()]);
  await fs.writeFile(path.join(dir,'residents.enc'),Buffer.concat([iv,c.getAuthTag(),bytes]));
  await a.start();assert.equal(a.offset,99);assert.equal(a.records.get('Existing').telegramId,'12345');assert.equal(a.records.get('Existing').key,old.key);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
