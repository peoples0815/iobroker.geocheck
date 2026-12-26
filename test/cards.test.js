'use strict';
const B=require('./bot-fixture');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),P=require('../lib/protocol'),C=require('../lib/cards');
const fs=require('node:fs'),path=require('node:path');
const old=Module._load;let factory;
try{Module._load=function(name,...args){if(name==='@iobroker/adapter-core')return {Adapter:class{on(){}}};return old.call(this,name,...args);};factory=require('../main');}finally{Module._load=old;}
function setup(){
 const a=factory();a.namespace='geocheck.0';a.geoReady=true;a.bot='ExampleGeoBot';a.telegramConnected=true;a.config={apiId:123,apiHash:'a'.repeat(32),home:150,near:1000,far:10000};
 a.getForeignObjectAsync=async()=>({common:{latitude:49.9,longitude:10.9}});a.save=async()=>{};a.publish=async()=>{};a.delObjectAsync=async()=>{};a.reply=async()=>{};a.expire=async()=>{};
 B.mock(a);a.makeQr=async r=>{P.qr(r);return 'data:image/png;base64,AAAA';};
 const rpc=(command,message={},from='system.adapter.admin.0',user='system.user.admin')=>new Promise(resolve=>{a.sendTo=(dest,cmd,result,cb)=>resolve(result);a.admin({callback:{id:1},from,user,command,message});});
 return {a,rpc};
}
test('compact Admin cards: create, refresh, approve, suspend, resume, revoke and delete',async()=>{
 const {a,rpc}=setup();
 let answer=await rpc('cardsAction',{action:'issue',person:'MaxMustermann'});assert.match(answer.createLink,/^https:/);let pending=(await rpc('cardsOverview')).residents[0];answer=await rpc('cardsAction',{action:'attach',person:'MaxMustermann',revision:pending.revision,token:B.token(12345)});assert.match(answer.qr,/^data:image\/png/);
 const rec=a.records.get('MaxMustermann'),secret=rec.key,invite=rec.invite;
 answer=await rpc('cardsOverview');let row=answer.residents[0];
 assert.equal(row.phase,'invited');assert.equal(row.available,false);assert.ok(row.actions.includes('qr'));assert.equal(row.history.changes.length,0);
 for(const hidden of [secret,invite,a.config.apiHash])assert.ok(!JSON.stringify(answer).includes(hidden));
 assert.equal((await rpc('cardsAction',{action:'qr',person:rec.person,revision:row.revision})).qr,'data:image/png;base64,AAAA');
 const obsolete=row.revision;rec.phase='pending';rec.telegramId='12345';
 row=(await rpc('cardsOverview')).residents[0];assert.equal(row.phase,'pending');assert.ok(row.actions.includes('approve'));
 assert.match((await rpc('cardsAction',{action:'approve',person:rec.person,revision:obsolete,telegramId:'12345',confirm:'JA'})).error,/zwischenzeitlich/);
 assert.match((await rpc('cardsAction',{action:'approve',person:rec.person,revision:row.revision,telegramId:'12346',confirm:'JA'})).error,/Telegram-ID/);
 assert.match((await rpc('cardsAction',{action:'approve',person:rec.person,revision:row.revision,telegramId:'12345'})).error,/bestätigt/);
 assert.ok((await rpc('cardsAction',{action:'approve',person:rec.person,revision:row.revision,telegramId:'12345',confirm:'JA'})).result);
 rec.status='HOME';rec.source='BOTH';rec.lastSeen=Date.now();rec.avatar=fs.readFileSync(path.join(__dirname,'profile-fixture.jpg')).toString('base64');
 row=(await rpc('cardsOverview')).residents[0];assert.equal(row.reception,'Online');assert.equal(row.available,true);assert.equal(row.source,'BOTH');assert.match(row.profileImage,/^data:image\/jpeg/);
 assert.equal(row.phase,'approved');assert.ok((await rpc('cardsAction',{action:'suspend',person:rec.person,revision:row.revision,confirm:'JA'})).result);
 row=(await rpc('cardsOverview')).residents[0];assert.equal(row.phase,'suspended');assert.equal(row.status,'UNKNOWN');
 assert.ok((await rpc('cardsAction',{action:'resume',person:rec.person,revision:row.revision})).result);
 row=(await rpc('cardsOverview')).residents[0];assert.ok((await rpc('cardsAction',{action:'revoke',person:rec.person,revision:row.revision,confirm:'JA'})).result);
 row=(await rpc('cardsOverview')).residents[0];assert.equal(row.profileImage,'');assert.equal(row.phase,'revoked');
 assert.ok((await rpc('cardsAction',{action:'delete',person:rec.person,revision:row.revision,confirm:'JA'})).result);assert.equal(a.records.size,0);
});
test('custom UI authorization, stale registration and rejected arbitrary commands',async()=>{
 const {a,rpc}=setup();
 assert.match((await rpc('cardsAction',{action:'issue',person:'Alpha'},'system.adapter.admin.0','system.user.other')).error,/Administrator/);
 await rpc('cardsAction',{action:'issue',person:'Alpha'});const old=(await rpc('cardsOverview')).residents[0];
 assert.match((await rpc('cardsAction',{action:'validate',person:'Alpha',revision:old.revision})).error,/nicht zulässig/);
 await rpc('cardsAction',{action:'rotate',person:'Alpha',revision:old.revision,confirm:'JA'});
 assert.match((await rpc('cardsAction',{action:'delete',person:'Alpha',revision:old.revision,confirm:'JA'})).error,/zwischenzeitlich/);
 assert.equal(a.records.size,1);
});
test('native JSONConfig and module federation bridge use the host React/MUI, with compact widths',async()=>{
 global.HTMLElement=class{};global.customElements={get(){return null;},define(){}};
 const mod=await import('../admin/custom/residents-v026.js');
 const R={createElement(){},useState(){},useEffect(){},useRef(){}},M={Button(){}};
 mod.init({react:{'18.3.1':{get:async()=>()=>({default:R})}},'@mui/material':{'6.5.0':{get:async()=>()=>M}}});
 const exposes=(await mod.get('./Components'))();assert.equal(typeof exposes.default.Residents,'function');assert.equal(typeof exposes.default.AppDownload,'function');
 mod.init({react:{'19.3.1':{get:async()=>()=>R}},'@mui/material':{'9.6.0':{get:async()=>()=>M}}});
 assert.equal(typeof (await mod.get('./Components'))().default.Residents,'function');
 await assert.rejects(mod.get('./Unknown'),/Unknown/);
 const schema=require('../admin/jsonConfig.json'),item=schema.items.residents.items._cards;
 assert.equal(item.type,'custom');assert.equal(item.bundlerType,'module');assert.equal(item.guiApi,2);
 assert.ok(fs.existsSync(path.join(__dirname,'../admin',item.url)));
 assert.equal(schema.items.standardResidents.items._dm.type,'deviceManager');
 const js=fs.readFileSync(path.join(__dirname,'../admin',item.url),'utf8');assert.match(js,/width:320,maxWidth:'100%',height:280/);assert.match(js,/subscribe/);assert.match(js,/cardsOverview/);assert.match(js,/cardsAction/);assert.doesNotMatch(js,/dangerouslySetInnerHTML/);
});
test('resident component structure renders a compact card, masked ID and live history; stale status is not HOME',async()=>{
 global.HTMLElement=class{};global.customElements={get(){return null;},define(){}};
 const mod=await import('../admin/custom/residents-v026.js'),now=Date.now();
 const row={person:'MaxMustermann',phase:'approved',reception:'Online',status:'HOME',source:'BOTH',lastSeen:now,telegramId:'123456789',history:{version:1,baseline:'AWAY',changes:[{ts:now-3600000,status:'HOME'}]},actions:['suspend','delete']};
 const h=(type,props,...children)=>({type,props:props||{},children});
 let hook=0;const state=[[row],'',true,false,false,now,{},'',null,null,'',''];
 const R={createElement:h,useState(initial){return [hook<state.length?state[hook++]:initial,()=>{}];},useEffect(){},useRef(v){return {current:v};}};
 const M=Object.fromEntries(['Button','IconButton','Dialog','DialogTitle','DialogContent','DialogActions','TextField','Menu','MenuItem','Alert','Tooltip'].map(k=>[k,k]));
 const Comp=mod.makeResidents(R,M),tree=Comp({instance:0,theme:{palette:{mode:'light'}}});
 const find=(node,predicate)=>{if(!node||typeof node!=='object')return null;if(predicate(node))return node;for(const child of node.children||[]){const result=find(child,predicate);if(result)return result;}return null;};
 const cardElement=find(tree,n=>typeof n.type==='function'&&n.props.row===row);assert.ok(cardElement);
 const card=cardElement.type(cardElement.props);assert.equal(card.type,'article');assert.equal(card.props.style.width,320);assert.equal(card.props.style.height,280);
 const str=JSON.stringify(card);assert.match(str,/Zu Hause/);assert.match(str,/GPS \+ WLAN/);assert.match(str,/Anwesend: Ja/);assert.ok(!str.includes('123456789'));assert.match(str,/••••••789/);
 const timeline=find(card,n=>n.props?.role==='img');assert.equal(timeline.children.length,2);
 const stale=cardElement.type({...cardElement.props,stale:true});assert.match(JSON.stringify(stale),/Anwesend: Unklar/);
});
test('creation dialog QR, direct Telegram URL and clipboard fallback are distinct from app invitation',async()=>{
 global.HTMLElement=class{};global.customElements={get(){return null;},define(){}};
 const mod=await import('../admin/custom/residents-v026.js');
 const link='https://t.me/newbot/ExampleGeoBot/GC_example_bot?name=GeoCheck%20Test';
 assert.equal(mod.telegramAppLink(link),'tg://newbot?manager=ExampleGeoBot&username=GC_example_bot&name=GeoCheck%20Test');
 assert.throws(()=>mod.telegramAppLink('https://example.com/newbot/x/y?name=x'),/Ungültig/);
 let copied='';assert.equal(await mod.copyCreationLink(link,{clipboard:{writeText:async v=>{copied=v;}}},null),true);assert.equal(copied,link);
 let removed=false,selected=false,focused=false;const field={style:{},setAttribute(){},focus(){},select(){selected=true;},remove(){removed=true;}};
 const doc={body:{appendChild(v){assert.equal(v,field);}},activeElement:{focus(){focused=true;}},createElement(){return field;},execCommand(cmd){assert.equal(cmd,'copy');return true;}};
 assert.equal(await mod.copyCreationLink(link,{},doc),true);assert.equal(field.value,link);assert.ok(selected&&removed&&focused);
 assert.equal(await mod.copyCreationLink(link,{},null),false);
 const h=(type,props,...children)=>({type,props:props||{},children});
 const creation={kind:'createBot',person:'Test',link,appLink:mod.telegramAppLink(link),creationQr:'data:image/png;base64,AAAA',name:'GC_example_bot',expires:Date.now()+10000,title:'Sendebot erstellen'};
 const render=phase=>{
  let i=0;const state=[[{person:'Test',phase,history:{changes:[]},actions:['creationLink']}],'',true,false,false,Date.now(),{},'',null,creation,'',''];
  const R={createElement:h,Fragment:'fragment',useState(v){return [i<state.length?state[i++]:v,()=>{}];},useEffect(){},useRef(v){return {current:v};}};
  const M=Object.fromEntries(['Button','IconButton','Dialog','DialogTitle','DialogContent','DialogActions','TextField','Menu','MenuItem','Alert','Tooltip'].map(k=>[k,k]));
  return JSON.stringify(mod.makeResidents(R,M)({instance:0,theme:{palette:{mode:'light'}}}));
 };
 assert.match(render('creating'),/Telegram-Sendebot-Erstellungslink/);assert.match(render('creating'),/Link kopieren/);assert.doesNotMatch(render('creating'),/GeoCheck-QR anzeigen/);
 assert.match(render('invited'),/GeoCheck-QR anzeigen/);assert.doesNotMatch(render('invited'),/Telegram-Sendebot-Erstellungslink/);
});
