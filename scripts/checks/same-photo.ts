// npx tsx scripts/checks/same-photo.ts
import assert from "node:assert/strict";
import sharp from "sharp";
import { photoPrint, samePrint } from "../../src/lib/pipeline/same-photo";

const svg = (x: number) => Buffer.from(`<svg width="1000" height="750"><rect width="1000" height="750" fill="#111"/><rect x="${x}" y="200" width="350" height="300" fill="#c44"/></svg>`);

(async () => {
  const a = await sharp(svg(100)).jpeg().toBuffer();
  const small = await sharp(a).resize(400).jpeg({ quality: 60 }).toBuffer();
  const other = await sharp(svg(550)).jpeg().toBuffer();
  assert.ok(samePrint(await photoPrint(a), await photoPrint(small)));
  assert.ok(!samePrint(await photoPrint(a), await photoPrint(other)));
  console.log("same-photo: OK");
})();
