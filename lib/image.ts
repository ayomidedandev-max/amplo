// Pure image processing for Instagram (no database access), so it can be tested on its own.
import sharp from "sharp";

// Instagram feed posts must be between 4:5 (portrait) and 1.91:1 (landscape).
const MIN_RATIO = 0.8;
const MAX_RATIO = 1.91;
const MAX_WIDTH = 1440;

export type FitMode = "crop" | "fit";

/**
 * Photos inside Instagram's allowed shape keep their natural shape.
 * Taller or wider photos are either cropped to the nearest allowed shape ("crop"),
 * or kept whole on a blurred background of themselves ("fit").
 * For carousels, pass `targetRatio` (the first photo's final shape) and every photo is made exactly that shape.
 * Output is always a JPEG up to 1440 px wide.
 */
export async function prepareForInstagram(input: Buffer, fit: FitMode = "crop", targetRatio?: number) {
  // Respect phone orientation and cap the working size to keep memory low.
  const base = await sharp(input, { failOn: "error" })
    .rotate()
    .resize({ width: 2160, height: 2160, fit: "inside", withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = base.info;
  const ratio = width / height;
  const goal = targetRatio ?? Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
  const alreadyRight = Math.abs(ratio - goal) / goal < 0.01;

  let out: ReturnType<typeof sharp>;
  let w = width;
  let h = height;
  if (alreadyRight) {
    out = sharp(base.data);
  } else if (fit === "crop") {
    if (ratio < goal) h = Math.round(width / goal);
    else w = Math.round(height * goal);
    out = sharp(base.data).resize(w, h, { fit: "cover", position: "attention" });
  } else {
    if (ratio < goal) w = Math.round(height * goal);
    else h = Math.round(width / goal);
    const background = await sharp(base.data)
      .resize(w, h, { fit: "cover" })
      .blur(40)
      .modulate({ brightness: 0.85 })
      .toBuffer();
    out = sharp(background).composite([{ input: base.data, gravity: "center" }]);
  }

  const finalWidth = Math.min(w, MAX_WIDTH);
  const finalHeight = Math.round((h * finalWidth) / w);
  const buffer = await sharp(await out.toBuffer())
    .resize(finalWidth, finalHeight)
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  return {
    buffer,
    width: finalWidth,
    height: finalHeight,
    ratio: finalWidth / finalHeight,
    adjusted: alreadyRight ? null : fit,
  };
}
