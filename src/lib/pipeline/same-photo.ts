import sharp from "sharp";

// Aceeași poză, chiar recomprimată sau micșorată: amprenta 16x16 în gri aproape identică.
export const photoPrint = (data: Uint8Array) => sharp(data).greyscale().resize(16, 16, { fit: "fill" }).raw().toBuffer();

export const samePrint = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length < 5;
