import { useEffect, useState } from 'react';
import { Download, Check, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePwa } from '@/components/pwa-provider';
import { listOfflineFiles, removeOfflineFile, OFFLINE_CHANGED, type OfflineFileRecord } from '@/lib/offline-storage';
export function OfflineSettings() {
  const { userId, installed, install } = usePwa();
  const [files, setFiles] = useState<OfflineFileRecord[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setFiles([]);
    const refresh = () => { if (userId) void listOfflineFiles(userId).then(rows => { if (alive) setFiles(rows); }); };
    refresh(); window.addEventListener(OFFLINE_CHANGED, refresh); window.addEventListener('focus', refresh);
    return () => { alive = false; window.removeEventListener(OFFLINE_CHANGED, refresh); window.removeEventListener('focus', refresh); };
  }, [userId]);
  return <section className="mt-5 border-y border-border py-5" aria-labelledby="offline-settings-title">
    <h2 id="offline-settings-title" className="text-sm font-semibold text-foreground">Install app &amp; offline files</h2>
    {installed ? <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground"><Check className="h-4 w-4 shrink-0 text-accent" />Installed · The app updates automatically when we publish new versions.</p>
      : <Button variant="outline" className="mt-3 min-h-11" onClick={() => void install().catch(() => toast.error('Installation is not available in this browser yet.'))}><Download className="mr-2 h-4 w-4" />Install app</Button>}
    <p role="status" className="mt-4 text-sm font-medium text-foreground">{files.length} {files.length === 1 ? 'file' : 'files'} available offline</p>
    <ul className="mt-2 divide-y divide-border">
      {files.filter(file => file.userId === userId).map(file => <li key={file.fileId} className="flex min-w-0 items-center gap-2 py-3">
        <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium text-foreground">{file.fileName}</p><p className="text-xs text-muted-foreground">{file.courseCode} · {(file.sizeBytes / 1024 / 1024).toFixed(1)} MB</p></div>
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" disabled={removing === file.fileId} aria-label={`Remove ${file.fileName} from offline`} title="Remove from offline" onClick={() => {
          if (!userId) return; setRemoving(file.fileId);
          void removeOfflineFile(userId, file.fileId).then(() => listOfflineFiles(userId)).then(setFiles).finally(() => setRemoving(null));
        }}><Trash2 className="h-4 w-4" /></Button>
      </li>)}
    </ul>
    <p className="mt-3 text-xs text-muted-foreground">The app updates automatically when we publish new versions.</p>
  </section>;
}
