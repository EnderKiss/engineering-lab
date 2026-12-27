"use client";
import {useRef,useState} from "react";
import {BedDouble,CarFront,Utensils, CircleHelp, X, MapPin} from "lucide-react";
export function Help(){
  const modal=useRef<HTMLDialogElement>(null);
  return <>
    <button className="help" onClick={()=>modal.current?.showModal()}><CircleHelp size={18}/>Trợ giúp</button>
    <dialog aria-labelledby="help-title" ref={modal}>
      <div className="line spread"><h2 id="help-title">Dùng Chia Tiền</h2>
        <button aria-label="Đóng" onClick={()=>modal.current?.close()}><X size={19}/></button></div>
      <h3>Muốn chia nhanh một bữa ăn?</h3><p>Chọn “Dùng ngay trên máy này”, nhập tên mọi người và thêm hóa đơn. Bạn có thể sao chép kết quả vào nhóm chat.</p>
      <h3>Muốn cả nhóm cùng ghi chi phí?</h3><p>Đăng nhập, tạo nhóm rồi mở Thành viên. Tạo liên kết mời riêng cho từng người. Mỗi liên kết dùng một lần trong 48 giờ.</p>
      <h3>Đã có nhóm trên máy?</h3><p>Xuất tệp JSON ở bản trên máy. Sau khi đăng nhập, chọn Tạo nhóm rồi chọn Nhập nhóm từ bản trên máy.</p>
    </dialog>
  </>;
}
const rows=[
  {name:"Phòng ở",person:"An",value:"930.000",icon:BedDouble},
  {name:"Ăn uống",person:"Chi",value:"540.000",icon:Utensils},
  {name:"Di chuyển",person:"Bình",value:"390.000",icon:CarFront},
];
export function Example(){
  const [debts,toggle]=useState(false);
  return <aside className="scene" aria-label="Sổ nhóm minh họa">
    <section className="sample">
      <div className="line spread"><span className="place"><MapPin size={16}/>Đà Lạt cuối tuần</span><small>Sổ mẫu</small></div>
      <div className="amountLine">
        <div><small>Tổng chi</small><strong>1.860.000 <span>đ</span></strong></div>
        <div className="faces" aria-label="An, Bình, Chi"><i>A</i><i>B</i><i>C</i></div>
      </div>
      <div className="switcher"><button aria-pressed={!debts} onClick={()=>toggle(false)}>Khoản chi</button>
        <button aria-pressed={debts} onClick={()=>toggle(true)}>Quyết toán</button></div>
      <div aria-live="polite" className="exampleRows">
      {debts ? <>
        <div className="sampleRow"><i>B</i><span>Bình trả An</span><b>230.000 đ</b></div>
        <div className="sampleRow"><i>C</i><span>Chi trả An</span><b>80.000 đ</b></div>
        <div className="sampleRow"><span>Mỗi người chịu</span><b>620.000 đ</b></div>
      </> : rows.map(({name,person,icon:Icon,value})=>
        <div key={name} className="sampleRow"><i><Icon size={18}/></i>
          <span>{name}<small>{person} đã trả</small></span><b>{value} đ</b></div>)}
      </div>
    </section>
  </aside>;
}
