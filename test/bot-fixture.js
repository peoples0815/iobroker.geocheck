'use strict';
const M=require('../lib/managed');
const token=id=>id+':'+ 'x'.repeat(35);
function mock(a){
 a.api=async(method,body={},timeout,secret)=>{
  if(method==='getMe')return secret?{id:Number(secret.split(':')[0]),is_bot:true,username:'TestSenderBot'+secret.split(':')[0]}:{id:111,is_bot:true,username:a.bot};
  return true;
 };
}
async function issue(a,name,id=12345){await a.command('issue',{person:name});return a.command('attach',{person:name,token:token(id)});}
function household(base={},id=1234){return {...base,receiverId:'111',senderId:String(id),senderBot:'TestSenderBot'+id,senderToken:token(id)};}
module.exports={token,mock,issue,household};
