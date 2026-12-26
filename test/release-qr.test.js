'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),QR=require('qrcode'),{PNG}=require('pngjs');
const Q=require('../lib/qr'),{parseRelease,createReleaseLookup,API}=require('../lib/app-release');
test('download image is deterministic, contains a logo, and matches permanent link',async()=>{
 const png=await Q.branded(Q.DOWNLOAD,420);
 assert.deepEqual(png,fs.readFileSync('admin/geocheck-download.png'));
 const img=PNG.sync.read(png),matrix=QR.create(Q.DOWNLOAD,{errorCorrectionLevel:'H'}).modules;
 const area=Q.logoArea(matrix);assert.ok(area);assert.ok(area.size<=matrix.size*.18);
 assert.ok(img.width===img.height&&img.width>=420);
 for(let y=area.y;y<area.y+area.size;y++)for(let x=area.x;x<area.x+area.size;x++)assert.equal(Boolean(matrix.isReserved(y,x)),false);
 assert.ok(img.data.some((v,i)=>i%4===1&&v===199));
 assert.match(Q.DOWNLOAD,/\/releases\/latest\/download\/GeoCheck\.apk$/);
});
const release={tag_name:'v3.0.1',published_at:'2026-12-26T12:00:00Z',assets:[{name:'GeoCheck.apk',state:'uploaded',size:123}]};
test('only published full releases with the expected APK are marked available',()=>{
 assert.equal(parseRelease(release).state,'available');
 assert.equal(parseRelease({...release,assets:[]}).state,'missingApk');
 assert.equal(parseRelease({...release,prerelease:true}).state,'unavailable');
 assert.equal(parseRelease({...release,draft:true}).state,'unavailable');
});
test('release info cached one day, shared concurrent request and stale data preserved on temporary failure',async()=>{
 let time=1000000000,calls=0,broken=false;
 const lookup=createReleaseLookup(async(url,options)=>{calls++;assert.equal(url,API);assert.equal(options.redirect,'error');if(broken)throw Error('offline');return {ok:true,status:200,json:async()=>release};},()=>time);
 const [one,two]=await Promise.all([lookup(),lookup()]);assert.equal(one.version,'3.0.1');assert.deepEqual(one,two);assert.equal(calls,1);
 time+=86399999;await lookup();assert.equal(calls,1);
 time++;broken=true;assert.equal((await lookup()).stale,true);assert.equal(calls,2);
 time+=3599999;await lookup();assert.equal(calls,2);
 time++;broken=false;assert.equal((await lookup()).stale,undefined);assert.equal(calls,3);
});
test('native app panel does not add states or configuration fields',()=>{
 const config=require('../admin/jsonConfig.json'),item=config.items.androidApp.items._download;
 assert.equal(item.name,'GeoCheckResidents020/Components/AppDownload');
 assert.equal(item.url,config.items.residents.items._cards.url);
 assert.deepEqual(fs.readdirSync('admin/custom'),['residents-v026.js']);
});
test('download panel renders the local image and fixed links even when GitHub is offline',async()=>{
 global.HTMLElement=class{};global.customElements={get(){return null;},define(){}};
 const mod=await import('../admin/custom/residents-v026.js');
 const R={createElement:(type,props,...children)=>({type,props,children}),useEffect(){},useState(initial){return [initial===null?{state:'offline'}:initial,()=>{}];}};
 const component=mod.makeAppDownload(R,{Button:'button',Alert:'alert'}),tree=component({instance:0});
 const output=JSON.stringify(tree);
 assert.match(output,/geocheck-download\.png/);assert.match(output,/\/releases\/latest\/download\/GeoCheck\.apk/);
 assert.match(output,/Versionsabfrage nicht verfügbar/);assert.match(output,/keine persönlichen Daten/);
});
