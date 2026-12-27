import { getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath } from "./chatgpt-auth";
import { Workspace, RememberInvite, SignOut } from "./workspace";
export const dynamic="force-dynamic";

export default async function Page(){
  const user=await getChatGPTUser();
  return <>
    <nav><div className="brand"><i>↗</i>Chia Tiền</div>
      {user ? <div className="line"><small>{user.email}</small><SignOut href={chatGPTSignOutPath("/")} account={user.userId}/></div> :
        <a href="https://enderkiss.github.io/engineering-lab/chia-tien/">Dùng bản trên máy ↗</a>}
    </nav>
    {user ? <Workspace account={user.userId}/> : <main className="hero">
      <div><span className="eyebrow">SỔ CHI TIÊU NHÓM</span>
        <h1>Đi chơi cùng nhau.<br/><em>Chia tiền rõ ràng.</em></h1>
        <p>Ghi lại ai đã trả, chia từng khoản cho đúng người và xem số tiền còn phải chuyển. Cả nhóm dùng chung một sổ trên điện thoại và máy tính.</p>
        <RememberInvite/>
        <a className="primary" href={chatGPTSignInPath("/")} target="_top">Đăng nhập bằng ChatGPT <span>→</span></a>
        <small>Chỉ tài khoản đã tham gia nhóm mới xem được sổ.</small>
      </div>
      <section className="example">
        <div className="line spread"><b>Đà Lạt cuối tuần</b><span className="pill">Ví dụ</span></div>
        <div className="total"><small>Tổng chi · 3 người</small><strong>1.860.000 đ</strong>
          <div className="bar"><i/><i/><i/></div>
          <div className="line spread"><span>Phòng ở</span><span>Ăn uống</span><span>Di chuyển</span></div>
        </div>
        <h3>Cần chuyển</h3>
        <div className="row"><i>B</i><span>Bình → An</span><b>320.000 đ</b></div>
        <div className="row"><i>C</i><span>Chi → An</span><b>260.000 đ</b></div>
      </section>
    </main>}
  </>;
}
