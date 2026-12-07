/** Legacy compatibility only. Private persistent bytes now live in offline-storage.
 * PdfViewer retains its existing bounded in-memory preview and object URL lifecycle. */
export async function getCachedPdf(_fileKey?: string): Promise<ArrayBuffer | null> { return null; }
export async function putCachedPdf(_fileKey: string | undefined, _buffer: ArrayBuffer): Promise<void> {}
export async function deleteCachedPdf(_fileKey?: string): Promise<void> {}
