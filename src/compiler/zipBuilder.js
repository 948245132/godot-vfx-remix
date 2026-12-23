import { zipSync, strToU8 } from 'fflate';

function base64ToUint8(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Packs a compiled Godot 4 VFX file list into a downloadable `.zip` Blob.
 */
export function buildGodotZipBlob(safeId, materializedFiles) {
  const entries = {};
  for (const file of materializedFiles) {
    const zipPath = `${safeId}/${file.path}`;
    entries[zipPath] =
      file.encoding === 'base64' ? base64ToUint8(file.content) : strToU8(file.content);
  }
  const zipped = zipSync(entries, { level: 6 });
  return new Blob([zipped], { type: 'application/zip' });
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
