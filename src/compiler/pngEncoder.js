import { zlibSync } from 'fflate';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(typeStr, data) {
  const len = data.length;
  const out = new Uint8Array(12 + len);
  const view = new DataView(out.buffer);
  view.setUint32(0, len, false);
  for (let i = 0; i < 4; i++) out[4 + i] = typeStr.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  view.setUint32(8 + len, crc, false);
  return out;
}

/**
 * Encodes an RGBA8 Uint8Array into a lossless PNG Uint8Array.
 * If flipY is true, rows are flipped vertically so Godot UV.y=0 matches Three.js UV.y=0.
 */
export function encodeRgbaToPng(rgba, width, height, flipY = false) {
  const rowBytes = width * 4;
  const raw = new Uint8Array((rowBytes + 1) * height);

  for (let y = 0; y < height; y++) {
    const srcY = flipY ? height - 1 - y : y;
    const dstOffset = y * (rowBytes + 1);
    raw[dstOffset] = 0; // filter type: None
    raw.set(rgba.subarray(srcY * rowBytes, (srcY + 1) * rowBytes), dstOffset + 1);
  }

  const compressed = zlibSync(raw, { level: 6 });

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIHDR = makeChunk('IHDR', ihdr);
  const cIDAT = makeChunk('IDAT', compressed);
  const cIEND = makeChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + cIHDR.length + cIDAT.length + cIEND.length);
  let p = 0;
  out.set(sig, p); p += sig.length;
  out.set(cIHDR, p); p += cIHDR.length;
  out.set(cIDAT, p); p += cIDAT.length;
  out.set(cIEND, p);
  return out;
}

/**
 * Extracts RGBA8 pixels from any Three.js Texture (DataTexture, CanvasTexture, Image, ImageBitmap).
 */
export function extractTextureRgba(texture) {
  const img = texture?.image;
  if (!img) return null;

  const width = img.width || texture.width || 1;
  const height = img.height || texture.height || 1;

  // DataTexture with typed array data
  if (img.data && ArrayBuffer.isView(img.data)) {
    const src = img.data;
    const pixelCount = width * height;
    const channels = Math.max(1, Math.round(src.length / pixelCount));
    const isFloat = src instanceof Float32Array;
    const rgba = new Uint8Array(pixelCount * 4);

    for (let i = 0; i < pixelCount; i++) {
      const si = i * channels;
      const di = i * 4;
      const toByte = (v) => {
        const n = isFloat ? Math.round(Math.min(1, Math.max(0, v)) * 255) : v;
        return Math.min(255, Math.max(0, n));
      };
      if (channels === 1) {
        const v = toByte(src[si]);
        rgba[di] = v; rgba[di + 1] = v; rgba[di + 2] = v; rgba[di + 3] = 255;
      } else if (channels === 2) {
        rgba[di] = toByte(src[si]);
        rgba[di + 1] = toByte(src[si + 1]);
        rgba[di + 2] = 0;
        rgba[di + 3] = 255;
      } else if (channels === 3) {
        rgba[di] = toByte(src[si]);
        rgba[di + 1] = toByte(src[si + 1]);
        rgba[di + 2] = toByte(src[si + 2]);
        rgba[di + 3] = 255;
      } else {
        rgba[di] = toByte(src[si]);
        rgba[di + 1] = toByte(src[si + 1]);
        rgba[di + 2] = toByte(src[si + 2]);
        rgba[di + 3] = toByte(src[si + 3]);
      }
    }
    return { width, height, rgba, flipY: Boolean(texture.flipY) };
  }

  // Canvas / HTMLImageElement / ImageBitmap
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    return {
      width,
      height,
      rgba: new Uint8Array(imgData.data.buffer),
      flipY: Boolean(texture.flipY),
    };
  }
  return null;
}

export function uint8ToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
