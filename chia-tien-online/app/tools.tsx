"use client";
import {useState} from "react";
import {QrCode,Download} from "lucide-react";
import QRCode from "qrcode";
import banks from "./banks.json";
import {vietQR} from "./vietqr";
import {categories,monthOf,summarize} from "./stats";
import type {Expense} from "./split";
const money=(v:number)=>v.toLocaleString("vi-VN")+" đ";

export function TransferQR({who,max}:{who:string;max:number}){
  const [result,show]=useState<{url:string;summary:string}|null>(null);
  const [error,fail]=useState("");
  return <details className="qr">
    <summary aria-label={"Tạo VietQR cho "+who}><QrCode/>Tạo VietQR</summary>
    <form onChange={()=>{show(null);fail("")}} onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget, data=new FormData(form);
      const bank=banks.find(b=>b.bin===data.get("bin"));
      if(!bank)return;
      const account=String(data.get("account")),amount=Number(data.get("value"));
      try{
        const text=vietQR(bank.bin,account,amount,String(data.get("memo")).trim());
        const url=await QRCode.toDataURL(text,{width:420,margin:4,errorCorrectionLevel:"M"});
        const latest=new FormData(form);
        if([...data].every(([key,value])=>latest.get(key)===value))
          show({url,summary:bank.shortName+" · "+account+" · "+money(amount)});
      }catch{fail("Không thể tạo mã. Hãy kiểm tra lại thông tin.");}
    }}>
      <label>Ngân hàng nhận<select name="bin" defaultValue="" required>
        <option disabled value="">Chọn ngân hàng</option>
        {banks.map(b=><option key={b.bin+b.shortName} value={b.bin}>{b.shortName} · {b.bin}</option>)}
      </select></label>
      <label>Số tài khoản của {who}<input name="account" autoComplete="off" required inputMode="numeric" pattern="[0-9]{4,19}" placeholder="4–19 chữ số"/></label>
      <label>Số tiền (đồng)<input name="value" type="number" min="1" max={Math.min(max,99999999999)} defaultValue={Math.min(max,99999999999)} required/></label>
      <label>Nội dung không dấu<input name="memo" maxLength={25} pattern="[a-zA-Z0-9 ]*" defaultValue="Chia tien"/></label>
      <button>Tạo mã trên thiết bị</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {result&&<div className="qrCard">
      <img src={result.url} alt="Mã VietQR chuyển khoản"/>
      <b>{result.summary}</b><a download="chia-tien.png" href={result.url}><Download size={16}/> Tải mã PNG</a>
      <small>Đối chiếu tên người nhận, tài khoản và số tiền trong ứng dụng ngân hàng. Mã này không tự ghi nhận thanh toán.</small>
    </div>}
  </details>;
}

export function Dashboard({book}:{book:{names:string[];me:number;expenses:(Expense & {at:number})[]}}){
  const [month,set]=useState("");
  const months=[...new Set(book.expenses.map(e=>monthOf(e.at)))].sort().reverse();
  const data=summarize(book.names,book.expenses,month);
  const palette=["#06705a","#e49b43","#456aba","#9367bb","#c24c61","#759390"];
  return <>
    <div className="line spread period"><h2>Thống kê chi tiêu</h2>
      <select aria-label="Thời gian" value={month} onChange={e=>set(e.target.value)}>
        <option value="">Tất cả thời gian</option>
        {months.map(m=><option value={m} key={m}>Tháng {m.slice(5)}/{m.slice(0,4)}</option>)}
      </select>
    </div>
    <div className="metrics">
      <div className="total"><small>Tổng chi · {data.count} khoản</small><strong>{money(data.total)}</strong></div>
      <section><small>Phần bạn chịu</small><h2>{money(data.shares[book.me])}</h2></section>
      <section><small>Bạn đã ứng</small><h2>{money(data.amounts[book.me])}</h2></section>
    </div>
    {!data.total?<section>Chưa có khoản chi trong kỳ này.</section>:<div className="columns">
      <section><h2>Theo danh mục</h2>
        <div className="stack">{data.byCategory.map((v,i)=>
          v>0&&<div key={i} style={{width:v/data.total*100+"%",background:palette[i]}}/>)}</div>
        {data.byCategory.map((v,i)=>v>0&&<div key={i} className="row">
          <i style={{background:palette[i],width:12,height:12}}/><span>{categories[i]} · {(v/data.total*100).toFixed(1)}%</span><b>{money(v)}</b>
        </div>)}
      </section>
      <section><h2>Theo thành viên</h2>
        {book.names.map((name,i)=><div key={i} className="person">
          <div className="line spread"><b>{name}</b><span>{money(data.shares[i])}</span></div>
          <progress max={data.total} value={data.shares[i]}/><small>Đã ứng {money(data.amounts[i])}</small>
        </div>)}
      </section>
    </div>}
    <small>Tính theo tháng ghi sổ ở Việt Nam, không cộng tiền hoàn trả. Khoản cũ chưa phân loại nằm trong mục Khác.</small>
  </>;
}
