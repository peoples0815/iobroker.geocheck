'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.value='';this.hidden=false;this.events={};this.className='';this.classList={toggle(){}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this[k]=v;}
 removeAttribute(k){delete this[k];}
 addEventListener(k,v){this.events[k]=v;}
 querySelectorAll(sel){const result=[];for(const child of this.children)if(child instanceof Node){if(child.tagName===sel)result.push(child);result.push(...child.querySelectorAll(sel));}return result;}
 querySelector(sel){return this.querySelectorAll(sel)[0];}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
}
test('admin UI loads residents, immediately shows new QR and clears its secret on close',async()=>{
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id);};
 const root={residents:[{person:'Existing',phase:'approved',status:'HOME',telegramId:'1234',lastSeen:Date.now()}],bot:'TestGeoBot',connected:true,location:{lat:50,lon:10}};
 const window={confirm:()=>true};const sent=[];
 const context={window,document:{getElementById:get,createElement:t=>new Node(t),createTextNode:t=>t,hidden:false},adapter:'geocheck',instance:0,
  socket:{emit(event,ns,cmd,data,cb){assert.equal(event,'sendTo');assert.equal(ns,'geocheck.0');sent.push(cmd);if(cmd==='issue'){root.residents.push({person:data.person,phase:'invited',status:'UNKNOWN'});cb({qr:'data:image/png;base64,AAAA',person:data.person,expires:Date.now()+900000});}else cb(root);}},
  setTimeout,clearTimeout,setInterval:()=>0,Date,console,Promise};
 vm.runInNewContext(fs.readFileSync(require.resolve('../admin/geocheck-admin.js'),'utf8'),context);
 window.load({token:'fake',apiId:123,apiHash:'fake',home:150,near:1000,far:10000},()=>{});
 await new Promise(r=>setImmediate(r));assert.equal(get('total').textContent,1);assert.equal(get('residentList').children.length,1);
 get('person').value='New';get('person').oninput();assert.equal(get('issue').disabled,false);
 await get('issue').onclick();assert.equal(get('qrDialog').open,true);assert.equal(get('qrImage').src,'data:image/png;base64,AAAA');assert.equal(get('residentList').children.length,2);
 get('doneQr').onclick();assert.equal(get('qrImage').src,undefined);assert.equal(get('qrDialog').open,false);
 get('home').value='200';get('home').oninput();assert.equal(get('issue').disabled,true);
 let settings;window.save(x=>settings=x);assert.equal(settings.home,200);
 assert.ok(sent.includes('issue'));
});
