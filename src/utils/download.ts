/** Starts a browser download of a URL (object URL or data: URL) under the given file name. */
export function downloadUrl(url: string, fileName: string): void {
  const a = window.document.createElement('a');
  a.href = url;
  a.download = fileName;
  window.document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Starts a browser download of a Blob under the given file name. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  downloadUrl(url, fileName);
  URL.revokeObjectURL(url);
}
