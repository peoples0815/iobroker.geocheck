'use strict';
const crypto=require('node:crypto');
const MAX_JPEG=2100;
// Strictly limit the raster format and dimensions; never accept SVG, URLs, or arbitrary HTML.
function jpegDimensions(b){
 if(b.length<12||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return null;
 let i=2;
 while(i<b.length-4){
  if(b[i++]!==255)return null;
  while(b[i]===255)i++;
  const marker=b[i++];
  if(marker===0xda||marker===0xd9)return null;
  if(i+2>b.length)return null;
  const length=b.readUInt16BE(i);
  if(length<2||i+length>b.length)return null;
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(length<8)return null;
   return {height:b.readUInt16BE(i+3),width:b.readUInt16BE(i+5)};
  }
  i+=length;
 }
 return null;
}
function validate(encoded,hash){
 if(typeof encoded!=='string'||encoded.length>2800||!/^[A-Za-z0-9_-]+$/.test(encoded)||! /^[A-Za-z0-9_-]{43}$/.test(hash))return null;
 const b=Buffer.from(encoded,'base64url');
 if(b.length>MAX_JPEG||b.toString('base64url')!==encoded||crypto.createHash('sha256').update(b).digest('base64url')!==hash)return null;
 const d=jpegDimensions(b);if(!d||d.width!==d.height||d.width<32||d.width>128)return null;
 return b.toString('base64');
}
module.exports={validate,MAX_JPEG,jpegDimensions};
