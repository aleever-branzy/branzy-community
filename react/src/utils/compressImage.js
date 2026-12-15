import imageCompression from "browser-image-compression";

// Единая политика сжатия вложений чата. Native-аналог —
// native_app_branzy/utils/compressMedia.ts, константы держим одинаковыми.
const IMAGE_MAX_SIDE = 2048;
const IMAGE_QUALITY = 0.8;
// Ниже порога перекодирование почти ничего не даёт, а качество теряется.
const IMAGE_MIN_BYTES = 300 * 1024;

// gif/webp могут быть анимированными — перекодирование их ломает.
const SKIP_MIMES = new Set(["image/gif", "image/webp"]);

function kb(bytes) {
  return (bytes / 1024).toFixed(0) + " КБ";
}

function logSize(name, before, after, note) {
  const gain = after < before ? " (−" + Math.round((1 - after / before) * 100) + "%)" : "";
  console.log("[compress] " + name + ": было " + kb(before) + " → стало " + kb(after) + gain + (note || ""));
}

function replaceExtension(name, extension) {
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name) + "." + extension;
}

// PNG → JPEG: прозрачность заливаем белым (иначе JPEG даст чёрный фон).
async function pngToJpeg(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  return new Promise(function (resolve, reject) {
    canvas.toBlob(function (blob) {
      blob ? resolve(blob) : reject(new Error("toBlob failed"));
    }, "image/jpeg", IMAGE_QUALITY);
  });
}

/**
 * Сжимает фото перед отправкой в чат. Всегда возвращает File: при любой
 * ошибке (HEIC, который браузер не декодирует, и т.п.), а также если
 * результат не меньше исходника — сам исходный файл. Сжатие не должно
 * блокировать отправку.
 */
export async function compressImageForChat(file) {
  const mime = String((file && file.type) || "").split(";")[0].trim().toLowerCase();
  if (!mime.startsWith("image/")) return file;
  if (SKIP_MIMES.has(mime)) {
    logSize(file.name, file.size, file.size, " — " + mime + " не сжимаем");
    return file;
  }
  if (file.size < IMAGE_MIN_BYTES) {
    logSize(file.name, file.size, file.size, " — мало, пропущено");
    return file;
  }

  try {
    const blob = mime === "image/png"
      ? await pngToJpeg(file)
      : await imageCompression(file, {
          maxWidthOrHeight: IMAGE_MAX_SIDE,
          initialQuality: IMAGE_QUALITY,
          fileType: "image/jpeg",
          useWebWorker: true,
          // Без лимита по МБ: размер определяют сторона и качество.
          maxSizeMB: Number.POSITIVE_INFINITY,
          preserveExif: false,
        });
    if (!blob || blob.size >= file.size) {
      logSize(file.name, file.size, blob ? blob.size : file.size, " — не меньше, отправляем оригинал");
      return file;
    }
    logSize(file.name, file.size, blob.size);
    return new File([blob], replaceExtension(file.name, "jpg"), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch (e) {
    console.log("[compress] " + file.name + ": не удалось сжать, отправляем оригинал", e);
    return file;
  }
}
