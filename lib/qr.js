'use strict';
const fs=require('node:fs'),path=require('node:path');
const QR=require('qrcode'),{PNG}=require('pngjs');
const DOWNLOAD='https://github.com/peoples0815/GeoCheck/releases/latest/download/GeoCheck.apk';
const logo=PNG.sync.read(fs.readFileSync(path.join(__dirname,'geocheck-logo.png')));
const INK=[23,71,109,255];
// Logo plus white padding cover at most 18% of the symbol width.
// Never obscure finder, timing, alignment, version or format modules.
function logoArea(matrix){
 const n=matrix.size,center=(n-1)/2;
 for(let size=Math.floor(n*(n>80?.12:.18));size>=5;size--){
  let best=null,score=Infinity;
  for(let y=Math.max(0,Math.floor(center-n*.2));y+size<=center+n*.2+1;y++)
   for(let x=Math.max(0,Math.floor(center-n*.2));x+size<=center+n*.2+1;x++){
    const distance=(x+(size-1)/2-center)**2+(y+(size-1)/2-center)**2;
    if(distance>=score)continue;
    let valid=true;
    for(let r=y;r<y+size&&valid;r++)for(let c=x;c<x+size;c++)if(matrix.isReserved(r,c)){valid=false;break;}
    if(valid){best={x,y,size};score=distance;}
   }
  if(best)return best;
 }
 return null;
}
function branded(text,minimumWidth=600){
 let code;
 try{code=QR.create(text,{errorCorrectionLevel:'H'});}
 catch{return QR.toBuffer(text,{width:minimumWidth,margin:4,errorCorrectionLevel:'M',color:{dark:'#17476d',light:'#ffffff'}});}
 // Long personal invitations are deliberately rendered without a logo at M.
 // A smaller matrix improves detection on phones and narrow admin dialogs.
 if(code.modules.size>121)return QR.toBuffer(text,{width:Math.max(minimumWidth,600),margin:4,errorCorrectionLevel:'M',color:{dark:'#17476d',light:'#ffffff'}});
 const matrix=code.modules,n=matrix.size,margin=4,scale=Math.max(6,Math.ceil(minimumWidth/(n+2*margin)));
 const width=(n+2*margin)*scale,img=new PNG({width,height:width});
 img.data.fill(255);
 function rect(x,y,w,h,rgba){
  for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++){const i=(r*width+c)*4;img.data[i]=rgba[0];img.data[i+1]=rgba[1];img.data[i+2]=rgba[2];img.data[i+3]=255;}
 }
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(matrix.get(r,c))rect((c+margin)*scale,(r+margin)*scale,scale,scale,INK);
 const a=logoArea(matrix);
 if(a){
  const x=(a.x+margin)*scale,y=(a.y+margin)*scale,w=a.size*scale,pad=Math.max(2,Math.round(scale*.55)),s=w-2*pad;
  rect(x,y,w,w,[255,255,255,255]);
  for(let r=0;r<s;r++)for(let c=0;c<s;c++){
   const j=(Math.min(logo.height-1,Math.floor(r*logo.height/s))*logo.width+Math.min(logo.width-1,Math.floor(c*logo.width/s)))*4;
   const i=((y+pad+r)*width+x+pad+c)*4,alpha=logo.data[j+3]/255;
   for(let k=0;k<3;k++)img.data[i+k]=Math.round(logo.data[j+k]*alpha+255*(1-alpha));
  }
 }
 return Promise.resolve(PNG.sync.write(img));
}
async function dataURL(text,width){return 'data:image/png;base64,'+(await branded(text,width)).toString('base64');}
module.exports={DOWNLOAD,branded,dataURL,logoArea};
