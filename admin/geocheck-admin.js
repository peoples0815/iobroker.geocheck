'use strict';
(() => {
 const $id=id=>document.getElementById(id);
 const fields=['token','apiId','apiHash','home','near','far','wifi','timeout'];
 const numeric=new Set(['apiId','home','near','far','timeout']);
 let original={},changed=()=>{},dirty=false,overview=null,busy=false,refreshing=false,loaded=false;
 const phases={invited:['QR bereit','warn'],pending:['Freigabe ausstehend','warn'],approved:['Freigegeben','ok'],suspended:['Gesperrt','bad'],expired:['Einladung abgelaufen','warn'],revoked:['Widerrufen','bad']};
 const statuses={HOME:'Zu Hause',NEARBY:'In der Nähe',RETURNING:'Auf dem Heimweg',AWAY:'Abwesend',UNKNOWN:'Unbekannt'};
 function elem(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;}
 function notify(message,error=false){const n=$id('notice');n.textContent=message;n.className=error?'error':'';n.hidden=!message;}
 function rpc(command,data={}){return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Keine Antwort von GeoCheck. Ist die Instanz gestartet?')),22000);
  try{socket.emit('sendTo',adapter+'.'+instance,command,data,(answer)=>{
   clearTimeout(timer);
   if(!answer||typeof answer!=='object')return reject(Error('Keine gültige Antwort. Bitte GeoCheck-Instanz aktualisieren und neu starten.'));
   if(answer.error)return reject(Error(answer.error));resolve(answer);
  });}catch(e){clearTimeout(timer);reject(Error('Verbindung zum ioBroker-Admin fehlgeschlagen.'));}
 });}
 function setTab(settings){$id('settingsPage').hidden=!settings;$id('residentsPage').hidden=settings;for(const [id,selected] of [['tabSettings',settings],['tabResidents',!settings]]){$id(id).classList.toggle('selected',selected);$id(id).setAttribute('aria-selected',String(selected));}}
 function updateControls(){const name=$id('person').value.trim();$id('issue').disabled=busy||dirty||!overview?.bot||!/^[A-Za-z0-9_-]{1,48}$/.test(name);$id('refresh').disabled=refreshing||busy;$id('validate').disabled=busy||dirty;for(const el of $id('residentList').querySelectorAll('button'))el.disabled=busy||dirty;}
 function time(t){return t?new Date(t).toLocaleString('de-DE'):'—';}
 function qrClose(){const d=$id('qrDialog');if(d.open)d.close();$id('qrImage').removeAttribute('src');}
 function showQr(reply){
  if(typeof reply.qr!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(reply.qr))throw Error('QR-Code fehlt oder konnte nicht angezeigt werden.');
  $id('qrTitle').textContent='Einladung für '+reply.person;$id('qrImage').src=reply.qr;$id('qrExpiry').textContent='Gültig bis '+time(reply.expires);if(!$id('qrDialog').open)$id('qrDialog').showModal();
 }
 async function action(command,data={},confirmation=''){
  if(busy||dirty)return;if(confirmation&&!window.confirm(confirmation))return;
  busy=true;updateControls();notify('');
  try{const response=await rpc(command,data);if(response.qr)showQr(response);if(command==='issue')$id('person').value='';notify(response.result||'Änderung gespeichert.');}
  catch(e){notify(e.message,true);}
  finally{busy=false;await refresh(true);updateControls();}
 }
 function rowButton(container,label,command,resident,style='',confirmation='',extra={}){
  const btn=elem('button',style,label);btn.type='button';btn.addEventListener('click',()=>action(command,{person:resident.person,...extra},confirmation));container.append(btn);
 }
 function draw(data){
  overview=data;$id('summary').hidden=false;const residents=Array.isArray(data.residents)?data.residents:[];
  $id('total').textContent=residents.length;$id('active').textContent=residents.filter(r=>r.phase==='approved').length;$id('pending').textContent=residents.filter(r=>r.phase==='pending').length;
  const connection=$id('connection');connection.className='pill '+(data.connected?'ok':data.bot?'warn':'bad');connection.textContent=data.connected?'Telegram verbunden':data.bot?'Empfang gestört':'Telegram offline';
  $id('botLine').textContent=(data.bot?'@'+data.bot+' · ':'')+(data.connected?'Nachrichtenempfang aktiv.':data.lastError||'Warte auf Telegram-Empfang.')+(dirty?' · Einstellungen zuerst speichern.':'');
  $id('location').textContent=data.location?'Breitengrad: '+data.location.lat.toFixed(6)+' · Längengrad: '+data.location.lon.toFixed(6):data.locationError||'Heimatposition fehlt.';
  const list=$id('residentList');list.replaceChildren();if(!residents.length)list.append(elem('p','hint','Noch keine Bewohner registriert. Erstelle oben die erste Einladung.'));
  for(const r of residents){
   const card=elem('article','resident');const top=elem('div','resident-top');top.append(elem('div','resident-name',r.person));const phase=phases[r.phase]||[r.phase,'warn'];top.append(elem('span','pill '+phase[1],phase[0]));card.append(top);
   const detail=elem('div','details');for(const [label,value] of [['Anwesenheitsstatus',statuses[r.status]||'Unbekannt'],['Telegram-ID',r.telegramId||'—'],['Letzte Meldung',time(r.lastSeen)],...(r.phase==='invited'?[['Einladung bis',time(r.expires)]]:[])]){const field=elem('div');field.append(elem('b','',label+': '),document.createTextNode(value));detail.append(field);}card.append(detail);
   const actions=elem('div','actions');
   if(r.phase==='invited')rowButton(actions,'QR anzeigen','qr',r);
   if(r.phase==='pending'){card.append(elem('p','hint','Telegram-ID mit dem Bewohner abgleichen und erst dann freigeben.'));rowButton(actions,'Freigeben','approve',r,'','Telegram-ID '+r.telegramId+' für '+r.person+' freigeben? Auch die Identität des Bewohners bestätigen.',{telegramId:r.telegramId});}
   if(r.phase==='approved')rowButton(actions,'Sperren','suspend',r,'secondary','Bewohner '+r.person+' vorübergehend sperren?');
   if(r.phase==='suspended')rowButton(actions,'Entsperren','resume',r);
   if(['expired','revoked'].includes(r.phase))rowButton(actions,'Neue Einladung','issue',r);
   else rowButton(actions,'Neu registrieren','rotate',r,'secondary','Bisherigen Schlüssel von '+r.person+' widerrufen und einen neuen QR-Code erstellen?',{confirm:'JA'});
   if(!['expired','revoked'].includes(r.phase))rowButton(actions,'Widerrufen','revoke',r,'secondary','Schlüssel von '+r.person+' endgültig widerrufen?',{confirm:'JA'});
   rowButton(actions,'Löschen','delete',r,'danger','Bewohner '+r.person+' und seine GeoCheck-Datenpunkte unwiderruflich löschen?',{confirm:'JA'});
   card.append(actions);list.append(card);
  }
  updateControls();
 }
 async function refresh(silent=false){if(refreshing||busy)return;refreshing=true;updateControls();
  try{draw(await rpc('overview'));}catch(e){overview=null;$id('connection').className='pill bad';$id('connection').textContent='Adapter nicht erreichbar';$id('botLine').textContent=e.message; if(!silent||!$id('residentList').querySelector('.resident'))$id('residentList').replaceChildren(elem('p','hint','Bewohnerliste nicht verfügbar. Die vorhandenen Bewohner wurden nicht gelöscht.'));}finally{refreshing=false;updateControls();}
 }
 function onInput(){dirty=true;changed();updateControls();$id('botLine').textContent='Einstellungen geändert – bitte zuerst mit dem ioBroker-Speichern-Button speichern.';}
 window.load=(settings,onChange)=>{
  original={...settings};changed=onChange;for(const field of fields){const el=$id(field);el.value=settings[field]??'';el.oninput=onInput;}
  changed(false);dirty=false;
  if(!loaded){
   loaded=true;$id('tabResidents').onclick=()=>setTab(false);$id('tabSettings').onclick=()=>setTab(true);
   $id('person').oninput=updateControls;$id('issue').onclick=()=>action('issue',{person:$id('person').value.trim()});$id('refresh').onclick=()=>refresh();
   $id('validate').onclick=()=>action('validate');$id('closeQr').onclick=qrClose;$id('doneQr').onclick=qrClose;$id('qrDialog').addEventListener('close',()=>$id('qrImage').removeAttribute('src'));
   setInterval(()=>{if(!document.hidden&&!dirty)refresh(true);},5000);
  }
  setTab(!settings.token);refresh();
 };
 window.save=callback=>{const out={...original};for(const field of fields){const v=$id(field).value;out[field]=numeric.has(field)?Number(v):v.trim();}for(const field of ['person','telegramId','confirm'])delete out[field];callback(out);};
})();
