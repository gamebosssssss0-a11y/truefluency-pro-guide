import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Share, PlusSquare } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/lib/profile-store';
import { registerOfflineWorker, mayActivateUpdate } from '@/lib/pwa';
import { discardLegacyPdfCache, OFFLINE_CHANGED, setOfflineOwner } from '@/lib/offline-storage';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>; }
interface PwaState { userId: string | null; installed: boolean; canInstall: boolean; install(): Promise<void>; }
const PwaContext = createContext<PwaState>({ userId: null, installed: false, canInstall: false, install: async () => {} });
export const usePwa = () => useContext(PwaContext);
const dismissalKey = (uid: string) => `tf_pwa_install_dismissed.${uid}`;
export function PwaProvider({ children }: { children: ReactNode }) {
  const { profile, view, hydrated, authPending, step } = useProfile();
  const [userId, setUserId] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [nudge, setNudge] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const busy = useRef(true);
  busy.current = !mayActivateUpdate(!!profile.inProgressTest, view);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  useEffect(() => {
    let alive = true; let heardEvent = false;
    const adopt = (uid: string | null) => {
      if (!alive) return; setOfflineOwner(uid); setUserId(uid); setNudge(false); setInstructions(false);
    };
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { heardEvent = true; adopt(session?.user.id ?? null); });
    void supabase.auth.getSession().then(({ data }) => { if (!heardEvent) adopt(data.session?.user.id ?? null); });
    void discardLegacyPdfCache();
    return () => { alive = false; data.subscription.unsubscribe(); setOfflineOwner(null); };
  }, []);
  useEffect(() => {
    const display = window.matchMedia('(display-mode: standalone)');
    const read = () => setInstalled(display.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    read(); display.addEventListener('change', read);
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const before = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const after = () => { setInstalled(true); setPrompt(null); setNudge(false); };
    window.addEventListener('beforeinstallprompt', before); window.addEventListener('appinstalled', after);
    return () => { display.removeEventListener('change', read); window.removeEventListener('beforeinstallprompt', before); window.removeEventListener('appinstalled', after); };
  }, []);
  useEffect(() => {
    if (!hydrated || authPending) return;
    let cancelled = false;
    const activate = () => { if (!busy.current) registrationRef.current?.waiting?.postMessage({ type: 'SKIP_WAITING' }); };
    const check = () => { if (document.visibilityState === 'visible') void registrationRef.current?.update().catch(() => {}); activate(); };
    let removeWorkerListener = () => {};
    void registerOfflineWorker().then(registration => {
      if (cancelled || !registration) return;
      registrationRef.current = registration;
      const found = () => {
        const worker = registration.installing;
        if (!worker) return;
        const state = () => { if (worker.state === 'installed') activate(); };
        worker.addEventListener('statechange', state);
        const prior = removeWorkerListener;
        removeWorkerListener = () => { prior(); worker.removeEventListener('statechange', state); };
      };
      registration.addEventListener('updatefound', found); found();
      const prior = removeWorkerListener;
      removeWorkerListener = () => { prior(); registration.removeEventListener('updatefound', found); };
      check();
    }).catch(() => { /* unsupported/private browsers still work online */ });
    window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
    return () => { cancelled = true; removeWorkerListener(); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, [hydrated, authPending]);
  useEffect(() => {
    if (!busy.current) registrationRef.current?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    // Never reload a live session. Fresh HTML is obtained on the next launch.
  }, [view, profile.inProgressTest]);
  useEffect(() => {
    const eligible = () => {
      if (!userId || installed || !(prompt || ios) || step !== 'dashboard' || busy.current || view !== 'home') { setNudge(false); return; }
      try { setNudge(localStorage.getItem(`tf_has_opened_file.${userId}`) === 'true' && !localStorage.getItem(dismissalKey(userId))); } catch { setNudge(false); }
    };
    eligible(); window.addEventListener(OFFLINE_CHANGED, eligible);
    return () => window.removeEventListener(OFFLINE_CHANGED, eligible);
  }, [userId, installed, prompt, ios, step, view]);
  const dismiss = () => {
    if (userId) try { localStorage.setItem(dismissalKey(userId), 'true'); } catch { /* optional nudge */ }
    setNudge(false);
  };
  const install = async () => {
    dismiss();
    if (ios || !prompt) { setInstructions(true); return; }
    try { await prompt.prompt(); await prompt.userChoice; } finally { setPrompt(null); }
  };
  return <PwaContext.Provider value={{ userId, installed, canInstall: !!prompt || ios, install }}>
    {children}
    <Sheet open={nudge || instructions} onOpenChange={open => { if (!open) { dismiss(); setInstructions(false); } }}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Install TrueFluency</SheetTitle>
          <SheetDescription>Add it to your home screen. It updates automatically when we publish improvements, and your files stay available offline.</SheetDescription>
        </SheetHeader>
        {instructions || ios ? <ol className="mt-5 space-y-4 text-sm text-foreground">
          <li className="flex items-center gap-3"><Share className="h-5 w-5 shrink-0 text-accent" />{ios ? 'Tap the Share button in Safari.' : 'Open your browser menu.'}</li>
          <li className="flex items-center gap-3"><PlusSquare className="h-5 w-5 shrink-0 text-accent" />{ios ? 'Select Add to Home Screen, then Add.' : 'Choose Install app or Add to Home Screen if available.'}</li>
        </ol> : null}
        <div className="mt-6 flex flex-wrap gap-2">
          {!instructions ? <Button className="min-h-11 flex-1" onClick={() => void install()}><Download className="mr-2 h-4 w-4" />Install</Button> : null}
          <Button variant="outline" className="min-h-11 flex-1" onClick={() => { dismiss(); setInstructions(false); }}>{instructions ? 'Done' : 'Not now'}</Button>
        </div>
      </SheetContent>
    </Sheet>
  </PwaContext.Provider>;
}
