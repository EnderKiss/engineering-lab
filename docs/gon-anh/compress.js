export function cropBox(w, h, ratio = 0) {
  if (!Number.isFinite(ratio) || ratio < 0) throw Error("Tỷ lệ không hợp lệ.");
  const width = ratio ? Math.min(w,h * ratio) : w;
  const height = ratio ? Math.min(h,w / ratio) : h;
  return { x:(w-width)/2, y:(h-height)/2, width, height };
}

export async function compress(file, limit, edge, type, ratio = 0, signal) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 25000000
  )
    throw Error("Chỉ nhận JPG, PNG hoặc WebP tối đa 25 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 50000000)
      throw Error("Ảnh vượt quá 50 triệu điểm ảnh.");
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d");
    const mime = "image/" + type;
    const encode = (quality) =>
      new Promise((resolve, reject) =>
        canvas.toBlob(
          (blob) => {
            if (blob?.type === mime) resolve(blob);
            else reject(Error("Trình duyệt không hỗ trợ định dạng này."));
          },
          mime,
          quality,
        ),
      );
    const box = cropBox(bitmap.width, bitmap.height, ratio);
    let scale = Math.min(1, edge / Math.max(box.width, box.height));
    // Try progressively smaller dimensions only if minimum quality exceeds the cap.
    for (let step = 0; step < 12; step++) {
      signal?.throwIfAborted();
      canvas.width = Math.max(1, Math.round(box.width * scale));
      canvas.height = Math.max(1, Math.round(box.height * scale));
      if (type === "jpeg") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);
      let low = 0.46,
        high = 0.95;
      let best = await encode(high);
      if (best.size > limit) {
        best = await encode(low);
        if (best.size > limit) {
          scale *= Math.min(0.85, Math.sqrt(limit / best.size) * 0.94);
          continue;
        }
        for (let i = 0; i < 6; i++) {
          signal?.throwIfAborted();
          const mid = (low + high) / 2,
            trial = await encode(mid);
          if (trial.size <= limit) {
            best = trial;
            low = mid;
          } else high = mid;
        }
      }
      return { blob: best, width: canvas.width, height: canvas.height };
    }
    throw Error("Không đạt dung lượng yêu cầu. Hãy tăng giới hạn.");
  } finally {
    bitmap.close();
  }
}
