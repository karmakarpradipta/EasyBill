import type { Area } from "react-easy-crop";

export type CroppableAvatarMime = "image/webp" | "image/png" | "image/jpeg";

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", () =>
      reject(new Error("Could not load selected image.")),
    );
    img.src = src;
  });
}

function getRotatedBounds(width: number, height: number, rotationDeg: number) {
  const rad = (rotationDeg * Math.PI) / 180;
  return {
    width:
      Math.abs(Math.cos(rad) * width) + Math.abs(Math.sin(rad) * height),
    height:
      Math.abs(Math.sin(rad) * width) + Math.abs(Math.cos(rad) * height),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: CroppableAvatarMime,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Renders the user-adjusted crop (`croppedAreaPixels`, rotation/tilt, and H/V flip)
 * onto a `512x512` HTML5 canvas and returns a compact `File` ready for upload.
 */
export async function renderAdjustedAvatarFile({
  imageSrc,
  croppedAreaPixels,
  rotation,
  flipHorizontal,
  flipVertical,
  outputSize = 512,
}: {
  imageSrc: string;
  croppedAreaPixels: Area;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  outputSize?: number;
}): Promise<File> {
  const image = await loadHtmlImage(imageSrc);
  const rad = (rotation * Math.PI) / 180;
  const { width: rotWidth, height: rotHeight } = getRotatedBounds(
    image.naturalWidth,
    image.naturalHeight,
    rotation,
  );

  const stageCanvas = document.createElement("canvas");
  stageCanvas.width = Math.max(1, Math.round(rotWidth));
  stageCanvas.height = Math.max(1, Math.round(rotHeight));
  const stageCtx = stageCanvas.getContext("2d");
  if (!stageCtx) {
    throw new Error("Canvas context is unavailable.");
  }

  // Match react-easy-crop CSS transform order: translate -> rotate -> scale(flip)
  stageCtx.translate(stageCanvas.width / 2, stageCanvas.height / 2);
  stageCtx.rotate(rad);
  stageCtx.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);
  stageCtx.drawImage(
    image,
    -image.naturalWidth / 2,
    -image.naturalHeight / 2,
  );

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) {
    throw new Error("Canvas context is unavailable.");
  }

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(
    stageCanvas,
    croppedAreaPixels.x,
    croppedAreaPixels.y,
    Math.max(1, croppedAreaPixels.width),
    Math.max(1, croppedAreaPixels.height),
    0,
    0,
    outputSize,
    outputSize,
  );

  const webpBlob = await canvasToBlob(outCanvas, "image/webp", 0.9);
  if (webpBlob && webpBlob.type === "image/webp") {
    return new File([webpBlob], "avatar.webp", { type: "image/webp" });
  }

  const pngBlob = await canvasToBlob(outCanvas, "image/png");
  if (pngBlob) {
    return new File([pngBlob], "avatar.png", { type: "image/png" });
  }

  throw new Error("Failed to encode adjusted profile photo.");
}
