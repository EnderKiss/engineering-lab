import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from "./chatgpt-auth";
import {Workspace, RememberInvite, SignOut} from "./workspace";
import {Example,Help} from "./welcome";
import {LockKeyhole, Monitor} from "lucide-react";
export const dynamic="force-dynamic";

function Brand(){
  return <div className="brand"><img src="/favicon.svg" width="40" height="40" alt=""/>Chia Tiền</div>;
}
export default async function Page(){
  const user=await getChatGPTUser();
  return user ? <>
    <header><nav><Brand/><div className="line profile">
      <small>{user.email}</small><SignOut href={chatGPTSignOutPath("/")} account={user.userId}/>
    </div></nav></header>
    <Workspace account={user.userId}/>
  </> : <main className="welcome">
    <div className="access">
      <div className="line spread"><Brand/><Help/></div>
      <div className="login">
        <h1>Chia tiền nhóm</h1>
        <p>Ghi lại các khoản chi chung và xem ngay ai cần chuyển bao nhiêu cho ai.</p>
        <RememberInvite/>
        <a className="primary" href={chatGPTSignInPath("/")} target="_top">Đăng nhập bằng ChatGPT</a>
        <small>Để mời bạn bè và đồng bộ trên nhiều thiết bị</small>
        <div className="divider">hoặc</div>
        <a className="guest" href="https://enderkiss.github.io/engineering-lab/chia-tien/"><Monitor size={19}/>Dùng ngay trên máy này</a>
        <small>Không cần đăng nhập · Chỉ lưu trên trình duyệt</small>
      </div>
      <div className="privacy"><LockKeyhole size={16}/>Chỉ thành viên trong nhóm xem được sổ chung.</div>
    </div>
    <Example/>
  </main>;
}
