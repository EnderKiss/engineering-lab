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
            <i>≋</i> Deskflow
          </b>
          {user ? (
            <div className="line">
              <small>{user.email}</small>
              <a target="_top" href={chatGPTSignOutPath()}>
                Đăng xuất
              </a>
            </div>
          ) : (
            <small>Hỗ trợ IT</small>
          )}
        </nav>
      </header>
      {user ? (
        <Desk />
      ) : (
        <main className="welcome">
          <div>
            <span className="badge">DESKFLOW / IT</span>
            <h1>Hỗ trợ IT cho cả nhóm</h1>
            <p>
              Gửi yêu cầu, theo dõi tiến độ và xem cách xử lý ở cùng một nơi.
            </p>
            <a className="primary" href={chatGPTSignInPath("/")} target="_top">
              Đăng nhập bằng ChatGPT
            </a>
            <small>
              Sau khi đăng nhập, tạo nhóm mới hoặc nhập mã do quản trị viên cung
              cấp.
            </small>
          </div>
          <div className="preview">
            <strong>Hàng đợi hỗ trợ</strong>
            {[
              ["Khôi phục quyền truy cập", "Đang xử lý"],
              ["Cài đặt máy in", "Mới"],
              ["Kết nối mạng nội bộ", "Đã xong"],
            ].map(([title, state], i) => (
              <div key={title} className="line spread">
                <span>{title}</span>
                <em className={["working", "open", "done"][i]}>{state}</em>
              </div>
            ))}
            <small>Dữ liệu minh họa</small>
          </div>
        </main>
      )}
    </>
  );
}
