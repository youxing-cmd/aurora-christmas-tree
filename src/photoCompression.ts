import { extractDateFromFilename } from './config/kitConfig';
import type { StoredPhoto } from './photoStorage';

export const compressPhoto = async (file: File): Promise<StoredPhoto> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('单张图片不能超过 15 MB');
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('图片读取超时')), 10000);
      image.onload = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      image.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('图片无法解码'));
      };
      image.src = sourceUrl;
    });
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器无法处理图片');
    context.fillStyle = '#0b1a14';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('图片压缩失败'))),
        'image/jpeg',
        0.82,
      );
    });
    return {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      name: file.name,
      blob,
      createdAt: Date.now(),
      date: extractDateFromFilename(file.name),
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
};
