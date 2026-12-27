import assert from "node:assert/strict";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {vietQR} from "../app/vietqr.ts";
for(const amount of [1,125000,99999999999]){
  const value=vietQR("970436","0012345678",amount,"Chia tien");
  const {size,data}=QRCode.create(value,{errorCorrectionLevel:"M"}).modules;
  const n=(size+8)*6;
  const pixels=new Uint8ClampedArray(n*n*4).fill(255);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=Math.floor(y/6)-4,j=Math.floor(x/6)-4;
    if(i>=0 && i<size && j>=0 && j<size && data[i*size+j])
      pixels.fill(0,(y*n+x)*4,(y*n+x)*4+3);
  }
  assert.equal(jsQR(pixels,n,n)?.data,value);
}
console.log("3 VietQR matrices decoded successfully");
