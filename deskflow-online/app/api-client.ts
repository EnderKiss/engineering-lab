export async function api<
  T = { id?: string; draft?: string; failed?: boolean; sent?: boolean },
>(action: string, data: object = {}) {
  const res = await fetch("/api/desk", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Deskflow": "1" },
    body: JSON.stringify({ ...data, action }),
  });
  if (res.status === 401) {
    location.reload();
    throw Error("Phiên đăng nhập hết hạn.");
  }
  const result = (await res.json()) as T & { error?: string };
  if (!res.ok) throw Error(result.error || "Vui lòng thử lại.");
  if ((result as { backupWarning?: boolean }).backupWarning)
    alert(
      "Dữ liệu đã lưu nhưng sao lưu tự động thất bại. Hãy báo quản trị viên kiểm tra giới hạn tệp và sao lưu lại.",
    );
  return result;
}
