'use strict';
const B=require('./bot-fixture');
const test=require('node:test'),assert=require('node:assert/strict'),EventEmitter=require('node:events'),Module=require('node:module'),P=require('../lib/protocol');
const {ResidentManager}=require('../lib/resident-manager');
const original=Module._load;let factory;
try{Module._load=function(name,...args){if(name==='@iobroker/adapter-core')return {Adapter:class extends EventEmitter{}};return original.call(this,name,...args);};factory=require('../main');}finally{Module._load=original;}
function setup(){
 const a=factory();a.namespace='geocheck.0';a.geoReady=true;a.bot='ExampleGeoBot';a.telegramConnected=true;
 a.config={apiId:123,apiHash:'a'.repeat(32),home:150,near:1000,far:10000};
 a.getForeignObjectAsync=async()=>({common:{latitude:49.9,longitude:10.9}});
 a.save=async()=>{};a.publish=async()=>{};a.delObjectAsync=async()=>{};a.reply=async()=>{};
 a.log={info(){},warn(){},debug(){},error(e){throw e;}};
 B.mock(a);a.dm=new ResidentManager(a);
 let seq=0,pending=new Map();
 a.sendTo=(_target,_cmd,result,callback)=>{const waiter=pending.get(callback.id);if(waiter){pending.delete(callback.id);waiter(result);}};
 const send=(command,message={},from='system.adapter.admin.0',user='system.user.admin')=>new Promise((resolve,reject)=>{
  const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error('Timeout: '+command));},2000);
  pending.set(id,x=>{clearTimeout(t);resolve(x);});a.emit('message',{_id:id,command,message,callback:{id},from,user});
 });
 return {a,send};
}
test('real Device Manager protocol: add, native QR dialog, approve, live card, suspend, delete',async()=>{
 const {a,send}=setup();
 let answer=await send('dm:instanceInfo');assert.equal(answer.apiVersion,'v3');assert.equal(answer.actions.find(x=>x.id==='addResident').disabled,false);
 answer=await send('dm:loadDevices');assert.deepEqual(answer.add,[]);
 const form=await send('dm:instanceAction',{actionId:'addResident'});assert.equal(form.type,'form');assert.equal(form.form.schema.items.person.type,'text');
 const invitation=await send('dm:actionProgress',{origin:form.origin,data:{person:'MaxMustermann'}});assert.equal(invitation.type,'form');assert.match(invitation.form.schema.items._link.href,/^https:/);assert.equal(invitation.form.schema.items._qr.type,'qrCode');assert.equal(invitation.form.schema.items._qr.data,invitation.form.schema.items._link.href);await send('dm:actionProgress',{origin:invitation.origin,data:{}});await a.command('attach',{person:'MaxMustermann',token:B.token(12345)});await send('dm:loadDevices');const qr=await send('dm:deviceAction',{deviceId:'MaxMustermann',actionId:'showQr'});assert.equal(qr.type,'form');
 const qrItem=qr.form.schema.items._qr;assert.equal(qrItem.type,'qrCode');assert.ok(qrItem.data.startsWith('GEOCHECK-CONFIG3:'));
 const payload=JSON.parse(qrItem.data.split(':').slice(1).join(':')); assert.equal(payload.person,'MaxMustermann');assert.equal(payload.lat,49.9);assert.equal(payload.lon,10.9);
 const r=a.records.get('MaxMustermann');assert.equal(payload.key,r.key);
 const png=await a.makeQr(r);assert.match(png,/^data:image\/png;base64,/);assert.deepEqual(Buffer.from(png.split(',')[1],'base64').subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
 answer=await send('dm:actionProgress',{origin:qr.origin,data:{}});assert.equal(answer.type,'result');assert.equal(answer.result.refresh,'devices');
 answer=await send('dm:loadDevices');assert.equal(answer.add.length,1);const card=answer.add[0];assert.deepEqual(card.identifier,{objectId:'geocheck.0.residents.MaxMustermann',property:'native.cardSummary'});assert.ok(card.actions.some(x=>x.id==='approve'));assert.ok(card.actions.some(x=>x.id==='showQr'));for(const [field,suffix] of [['_status','status'],['_available','available'],['_seen','last_seen'],['_source','source']]){
  const row=card.customInfo.schema.items[field];assert.equal(row.oid,'geocheck.0.residents.MaxMustermann.'+suffix);assert.equal(row.type,'state');assert.equal(row.readOnly,true);assert.equal(row.foreign,true);
 }assert.ok(!JSON.stringify(card).includes(r.key));
 r.phase='pending';r.telegramId='12345'; // no second loadDevices: approval works on the original card
 let confirm=await send('dm:deviceAction',{deviceId:r.person,actionId:'approve'});assert.equal(confirm.type,'confirm');assert.match(confirm.confirm,/12345/);
 let rejected=await send('dm:actionProgress',{origin:confirm.origin,confirm:true},'system.adapter.admin.1');assert.equal(rejected.error.code,403);assert.equal(r.phase,'pending');
 let message=await send('dm:actionProgress',{origin:confirm.origin,confirm:true});assert.equal(message.type,'message');assert.equal(r.phase,'approved');
 await send('dm:actionProgress',{origin:message.origin});
 answer=await send('dm:loadDevices');assert.equal(r.phase,'approved');
 confirm=await send('dm:deviceAction',{deviceId:r.person,actionId:'suspend'});message=await send('dm:actionProgress',{origin:confirm.origin,confirm:true});await send('dm:actionProgress',{origin:message.origin});assert.equal(r.phase,'suspended');
 answer=await send('dm:loadDevices');assert.equal(r.phase,'suspended');
 confirm=await send('dm:deviceAction',{deviceId:r.person,actionId:'deleteResident'});answer=await send('dm:actionProgress',{origin:confirm.origin,confirm:false});assert.equal(answer.result.refresh,'none');assert.ok(a.records.has(r.person));
 confirm=await send('dm:deviceAction',{deviceId:r.person,actionId:'deleteResident'});message=await send('dm:actionProgress',{origin:confirm.origin,confirm:true});await send('dm:actionProgress',{origin:message.origin});assert.ok(!a.records.has(r.person));
});
test('native administration only: no unauthorized QR, no protected data in list',async()=>{
 const {send,a}=setup();const bad=await send('dm:instanceInfo',{},'system.adapter.admin.0','system.user.other');assert.equal(bad.error.code,403);
 assert.equal(a.records.size,0);
 const config=require('../admin/jsonConfig.json');assert.equal(config.items.standardResidents.items._dm.type,'deviceManager');assert.equal(config.items.settings.items.wifi.minRows,3);assert.ok(!('multiline' in config.items.settings.items.wifi));
 assert.equal(require('../io-package.json').common.adminUI.config,'json');
});

test('existing channel publishes live registration changes without extra states',async()=>{
 const {a}=setup();delete a.publish;const changes=[];const states=[];
 a.setObjectNotExistsAsync=async()=>{};a.extendObjectAsync=async(id,obj)=>{if(obj.native.registration!==undefined)changes.push([id,obj.native.registration]);};a.setStateAsync=async(id)=>states.push(id);
 const r=P.issue('LiveTest',B.household(P.config(a.config,a.bot,await a.getForeignObjectAsync('system.config')),12345));
 await a.publish(r);r.phase='pending';r.telegramId='12345';await a.publish(r);await a.publish(r);
 assert.deepEqual(changes,[['residents.LiveTest','QR bereit'],['residents.LiveTest','Freigabe ausstehend · 12345']]);
 assert.equal(new Set(states).size,5);
});

test('live reception expires even when the most recent status is already UNKNOWN',async()=>{
 const {a}=setup();delete a.publish;const changes=[];const written=[];
 a.setObjectNotExistsAsync=async()=>{};a.extendObjectAsync=async(id,obj)=>{if(obj.native.cardSummary!==undefined)changes.push(obj.native.cardSummary);};a.setStateAsync=async(id,value)=>written.push([id,value]);
 const r=P.issue('LiveTest',B.household(P.config(a.config,a.bot,await a.getForeignObjectAsync('system.config')),12345));
 r.phase='approved';r.telegramId='12345';a.records.set(r.person,r);
 await a.publish(r);assert.match(changes.at(-1),/^Noch keine Meldung/);
 r.lastSeen=Date.now();r.status='AWAY';r.source='GPS';await a.publish(r);
 assert.match(changes.at(-1),/^Online/);assert.deepEqual(written.at(-4),['residents.LiveTest.status','AWAY']);
 assert.deepEqual(written.at(-3),['residents.LiveTest.available',false]);
 r.status='UNKNOWN';await a.publish(r);assert.match(changes.at(-1),/^Online/);
 r.lastSeen=Date.now()-a.statusTtl()-1;const count=written.length;await a.expire();
 assert.match(changes.at(-1),/^Offline/);assert.equal(written.length,count);
 r.phase='suspended';await a.publish(r);assert.match(changes.at(-1),/^Kein Empfang/);
 assert.equal(new Set(written.map(x=>x[0])).size,5);
});
