import { Headphones, KeyRound, Wifi, Printer, PanelsTopLeft, ShieldCheck } from "lucide-react";
import {
  getChatGPTUser,
  chatGPTSignInPath,
  chatGPTSignOutPath,
} from "./chatgpt-auth";
import Desk from "./desk";
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await getChatGPTUser();
  return (
    <>
      <header>
        <nav>
          <b>
            <img width="34" height="34" alt="" src="/favicon.svg" /> Deskflow
          </b>
          {user ? (
            <div className="line">
              <small>{user.email}</small>
              <a target="_top" href={chatGPTSignOutPath()}>
                Đăng xuất
              </a>
            </div>
          ) : (
            <small><Headphones size={18}/> Trung tâm hỗ trợ IT</small>
          )}
        </nav>
      </header>
      {user ? (
        <Desk />
      ) : (
        <main className="welcome">
          <h1>Hỗ trợ IT cho <span>cả nhóm.</span></h1>
          <p>Gửi yêu cầu, phân công kỹ thuật viên và theo dõi từng hạn xử lý.</p>
          <a className="primary" href={chatGPTSignInPath("/")} target="_top">Đăng nhập bằng ChatGPT</a>
          <small>Đăng nhập để tạo nhóm hoặc tham gia bằng mã mời.</small>
          <section className="preview" aria-label="Hàng đợi minh họa">
            <div className="sampleTitle"><PanelsTopLeft/> Hàng đợi hỗ trợ <small>Dữ liệu minh họa</small></div>
            {[
              {title:"Khôi phục quyền truy cập", Icon:KeyRound, state:"Đang xử lý",person:"Minh Anh", due:"Còn 35 phút"},
              {title:"Mất kết nối Wi-Fi tầng 3", Icon:Wifi, state:"Mới",person:"Chưa nhận",due:"Còn 2 giờ"},
              {title:"Cài đặt máy in phòng họp", Icon:Printer, state:"Đã xong",person:"Đức Huy",due:"Đúng hạn"},
            ].map(({title,Icon,state,person,due}, i) => (
              <div key={title} className="sample">
                <Icon/><b>{title}</b><small>{person}</small>
                <em className={["working", "open", "done"][i]}>{state}</em>
                <small>{due}</small>
              </div>
            ))}
          </section>
          <small><ShieldCheck size={17}/> Quyền xem phiếu phụ thuộc vào vai trò trong nhóm.</small>
        </main>
      )}
    </>
  );
}
