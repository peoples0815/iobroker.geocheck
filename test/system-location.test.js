'use strict';
const B=require('./bot-fixture');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const P=require('../lib/protocol');
const original=Module._load;
let factory;
try{
 Module._load=function(name,...args){
  if(name==='@iobroker/adapter-core')return {Adapter:class{on(){}}};
  if(name==='qrcode')return {toDataURL:async payload=>payload};
  return original.call(this,name,...args);
 };
 factory=require('../main');
}finally{Module._load=original;}
function adapter(){
 const instance=factory();
 instance.config={apiId:123,apiHash:'a'.repeat(32),lat:10,lon:20,home:150,near:1000,far:10000};
 instance.bot='Test_GeoBot';instance.system={common:{latitude:49.9,longitude:10.9}};
 instance.getForeignObjectAsync=async id=>{assert.equal(id,'system.config');return instance.system;};
 instance.save=async()=>{};instance.publish=async()=>{};
 instance.makeQr=async r=>P.qr(r);
 B.mock(instance);
 return instance;
}
test('admin location and new invitation read latest system configuration, not old instance values',async()=>{
 const instance=adapter();
 assert.equal(await instance.command('location',{}),'Breitengrad: 49.900000 · Längengrad: 10.900000 (aus ioBroker)');
 await B.issue(instance,'Test');
 assert.equal(instance.records.get('Test').household.lat,49.9);
 instance.system={common:{latitude:'49.95',longitude:'10.95'}};
 const original=Module._load;
 try{
  Module._load=function(name,...args){if(name==='qrcode')return {toDataURL:async payload=>payload};return original.call(this,name,...args);};
  const result=await instance.command('qr',{person:'Test'});
  const data=JSON.parse(result.qr.substring('GEOCHECK-CONFIG3:'.length));
  assert.equal(data.lat,49.95);assert.equal(data.lon,10.95);
  assert.equal(instance.records.get('Test').household.lat,49.95);
 }finally{Module._load=original;}
});
test('missing system settings prevent validation and new invitation even with legacy instance coordinates',async()=>{
 const instance=adapter();instance.system={common:{latitude:'',longitude:10.9}};
 await assert.rejects(instance.command('issue',{person:'Test'}),/Heimatposition/);
 assert.equal(instance.records.size,0);
 await assert.rejects(instance.command('validate',{}),/Heimatposition/);
 await assert.rejects(instance.command('location',{}),/Heimatposition/);
});
test('integer radii and minimum depending on configured home network',()=>{
 const system={common:{latitude:49.9,longitude:10.9}},base={home:50,near:1000,far:10000};
 const conf=c=>P.config({...base,...c},'ExampleGeoBot',system);
 assert.equal(conf({wifi:'Home'}).home,50);
 assert.throws(()=>conf({wifi:' '}),/mindestens 100/);
 assert.equal(conf({home:100,wifi:''}).home,100);
 assert.throws(()=>conf({home:49,wifi:'Home'}),/mindestens 50/);
 for(const key of ['home','near','far'])assert.throws(()=>conf({wifi:'Home',[key]:base[key]+0.5}),/ganze Meter/);
 assert.throws(()=>conf({wifi:'Home',near:50}),/Nahradius/);
 assert.throws(()=>conf({wifi:'Home',far:999}),/Äußerer Radius/);
});
