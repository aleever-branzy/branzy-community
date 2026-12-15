// Crop coordinates use the same normalized image space as the native editor.
export const FULL_CROP = { left: 0, top: 0, right: 1, bottom: 1 };

export const CROP_RATIOS = [
  ["1:1", 1], ["3:4", 3 / 4], ["4:3", 4 / 3], ["16:9", 16 / 9], ["9:16", 9 / 16],
];

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

export function centeredCrop(width, height, ratio) {
  if (ratio === null) return FULL_CROP;
  const cropWidth = Math.min(width, height * ratio);
  const cropHeight = cropWidth / ratio;
  const left = (1 - cropWidth / width) / 2;
  const top = (1 - cropHeight / height) / 2;
  return { left, top, right: 1 - left, bottom: 1 - top };
}

export function moveCrop(rect, dx, dy, width, height) {
  const x = clamp(dx / width, -rect.left, 1 - rect.right);
  const y = clamp(dy / height, -rect.top, 1 - rect.bottom);
  return { left: rect.left + x, top: rect.top + y, right: rect.right + x, bottom: rect.bottom + y };
}

export function resizeCrop(rect, corner, dx, dy, width, height, ratio) {
  const left = corner.endsWith("l");
  const top = corner.startsWith("t");
  const next = { ...rect };

  if (ratio === null) {
    const minWidth = Math.min(0.25, 44 / width);
    const minHeight = Math.min(0.25, 44 / height);
    if (left) next.left = clamp(rect.left + dx / width, 0, rect.right - minWidth);
    else next.right = clamp(rect.right + dx / width, rect.left + minWidth, 1);
    if (top) next.top = clamp(rect.top + dy / height, 0, rect.bottom - minHeight);
    else next.bottom = clamp(rect.bottom + dy / height, rect.top + minHeight, 1);
    return next;
  }

  const anchorX = (left ? rect.right : rect.left) * width;
  const anchorY = (top ? rect.bottom : rect.top) * height;
  const maxWidth = Math.min(left ? anchorX : width - anchorX, (top ? anchorY : height - anchorY) * ratio);
  const minWidth = Math.min(maxWidth, Math.max(44, 44 * ratio));
  const deltaX = dx * (left ? -1 : 1);
  const deltaY = dy * (top ? -1 : 1);
  const delta = (deltaX * ratio * ratio + deltaY * ratio) / (ratio * ratio + 1);
  const cropWidth = clamp((rect.right - rect.left) * width + delta, minWidth, maxWidth);
  const cropHeight = cropWidth / ratio;
  if (left) next.left = (anchorX - cropWidth) / width;
  else next.right = (anchorX + cropWidth) / width;
  if (top) next.top = (anchorY - cropHeight) / height;
  else next.bottom = (anchorY + cropHeight) / height;
  return next;
}

export async function editImage(file, image, action, rect) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context || !width || !height) throw new Error("Image is unavailable");

  if (action === "crop") {
    const left = clamp(Math.round(rect.left * width), 0, width - 1);
    const top = clamp(Math.round(rect.top * height), 0, height - 1);
    canvas.width = clamp(Math.round(rect.right * width), left + 1, width) - left;
    canvas.height = clamp(Math.round(rect.bottom * height), top + 1, height) - top;
    context.drawImage(image, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  } else if (action === "rotate") {
    canvas.width = height;
    canvas.height = width;
    context.translate(height, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(image, 0, 0);
  } else {
    canvas.width = width;
    canvas.height = height;
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(image, 0, 0);
  }

  const mime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 1));
  if (!blob) throw new Error("Could not encode edited image");
  const extension = blob.type === "image/jpeg" ? "jpg" : "png";
  const name = file.name.replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${name}.${extension}`, { type: blob.type });
}
