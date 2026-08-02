const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_STORED_DATA_URL_LENGTH = 1_450_000;
const MAX_EDGE = 1600;

const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('无法读取这张图片，请换一张 JPG、PNG 或 WebP 图片'));
  image.src = url;
});

export const compressVisitorImage = async (file: File): Promise<string> => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('仅支持 JPG、PNG 和 WebP 图片');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('原图不能超过 12MB');
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(sourceUrl);
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    let width = Math.max(1, Math.round(image.naturalWidth * scale));
    let height = Math.max(1, Math.round(image.naturalHeight * scale));
    let quality = 0.84;
    let result = '';

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前浏览器无法处理图片');
      context.fillStyle = '#111827';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      result = canvas.toDataURL('image/jpeg', quality);
      if (result.length <= MAX_STORED_DATA_URL_LENGTH) return result;
      quality = Math.max(0.58, quality - 0.07);
      width = Math.max(720, Math.round(width * 0.86));
      height = Math.max(480, Math.round(height * 0.86));
    }

    if (result.length > MAX_STORED_DATA_URL_LENGTH) {
      throw new Error('压缩后的图片仍然过大，请选择尺寸较小的照片');
    }
    return result;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
};
