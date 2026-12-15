export async function uploadImageToMedia(
  file: File,
  token: string,
  opts?: { preserveAlpha?: boolean; maxWidth?: number }
): Promise<string> {
  const preserveAlpha = Boolean(opts?.preserveAlpha);
  const maxWidth = opts?.maxWidth ?? 1280;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('無效的圖片格式'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('無法建立畫布處理圖片'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = preserveAlpha ? 'image/webp' : 'image/jpeg';
        const quality = preserveAlpha ? 0.86 : 0.82;
        resolve(canvas.toDataURL(mime, quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

  const mime = preserveAlpha ? 'image/webp' : 'image/jpeg';
  const ext = preserveAlpha ? '.webp' : '.jpg';
  const cleanName = file.name.replace(/\.[^.]+$/, '') + ext;
  const res = await fetch('/api/admin/media/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ filename: cleanName, mimeType: mime, dataBase64: dataUrl }),
  });
  const json = await res.json();
  if (!res.ok || !json.asset?.url) {
    throw new Error(json.error || '圖片上傳失敗');
  }
  return String(json.asset.url);
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取壓縮檔失敗'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}
