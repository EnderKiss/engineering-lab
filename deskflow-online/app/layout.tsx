import "./globals.css";
export const metadata = {
  title: "Deskflow · Hỗ trợ IT",
  description: "Quản lý yêu cầu hỗ trợ trong nhóm.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
