import "./globals.css";
export const metadata = {
  title:"Chia Tiền · Sổ chi tiêu nhóm",
  description:"Chia chi phí, theo dõi hoàn trả và đồng bộ sổ nhóm trên nhiều thiết bị.",
  icons:{icon:"/favicon.svg"},
  referrer:"no-referrer",
};
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="vi"><body>{children}</body></html>;
}
