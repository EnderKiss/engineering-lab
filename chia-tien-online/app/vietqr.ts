// NAPAS account transfer, ASCII fields. Lengths below are byte counts.
function field(tag:string,value:string){
  if(value.length>99)throw Error("Trường dữ liệu quá dài.");
  return tag+String(value.length).padStart(2,"0")+value;
}
export function crc16(data:string){
  let crc=0xffff;
  for(const ch of data){
    crc^=ch.charCodeAt(0)<<8;
    for(let k=0;k<8;k++) crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4,"0");
}
export function vietQR(bin:string,account:string,amount:number,memo:string){
  if(!/^\d{6}$/.test(bin)||!/^\d{4,19}$/.test(account)||
     !Number.isSafeInteger(amount)||amount<1||amount>99999999999||
     !/^[a-zA-Z0-9 ]{0,25}$/.test(memo)) throw Error("Thông tin chuyển khoản không hợp lệ.");
  const receiver=field("00",bin)+field("01",account);
  const network=field("00","A000000727")+field("01",receiver)+field("02","QRIBFTTA");
  const data="000201010212"+field("38",network)+"5303704"+field("54",String(amount))+"5802VN"+
    (memo?field("62",field("08",memo)):"")+"6304";
  return data+crc16(data);
}
