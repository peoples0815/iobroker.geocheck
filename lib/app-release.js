'use strict';
const API='https://api.github.com/repos/peoples0815/GeoCheck/releases/latest';
const DAY=86400000,HOUR=3600000;
function parseRelease(data){
 if(!data||data.draft||data.prerelease||!/^v?\d+\.\d+\.\d+$/.test(data.tag_name||''))return {state:'unavailable'};
 const published=Date.parse(data.published_at);
 if(!Number.isFinite(published))return {state:'unavailable'};
 const asset=Array.isArray(data.assets)&&data.assets.some(a=>a.name==='GeoCheck.apk'&&a.state==='uploaded'&&a.size>0);
 return {state:asset?'available':'missingApk',version:data.tag_name.replace(/^v/,''),published:new Date(published).toISOString()};
}
// Cached only in memory. No resident data, headers with secrets, or new states.
function createReleaseLookup(fetcher=globalThis.fetch,now=Date.now){
 let cached=null,nextAt=0,pending=null;
 return async function lookup(){
  if(pending)return pending;
  if(cached&&now()<nextAt)return cached;
  pending=(async()=>{
   try{
    const response=await fetcher(API,{headers:{Accept:'application/vnd.github+json','User-Agent':'ioBroker-GeoCheck'},signal:AbortSignal.timeout(8000),redirect:'error'});
    let value;
    if(response.status===404)value={state:'unavailable'};
    else if(!response.ok)throw Error('GitHub');
    else value=parseRelease(await response.json());
    cached={...value,checked:now()};nextAt=now()+DAY;
   }catch{
    cached=cached&&cached.version?{...cached,stale:true}:{state:'offline',checked:now()};
    nextAt=now()+HOUR;
   }
   return cached;
  })();
  try{return await pending;}finally{pending=null;}
 };
}
module.exports={API,parseRelease,createReleaseLookup};
