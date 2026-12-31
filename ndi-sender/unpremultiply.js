// Chromium hands us premultiplied alpha; NDI wants straight alpha. Converts a BGRA buffer in place.
//
// On a Mac, Accelerate's vImage does a 1080p frame in well under a millisecond. Elsewhere it's plain
// JavaScript, which stays quick because most of a lyrics frame needs no work: empty pixels, solid
// text and black shadows are the same either way.

let vImage = null;
if (process.platform === 'darwin') {
  const koffi = require('koffi');
  const accel = koffi.load('/System/Library/Frameworks/Accelerate.framework/Frameworks/vImage.framework/vImage');
  koffi.struct('vImage_Buffer', { data: 'uint8_t *', height: 'size_t', width: 'size_t', rowBytes: 'size_t' });
  vImage = accel.func('long vImageUnpremultiplyData_RGBA8888(const vImage_Buffer *src, const vImage_Buffer *dest, uint32_t flags)');
}

function withVImage(buf, width, height) {
  const b = { data: buf, height, width, rowBytes: width * 4 };
  const err = vImage(b, b, 0);
  if (err) throw new Error('vImageUnpremultiplyData_RGBA8888 failed: ' + err);
}

let table = null;   // table[alpha << 8 | premultiplied] = straight, rounded, at most 255
function makeTable() {
  table = new Uint8Array(65536);
  for (let a = 1; a < 256; a++) for (let c = 0; c < 256; c++) table[a << 8 | c] = Math.min(255, Math.floor((c * 255 + (a >> 1)) / a));
}

// Reads each pixel as one little-endian number: 0xAARRGGBB.
function withTable(buf, width, height) {
  if (!table) makeTable();
  const px = new Uint32Array(buf.buffer, buf.byteOffset, width * height);
  for (let i = 0; i < px.length; i++) {
    const p = px[i];
    if ((p & 0xffffff) === 0 || p >= 0xff000000) continue;   // black, empty or solid: nothing to change
    const a = (p >>> 24) << 8;
    px[i] = ((p & 0xff000000) | table[a | (p >>> 16 & 255)] << 16 | table[a | (p >>> 8 & 255)] << 8 | table[a | (p & 255)]) >>> 0;
  }
}

module.exports = { unpremultiply: vImage ? withVImage : withTable, withTable };
