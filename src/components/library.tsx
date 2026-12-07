/**
 * Plan B Library: My locker (own files) + Course shelf (peers' published files).
 * Read-only viewing, no downloads. Everything privileged goes through
 * library.functions.ts.
 */
import { ErrorCard } from "@/components/error-card";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check, Copy, Eye, FolderOpen, Loader2, MoreHorizontal, Search, Share2, Trash2, Upload, X,
} from "lucide-react";
import { toast } from "sonner";
import { usePwa } from "@/components/pwa-provider";
import { getCachedFileBuffer, listOfflineFiles, saveFileForOffline, OFFLINE_CHANGED, OFFLINE_MISSING } from "@/lib/offline-storage";
import { PlanBanner } from "@/components/plan-banner";
import { HeaderLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { getMyAvatar } from "@/lib/avatar";
import { deleteMaterial } from "@/lib/course-materials";
import { useProfileData, type AIQuestion } from "@/lib/profile-store";
import { PRICE_LINE } from "@/lib/pricing-copy";
import { canonicalCourseCode } from "@/lib/course-code";
import { LockerSkeletonLoader, useDelayedLoading } from "@/components/loading-state";
import { BackButton } from "@/components/ui/back-button";
import { DocumentThumbnail } from "@/components/ui/document-thumbnail";
import { clearThumbnailCache } from "@/lib/document-preview-cache";
import { cn } from "@/lib/utils";
import { presignMaterialDownload } from "@/lib/storage.functions";
import {
  createOneFileLink, getShelfPreview, listShelfItems, revokeOneFileLink,
  savePeerFile, setMaterialPublished, SHARING_OFFLINE_MESSAGE,
} from "@/lib/library.functions";

const PdfViewer = lazy(() => import("@/components/pdf-viewer").then((module) => ({ default: module.PdfViewer })));
const ChatbotScreen = lazy(() => import("@/components/chatbot").then((module) => ({ default: module.ChatbotScreen })));

function AuthorizedPreviewImage({
  url,
  headers,
  alt,
}: {
  url: string;
  headers?: Record<string, string>;
  alt: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;
    setObjectUrl(null);
    void fetch(url, { headers, signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("This file is no longer available.");
        return response.blob();
      })
      .then((blob) => {
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => setObjectUrl(null));
    return () => {
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, headers]);

  return objectUrl
    ? <img src={objectUrl} alt={alt} className="mx-auto h-full object-contain" />
    : <div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">Opening preview…</div>;
}

const READY_MIN_CHARS = 50;

type Rail = "locker" | "shelf";

type LockerFile = {
  id: string;
  course_code: string;
  file_path: string;
  file_name: string;
  file_type: string;
  size_bytes: number;
  created_at: string;
  published: boolean;
  is_peer_copy: boolean;
  peer_alias: string | null;
  readyForMocks: boolean;
};

type CachedLockerFile = Omit<LockerFile, "file_path">;

function lockerCacheKey(userId: string): string {
  return `truefluency-locker-v1:${userId}`;
}

function readLockerCache(userId: string): LockerFile[] | null {
  try {
    const raw = window.localStorage.getItem(lockerCacheKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const files = parsed.filter((item): item is CachedLockerFile =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof item.id === "string" &&
      typeof item.course_code === "string" &&
      typeof item.file_name === "string" &&
      typeof item.file_type === "string" &&
      typeof item.size_bytes === "number" &&
      typeof item.created_at === "string" &&
      typeof item.published === "boolean" &&
      typeof item.is_peer_copy === "boolean" &&
      (typeof item.peer_alias === "string" || item.peer_alias === null) &&
      typeof item.readyForMocks === "boolean",
    );
    return files.map((file) => ({ ...file, file_path: "" }));
  } catch {
    return null;
  }
}

function writeLockerCache(userId: string, files: LockerFile[]): void {
  try {
    const metadata: CachedLockerFile[] = files.map(({ file_path: _filePath, ...file }) => file);
    window.localStorage.setItem(lockerCacheKey(userId), JSON.stringify(metadata));
  } catch {
    // Storage can be unavailable or full; the network list remains authoritative.
  }
}

type ShelfItem = {
  id: string;
  is_own?: boolean;
  course_code: string;
  file_name: string;
  file_type: string;
  size_bytes: number;
  created_at: string;
  peer_alias: string;
  avatar_url: string | null;
  readyForMocks: boolean;
};

function ReadyPill({ ready }: { ready: boolean }) {
  return ready ? (
    <span className="rounded-full bg-good/15 px-2 py-0.5 text-xs font-semibold text-good">
      Ready for mocks
    </span>
  ) : (
    <span className="rounded-full bg-[var(--tf-amber-strong)]/12 px-2 py-0.5 text-xs font-semibold text-accent">
      Reading only
    </span>
  );
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
}

function formatFileDate(value: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm transition-colors duration-200 ui-card-enter ${className}`}>{children}</div>
  );
}

/** One file per row: a wide first-page preview with its course code on top. */
const WIDE_PREVIEW = "aspect-[16/10] w-full rounded-none border-0 shadow-none";

function FilePreviewButton({ label, courseCode, onOpen, disabled, children }: {
  label: string; courseCode: string; onOpen: () => void; disabled: boolean; children: React.ReactNode;
}) {
  return (
    <button type="button" aria-label={label} onClick={onOpen} disabled={disabled}
      className="relative block w-full text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transform-none">
      {children}
      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-primary/90 px-2.5 py-1 text-xs font-semibold text-primary-foreground">{courseCode}</span>
    </button>
  );
}

function SaveLabel({ saving, saved }: { saving: boolean; saved: boolean }) {
  return <span aria-live="polite">{saving ? "Saving…" : saved ? "✓ Saved to locker" : "Save to locker"}</span>;
}

export function LibraryScreen({ active = true }: { active?: boolean } = {}) {
  const { navigate, profile, activeCourseCode, update } = useProfileData();
  const { userId } = usePwa();
  const [offlineIds, setOfflineIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let alive = true;
    setOfflineIds(new Set());
    const refresh = () => { if (userId) void listOfflineFiles(userId).then(rows => { if (alive) setOfflineIds(new Set(rows.map(row => row.fileId))); }); };
    refresh(); window.addEventListener(OFFLINE_CHANGED, refresh); window.addEventListener("focus", refresh);
    return () => { alive = false; window.removeEventListener(OFFLINE_CHANGED, refresh); window.removeEventListener("focus", refresh); };
  }, [userId]);
  const [rail, setRail] = useState<Rail>("locker");
  const [locker, setLocker] = useState<LockerFile[] | null>(null);
  const [lockerError, setLockerError] = useState(false);
  const lockerRequestRef = useRef(0);
  const lockerOwnerRef = useRef<string | null>(null);
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const [shelf, setShelf] = useState<{ items: ShelfItem[]; courses: { course_code: string; count: number }[] } | null>(null);
  const [shelfOffline, setShelfOffline] = useState(false);
  const [shelfCourse, setShelfCourse] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    const pane = document.querySelector<HTMLElement>('[data-root-tab="library"]');
    if (pane) pane.scrollTop = 0;
    pane?.querySelectorAll<HTMLElement>("[data-screen-scroll]").forEach((node) => { node.scrollTop = 0; });
  }, [openFolder, shelfCourse, rail, active]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [shelfLoading, setShelfLoading] = useState(false);
  const showLockerSkeleton = useDelayedLoading(locker === null && !lockerError);
  const showShelfSkeleton = useDelayedLoading(shelf === null && !shelfOffline);

  const [ownerSheet, setOwnerSheet] = useState<LockerFile | null>(null);
  const [publishTarget, setPublishTarget] = useState<LockerFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LockerFile | null>(null);
  const [linkSheet, setLinkSheet] = useState<
    { fileName: string; token: string; expiresAt: string; usesLeft: number; maxUses: number } | null
  >(null);
  const [preview, setPreview] = useState<
    { id: string; file_name: string; file_type: string; course_code: string; url: string | null; readyForMocks: boolean; peer: boolean; headers?: Record<string, string>; failed?: boolean; reason?: string; ownerId?: string; cacheable?: boolean } | null
  >(null);
  useEffect(() => {
    const clear = () => { setPreview(null); setLocker(null); setShelf(null); setMyAvatarUrl(null); ++lockerRequestRef.current; lockerOwnerRef.current = null; };
    window.addEventListener("tf-private-preview-clear", clear);
    return () => window.removeEventListener("tf-private-preview-clear", clear);
  }, []);
  useEffect(() => {
    const url = preview?.url;
    return () => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [preview?.url]);
  const [pageExplanation, setPageExplanation] = useState<{ courseCode: string; page: number; fileName: string; text: string; previewUrl?: string } | null>(null);
  const [flippingToChat, setFlippingToChat] = useState(false);
  const handoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (handoverTimer.current) clearTimeout(handoverTimer.current); }, []);
  useEffect(() => {
    if (active) return;
    if (handoverTimer.current) clearTimeout(handoverTimer.current);
    setFlippingToChat(false);
    setPreview(null);
    setPageExplanation(null);
  }, [active]);

  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(() => new Set());
  // Attribution choices for the publish confirmation. Both start off every time.
  const [publishName, setPublishName] = useState(false);
  const [publishPhoto, setPublishPhoto] = useState(false);
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);

  const loadLocker = useCallback(async () => {
    const requestId = ++lockerRequestRef.current;
    try {
      const { data: authData, error: authError } = navigator.onLine
        ? await supabase.auth.getUser()
        : await supabase.auth.getSession().then(({ data, error }) => ({ data: { user: data.session?.user ?? null }, error }));
      if (authError) throw authError;
      const uid = authData.user?.id;
      if (requestId !== lockerRequestRef.current) return;
      if (!uid) {
        lockerOwnerRef.current = null;
        setLocker([]);
        setLockerError(false);
        return;
      }
      const previousOwner = lockerOwnerRef.current;
      const cachedFiles = readLockerCache(uid);
      lockerOwnerRef.current = uid;
      if (cachedFiles !== null) setLocker(cachedFiles);
      else if (previousOwner !== uid) setLocker(null);
      setLockerError(false);
      if (!navigator.onLine) { setLocker(cachedFiles ?? []); return; }
      const { data, error } = await supabase
        .from("course_materials")
        .select(
          "id, course_code, file_path, file_name, file_type, size_bytes, created_at, published, is_peer_copy, peer_alias, extracted_content",
        )
        .eq("user_id", uid)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const files = (data ?? []).map((r) => ({
        id: r.id,
        course_code: r.course_code,
        file_path: r.file_path,
        file_name: r.file_name,
        file_type: r.file_type,
        size_bytes: r.size_bytes,
        created_at: r.created_at ?? "",
        published: r.published,
        is_peer_copy: r.is_peer_copy,
        peer_alias: r.peer_alias,
        readyForMocks: (r.extracted_content ?? "").trim().length >= READY_MIN_CHARS,
      }));
      if (requestId !== lockerRequestRef.current || lockerOwnerRef.current !== uid) return;
      writeLockerCache(uid, files);
      setLocker(files);
      setLockerError(false);
    } catch {
      if (requestId === lockerRequestRef.current) setLockerError(true);
    }
  }, []);

  const loadShelf = useCallback(async () => {
    setShelfLoading(true);
    try {
      const result = await listShelfItems({
        data: { courseCode: shelfCourse ?? undefined, search: debouncedSearch || undefined },
      });
      setShelfOffline(result.offline);
      setShelf({ items: result.items, courses: result.courses });
    } catch {
      setShelfOffline(true);
    } finally {
      setShelfLoading(false);
    }
  }, [shelfCourse, debouncedSearch]);

  useEffect(() => { if (active && userId) void loadLocker(); }, [active, userId, loadLocker]);
  useEffect(() => {
    const refresh = () => { if (active) void loadLocker(); };
    window.addEventListener("course-materials-refresh", refresh);
    return () => window.removeEventListener("course-materials-refresh", refresh);
  }, [active, loadLocker]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => { if (active && rail === "shelf") void loadShelf(); }, [active, rail, loadShelf]);
  // Only used to decide whether the "show my photo" tick box can appear.
  useEffect(() => {
    let alive = true;
    void getMyAvatar()
      .then(({ url }) => { if (alive) setMyAvatarUrl(url); })
      .catch(() => { if (alive) setMyAvatarUrl(null); });
    return () => { alive = false; };
  }, []);

  const filteredShelfCourses = useMemo(() => {
    const courses = shelf?.courses ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return courses;
    const stripCoursePrefix = (value: string) => value.replace(/^(?:(?:c|ui)-)+/i, "").toLowerCase();
    return courses.filter((course) => {
      const visibleCode = course.course_code.toLowerCase();
      const plainCode = stripCoursePrefix(course.course_code);
      return visibleCode.includes(needle) || plainCode.includes(needle);
    });
  }, [shelf, search]);

  const folders = useMemo(() => {
    const map = new Map<string, LockerFile[]>();
    for (const f of locker ?? []) {
      const code = canonicalCourseCode(f.course_code);
      const list = map.get(code) ?? [];
      list.push(f);
      map.set(code, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [locker]);

  /** Runs one file action. A dropped connection must never leave every button disabled. */
  const runFileAction = async <T,>(work: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    try {
      return await work();
    } catch (error) {
      console.error("[library] file action failed", error);
      toast.error("That didn’t go through. Check your connection and try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const doPublish = async (file: LockerFile, published: boolean) => {
    const result = await runFileAction(() => setMaterialPublished({
      data: {
        materialId: file.id,
        published,
        showOwnerName: published ? publishName : false,
        showOwnerPhoto: published ? publishPhoto : false,
      },
    }));
    if (!result) return;
    setPublishTarget(null);
    setOwnerSheet(null);
    setPublishName(false);
    setPublishPhoto(false);
    if (!result.ok) { toast.error(result.reason); return; }
    toast.success(published ? "On the shelf for your coursemates." : "Taken off the shelf.");
    void loadLocker();
  };

  const doCopyLink = async (file: LockerFile) => {
    const result = await runFileAction(() => createOneFileLink({ data: { materialId: file.id } }));
    if (!result) return;
    setOwnerSheet(null);
    if (!result.ok) { toast.error(result.reason); return; }
    const url = `${window.location.origin}/s/${result.token}`;
    try { await navigator.clipboard.writeText(url); toast.success("Link copied."); } catch { /* clipboard blocked */ }
    setLinkSheet({
      fileName: result.fileName, token: result.token, expiresAt: result.expiresAt,
      usesLeft: result.usesLeft, maxUses: result.maxUses,
    });
  };

  const doRevoke = async (token: string) => {
    const result = await runFileAction(() => revokeOneFileLink({ data: { token } }));
    if (!result) return;
    if (!result.ok) { toast.error(result.reason); return; }
    setLinkSheet(null);
    toast.success("Link revoked.");
  };

  const doRemove = async (file: LockerFile) => {
    setBusy(true);
    try {
      await deleteMaterial({ id: file.id });
      if (lockerOwnerRef.current) void clearThumbnailCache(lockerOwnerRef.current, file.id);
    } catch (error) {
      setBusy(false);
      toast.error(error instanceof Error ? error.message : "We couldn't remove that file.");
      console.error("[library] remove failed", error);
      return;
    }
    setBusy(false);
    update({
      courseTopicAnalysis: Object.fromEntries(
        Object.entries(profile.courseTopicAnalysis).filter(([, analysis]) => analysis.materialId !== file.id),
      ),
    });
    const remaining = (locker ?? []).filter((item) => item.id !== file.id);
    if (lockerOwnerRef.current) writeLockerCache(lockerOwnerRef.current, remaining);
    setLocker(remaining);
    setDeleteTarget(null);
    setOwnerSheet(null);
    toast.success("Removed from your locker. Past results are saved.");
    void loadLocker();
  };

  const openPreview = async (item: { id: string; file_name: string; file_type: string; course_code: string; readyForMocks: boolean }, peer: boolean) => {
    setBusy(true);
    const fallback = (failed: boolean, reason?: string) =>
      setPreview({
        id: item.id, file_name: item.file_name, file_type: item.file_type,
        course_code: item.course_code, url: null, readyForMocks: item.readyForMocks, peer,
        ...(failed ? { failed: true } : {}),
        ...(reason ? { reason } : {}),
      });
    try {
      if (!peer) {
        const uid = userId;
        if (!uid) throw new Error("Sign in to view this file.");
        const cacheable = !locker?.find(file => file.id === item.id)?.is_peer_copy;
        if (!navigator.onLine) {
          const bytes = cacheable ? await getCachedFileBuffer(uid, item.id) : null;
          if (!bytes) { fallback(true, OFFLINE_MISSING); setBusy(false); return; }
          const mime = item.file_type.toLowerCase() === "pdf" ? "application/pdf" : "image/*";
          const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
          setPreview({ ...item, url, peer: false, ownerId: uid, cacheable });
          setBusy(false); return;
        }
        // The server function throws on failure, so one retry covers a
        // transient signing error; the surfaced message is its error text.
        const sign = async (): Promise<{ url: string }> => {
          const signed = await presignMaterialDownload({ data: { materialId: item.id } });
          if (!signed.url) throw new Error("This file couldn't be opened.");
          return signed;
        };
        let signed: { url: string };
        try {
          signed = await sign();
        } catch {
          try {
            signed = await sign();
          } catch (error) {
            throw new Error(error instanceof Error ? error.message : String(error));
          }
        }
        if (lockerOwnerRef.current !== uid) return;
        setBusy(false);
        setPreview({
          id: item.id, file_name: item.file_name, file_type: item.file_type,
          course_code: item.course_code, url: signed.url,
          readyForMocks: item.readyForMocks, peer: false, ownerId: uid, cacheable,
        });
        return;
      }
      const { data: authData, error: authError } = await supabase.auth.getSession();
      if (authError || !authData.session?.access_token) throw new Error("Sign in to view this file.");
      const result = await getShelfPreview({ data: { materialId: item.id } });
      setBusy(false);
      if (!result.ok) { toast.error(result.reason); fallback(true); return; }
      setPreview({
        id: item.id, file_name: result.file_name, file_type: result.file_type,
        course_code: result.course_code, url: result.url, readyForMocks: result.readyForMocks, peer,
        headers: { Authorization: `Bearer ${authData.session.access_token}` },
      });
    } catch (e) {
      // A real request failure (object gone, storage error): show the shared
      // error card, never a blank frame.
      console.warn("[library] preview failed", e);
      setBusy(false);
      fallback(true, e instanceof Error ? e.message : String(e));
    }
  };

  const cacheOpenedPreview = async (buffer: ArrayBuffer) => {
    if (!preview?.ownerId || preview.peer || !preview.cacheable || preview.url?.startsWith("blob:")) return;
    await saveFileForOffline(preview.ownerId, {
      userId: preview.ownerId, fileId: preview.id, fileName: preview.file_name,
      courseCode: canonicalCourseCode(preview.course_code), sizeBytes: buffer.byteLength,
      mimeType: preview.file_type.toLowerCase() === "pdf" ? "application/pdf" : "image/*", cachedAt: Date.now(),
    }, buffer);
  };
  const cacheOpenedImage = async () => {
    if (!preview?.url || preview.peer || !preview.cacheable || preview.url.startsWith("blob:")) return;
    try {
      const response = await fetch(preview.url, { cache: "no-store" });
      if (!response.ok || Number(response.headers.get("content-length") ?? 0) > 150 * 1024 * 1024) return;
      await cacheOpenedPreview(await response.arrayBuffer());
    } catch { /* online image still displays */ }
  };

  const thumbnailSource = async (id: string, peer: boolean) => {
    if (!peer) return presignMaterialDownload({ data: { materialId: id } });
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Sign in to view this file.");
    const result = await getShelfPreview({ data: { materialId: id } });
    if (!result.ok || !result.url) throw new Error("This file is no longer available.");
    return { url: result.url, headers: { Authorization: `Bearer ${token}` } };
  };


  const explainPageInChat = (data: { page: number; fileName: string; text: string; previewUrl?: string }) => {
    if (!preview || flippingToChat) return;
    const attachment = {
      courseCode: canonicalCourseCode(preview.course_code),
      page: data.page,
      fileName: data.fileName,
      text: data.text.slice(0, 4000),
      previewUrl: data.previewUrl,
    };
    try { sessionStorage.setItem("truefluency-chat-explain-page", JSON.stringify(attachment)); }
    catch { toast.error("Couldn't attach this page. Please try again."); return; }
    const handover = () => {
      handoverTimer.current = null;
      setPageExplanation(null);
      setOwnerSheet(null);
      setPreview(null);
      // Keep the sheet hidden while it unmounts so its closing slide and empty-state never flash.
      handoverTimer.current = setTimeout(() => { handoverTimer.current = null; setFlippingToChat(false); }, 450);
      document.documentElement.dataset.nextViewDirection = "shelf";
      navigate("chatbot", { courseCode: attachment.courseCode });
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) handover();
    else { setFlippingToChat(true); handoverTimer.current = setTimeout(handover, 400); }
  };

  const retryPreview = async () => {
    if (!preview) return;
    await openPreview({
      id: preview.id,
      file_name: preview.file_name,
      file_type: preview.file_type,
      course_code: preview.course_code,
      readyForMocks: preview.readyForMocks,
    }, preview.peer);
  };

  const doSave = async (item: { id: string; course_code: string }) => {
    setSavingId(item.id);
    const result = await runFileAction(() => savePeerFile({ data: { materialId: item.id, courseCode: item.course_code } }));
    setSavingId(null);
    if (!result) return;
    if (!result.ok) { toast.error(result.reason); return; }
    setSavedIds((ids) => new Set(ids).add(item.id));
    toast.success("Saved to your locker.");
    setPreview(null);
    void loadLocker();
  };

  return (
    <div className="tf-visual-phase2 min-h-screen text-foreground">
      <div className="mx-auto max-w-md px-5 pb-28 pt-6 md:max-w-3xl">
        <div className="mb-4 flex items-center gap-2">
          <HeaderLogo />
          <span className="text-xs font-semibold uppercase tracking-wider text-foreground">My Files</span>
        </div>

        <PlanBanner />

        <h1 className="font-display text-2xl font-bold text-foreground">My files</h1>
        <p className="mt-1 text-sm text-foreground">
          Upload past papers and notes here. Your locker is private; the course shelf only shows
          what coursemates chose to publish.
        </p>

        {/* Rails */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-card p-1 ring-1 ring-border">
          {(["locker", "shelf"] as Rail[]).map((r) => (
            <button
              key={r}
              onClick={() => { setRail(r); setOpenFolder(null); }}
              className={rail === r ? "min-h-11 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" : "min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"}
            >
              {r === "locker" ? "My locker" : "Course shelf"}
            </button>
          ))}
        </div>

        {rail === "locker" ? (
          <div className="mt-4 space-y-3" aria-busy={locker === null} aria-label="My study files">
            <Button
              className="min-h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => {
                // Straight to the uploader for the course in front of the
                // student: the open folder, then their active course, then the
                // first course they added. No course yet: add one first.
                const code =
                  openFolder ??
                  activeCourseCode ??
                  profile.courses[0]?.code ??
                  null;
                if (code) navigate("course-detail", { courseCode: code });
                else navigate("add-course");
              }}
            >
              <Upload className="mr-2 h-4 w-4" /> Upload course material
            </Button>

            {locker === null ? (
              lockerError ? (
                <ErrorCard title="We couldn't load your locker." body="Your files are still saved. Try again to refresh the list." actionLabel="Retry" onAction={() => void loadLocker()} />
              ) : showLockerSkeleton ? (
                <LockerSkeletonLoader files={Boolean(openFolder)} />
              ) : <div aria-hidden="true" className="min-h-60" />
            ) : openFolder ? (
              <>
                {lockerError ? <Card><button type="button" className="text-sm font-medium text-foreground underline" onClick={() => void loadLocker()}>Couldn't refresh your files. Retry</button></Card> : null}
                <div className="flex items-center gap-3"><BackButton onBack={() => setOpenFolder(null)} /><span className="text-sm font-semibold text-foreground">My locker</span></div>
                {(locker.filter((f) => canonicalCourseCode(f.course_code) === openFolder)).map((f) => (
                  <Card key={f.id} className="overflow-hidden !p-0">
                    <FilePreviewButton label={`View ${f.file_name}`} courseCode={canonicalCourseCode(f.course_code)} onOpen={() => void openPreview(f, false)} disabled={busy}>
                        <DocumentThumbnail className={WIDE_PREVIEW} fileId={f.id} revision={f.created_at} persistent={!f.is_peer_copy} fileName={f.file_name} fileType={f.file_type} active={active && rail === "locker" && openFolder !== null} resolveSource={() => thumbnailSource(f.id, false)} peer={f.is_peer_copy ? { alias: f.peer_alias ?? "A peer" } : undefined} />
                    </FilePreviewButton>
                    <div className="flex items-start justify-between gap-3 border-t border-border p-3">
                      <div className="min-w-0 flex-1">
                        <div>
                          <span className="break-words text-sm font-semibold text-foreground">{f.file_name}</span>
                          <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{formatFileSize(f.size_bytes)} · Added {formatFileDate(f.created_at)}</div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <ReadyPill ready={f.readyForMocks} />
                          {!f.is_peer_copy && offlineIds.has(f.id) ? <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent"><Check className="h-3 w-3" />Available offline</span> : null}
                          {f.published ? (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-foreground">On shelf</span>
                          ) : null}
                          {f.is_peer_copy ? (
                            <span className="rounded-full bg-doc-blue/10 px-2 py-0.5 text-xs font-semibold text-doc-blue">
                              Peer copy: {f.peer_alias ?? "A peer"}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <Button variant="ghost" size="icon"
                        aria-label="File actions"
                        onClick={() => setOwnerSheet(f)}
                        className="shrink-0 rounded-lg border border-border text-muted-foreground"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </>
            ) : folders.length === 0 ? (
              lockerError ? (
                <ErrorCard title="We couldn't load your locker." body="Try again to refresh your files." actionLabel="Retry" onAction={() => void loadLocker()} />
              ) : (
                <Card className="flex flex-col items-center text-center">
                  <p className="text-sm text-muted-foreground">
                    Nothing in your locker yet. Upload a past paper or lecture note from a course to get started.
                  </p>
                  <Button className="mt-3 min-h-11" onClick={() => {
                    const first = profile.courses[0];
                    if (first) navigate("course-detail", { courseCode: first.code });
                    else navigate("add-course");
                  }}>
                    {profile.courses[0] ? `Upload to ${canonicalCourseCode(profile.courses[0].code)}` : "Add a course"}
                  </Button>
                </Card>
              )
            ) : (
              <>
                {lockerError ? <Card><button type="button" className="text-sm font-medium text-foreground underline" onClick={() => void loadLocker()}>Couldn't refresh your files. Retry</button></Card> : null}
                {folders.map(([code, files]) => (
                  <button key={code} onClick={() => setOpenFolder(code)} className="w-full text-left">
                    <Card>
                      <div className="flex items-center gap-3">
                        <div className="surface-icon-well grid h-10 w-10 shrink-0 place-items-center rounded-xl">
                          <FolderOpen className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="break-words font-semibold text-foreground">{code}</div>
                          <div className="text-xs text-muted-foreground">
                            {files.length} file{files.length === 1 ? "" : "s"}
                            {files.some((f) => f.published) ? " · some on shelf" : ""}
                          </div>
                        </div>
                      </div>
                    </Card>
                  </button>
                ))}
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search a course code, e.g. PHY102"
                className="h-12 border-border bg-card pl-9 text-foreground"
              />
            </div>

            {shelfOffline && shelf === null ? (
              <Card><p className="text-sm text-muted-foreground">{SHARING_OFFLINE_MESSAGE}</p></Card>
            ) : shelf === null ? (
              showShelfSkeleton ? <LockerSkeletonLoader shelf files={Boolean(shelfCourse)} /> : <div aria-hidden="true" className="min-h-60" />
            ) : (
              <>
                {shelfLoading ? <p className="text-xs text-muted-foreground" role="status">Updating course shelf…</p> : null}
                {shelfOffline ? <Card><p className="text-sm text-muted-foreground">Couldn't refresh the course shelf. Showing the last results.</p></Card> : null}
                {shelfCourse ? (
                  <div className="flex items-center gap-3"><BackButton onBack={() => setShelfCourse(null)} /><span className="text-sm font-semibold text-foreground">Course shelf</span></div>
                ) : (
                  filteredShelfCourses.map((c) => (
                    <button key={c.course_code} onClick={() => setShelfCourse(c.course_code)} className="w-full text-left">
                      <Card>
                        <div className="flex items-center justify-between gap-3">
                          <span className="break-words font-semibold text-foreground">{c.course_code}</span>
                          <span className="text-xs text-muted-foreground">{c.count} published</span>
                        </div>
                      </Card>
                    </button>
                  ))
                )}

                {(shelfCourse ? (shelf?.items ?? []) : []).map((it) => (
                  <Card key={it.id} className="overflow-hidden !p-0">
                    <FilePreviewButton label={`View ${it.file_name}`} courseCode={canonicalCourseCode(it.course_code)} onOpen={() => void openPreview(it, true)} disabled={busy}>
                        <DocumentThumbnail className={WIDE_PREVIEW} fileId={it.id} fileName={it.file_name} fileType={it.file_type} active={active && rail === "shelf" && Boolean(shelfCourse)} resolveSource={() => thumbnailSource(it.id, true)} peer={it.is_own ? undefined : { alias: it.peer_alias, avatarUrl: it.avatar_url }} />
                    </FilePreviewButton>
                    <div className="border-t border-border p-3">
                        <span className="break-words text-sm font-semibold text-foreground">{it.file_name}</span>
                        <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{formatFileSize(it.size_bytes)} · Shared {formatFileDate(it.created_at)}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ReadyPill ready={it.readyForMocks} />
                      {it.is_own ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-foreground">Your upload · Published</span>
                      ) : (
                        <span className="flex items-center gap-1.5 rounded-full bg-doc-blue/10 px-2 py-0.5 text-xs font-semibold text-doc-blue">
                          Peer copy: {it.peer_alias}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="outline" className="min-h-11 border-border" onClick={() => void openPreview(it, true)} disabled={busy}>
                        <Eye className="mr-2 h-4 w-4" /> View
                      </Button>
                      {it.is_own ? null : (
                        <Button className="min-h-11 bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => void doSave(it)} disabled={busy || savedIds.has(it.id)}>
                          <SaveLabel saving={savingId === it.id} saved={savedIds.has(it.id)} />
                        </Button>
                      )}
                    </div>
                    </div>
                  </Card>
                ))}

                {shelf && filteredShelfCourses.length === 0 ? (
                  <Card><p className="text-sm text-muted-foreground">
                    {search.trim() ? "No published courses match." : "Nothing published for your courses yet."}
                  </p></Card>
                ) : null}
              </>
            )}
          </div>
        )}

        <p className="mt-4 text-xs text-muted-foreground">
          Files are viewed in the app. There is no download, and you can unpublish at any time.
        </p>
      </div>

      {/* Owner actions */}
      <Sheet open={ownerSheet !== null} onOpenChange={(o) => !o && setOwnerSheet(null)}>
        <SheetContent side="bottom" className="rounded-t-2xl bg-card text-card-foreground">
          <SheetHeader>
            <SheetTitle className="text-foreground">{ownerSheet?.file_name}</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Your locker is private until you publish a file.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-3 space-y-2 pb-4">
            <Button variant="outline" className="h-11 w-full justify-start border-border" onClick={() => ownerSheet && void openPreview(ownerSheet, false)} disabled={busy}>
              <Eye className="mr-2 h-4 w-4" /> View
            </Button>
            {ownerSheet && !ownerSheet.is_peer_copy ? (
              ownerSheet.published ? (
                <Button variant="outline" className="h-11 w-full justify-start border-border" onClick={() => void doPublish(ownerSheet, false)} disabled={busy}>
                  <X className="mr-2 h-4 w-4" /> Unpublish
                </Button>
              ) : (
                <Button className="h-11 w-full justify-start bg-amber text-cream hover:bg-amber/90" onClick={() => setPublishTarget(ownerSheet)} disabled={busy}>
                  <Share2 className="mr-2 h-4 w-4" /> Publish to course shelf
                </Button>
              )
            ) : null}
            {ownerSheet && !ownerSheet.is_peer_copy ? (
              <Button variant="outline" className="h-11 w-full justify-start border-border" onClick={() => void doCopyLink(ownerSheet)} disabled={busy}>
                <Copy className="mr-2 h-4 w-4" /> Copy one-file link
              </Button>
            ) : null}
            <Button variant="outline" className="h-11 w-full justify-start border-border text-wine" onClick={() => ownerSheet && setDeleteTarget(ownerSheet)} disabled={busy}>
              <Trash2 className="mr-2 h-4 w-4" /> Remove
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTarget?.is_peer_copy ? "Remove your saved copy?" : "Remove this file?"}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {deleteTarget?.file_name}
              <span className="mt-2 block">This removes the file from future study. Past results stay saved; citations to this file will be marked as removed.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => { event.preventDefault(); if (deleteTarget) void doRemove(deleteTarget); }}
              disabled={busy}
            >
              {deleteTarget?.is_peer_copy ? "Remove copy" : "Remove file"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Publish confirm */}
      <Dialog open={publishTarget !== null} onOpenChange={(o) => !o && setPublishTarget(null)}>
        <DialogContent className="bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle className="text-foreground">Publish to your course shelf?</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Review what will be shared, then confirm. You can unpublish it any time.
            </DialogDescription>
          </DialogHeader>
          {publishTarget ? (
            <div className="space-y-2 rounded-xl border border-border bg-background p-3 text-sm">
              <div><span className="text-xs text-muted-foreground">File title</span><div className="break-words font-semibold text-foreground">{publishTarget.file_name}</div></div>
              <div><span className="text-xs text-muted-foreground">Course</span><div className="font-semibold text-foreground">{canonicalCourseCode(publishTarget.course_code)}</div></div>
              <div><span className="text-xs text-muted-foreground">Who can access it</span><div className="text-foreground">Students browsing this course shelf can view it in the app. Downloads are disabled.</div></div>
            </div>
          ) : null}
          <div className="space-y-3 rounded-xl border border-border bg-background p-3">
            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--tf-amber-strong)]"
                checked={publishName}
                onChange={(e) => setPublishName(e.target.checked)}
              />
              <span>Show my first name on this file</span>
            </label>
            {myAvatarUrl ? (
              <label className="flex items-start gap-3 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[var(--tf-amber-strong)]"
                  checked={publishPhoto}
                  onChange={(e) => setPublishPhoto(e.target.checked)}
                />
                <span>Show my photo on this file</span>
              </label>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Both are off unless you tick them. Nothing else about you is shown.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="border-border" onClick={() => setPublishTarget(null)}>Cancel</Button>
            <Button className="bg-amber text-cream hover:bg-amber/90" onClick={() => publishTarget && void doPublish(publishTarget, true)} disabled={busy}>
              Publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-file link */}
      <Sheet open={linkSheet !== null} onOpenChange={(o) => !o && setLinkSheet(null)}>
        <SheetContent side="bottom" className="rounded-t-2xl bg-card text-card-foreground">
          <SheetHeader>
            <SheetTitle className="text-foreground">One-file link</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              This link opens only this one file, nothing else in your locker. It expires in 7 days,
              works for {linkSheet?.maxUses ?? 5} saves, and you can revoke it now.
            </SheetDescription>
          </SheetHeader>
          {linkSheet ? (
            <div className="mt-3 space-y-3 pb-4">
              <div className="break-all rounded-xl border border-border bg-background p-3 text-xs text-foreground">
                {`${window.location.origin}/s/${linkSheet.token}`}
              </div>
              <div className="text-xs text-muted-foreground">
                {linkSheet.usesLeft} of {linkSheet.maxUses} saves left
              </div>
              <Button variant="outline" className="h-11 w-full border-border text-wine" onClick={() => void doRevoke(linkSheet.token)} disabled={busy}>
                Revoke link
              </Button>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* In-app preview */}
      <Sheet open={preview !== null} onOpenChange={(o) => { if (!o) { setPreview(null); setPageExplanation(null); } }}>
        <SheetContent side="bottom" size="wide" onCloseAutoFocus={(event) => { if (flippingToChat) event.preventDefault(); }} className={cn("h-[92vh] min-w-0 w-full max-w-full overflow-x-hidden rounded-t-2xl bg-card text-card-foreground sm:h-auto md:rounded-2xl", flippingToChat && "shelf-flip-exit")}>
          <SheetHeader>
            <SheetTitle className="break-words text-foreground">{preview?.file_name}</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              {preview?.course_code} · viewing in app, no download
            </SheetDescription>
          </SheetHeader>
          <div className="mt-3 flex h-[64vh] min-h-0 min-w-0 w-full max-w-full flex-col overflow-hidden rounded-xl border border-border bg-background md:flex-1 md:flex-row md:gap-3 md:overflow-hidden md:rounded-none md:border-0 md:bg-transparent">
            <div className="min-h-0 min-w-0 max-w-full flex-1 overflow-x-hidden overflow-y-auto rounded-xl border border-border bg-background md:min-w-0">
              {preview?.failed ? (
                <div data-swipe-lock="" className="grid h-full place-items-center p-4">
                  <ErrorCard
                    title={preview.file_type.toLowerCase() === "pdf" ? "We couldn't open this PDF here." : "We couldn't open this file."}
                    body={preview.reason || "The file may have been removed or its link may have expired."}
                    onAction={() => void retryPreview()}
                    linkLabel="Close"
                    onLink={() => { setPreview(null); setPageExplanation(null); }}
                  />
                </div>
              ) : preview?.url && preview.file_type.toLowerCase() === "image" ? (
                preview.peer ? (
                  <AuthorizedPreviewImage url={preview.url} headers={preview.headers} alt={preview.file_name} />
                ) : (
                  <img src={preview.url} onLoad={() => void cacheOpenedImage()} onError={() => setPreview(current => current ? { ...current, failed: true, reason: navigator.onLine ? "We couldn’t load this image." : OFFLINE_MISSING } : null)} alt={preview.file_name} className="mx-auto h-full object-contain" />
                )
              ) : preview?.url && preview.file_type.toLowerCase() === "pdf" ? (
                <Suspense fallback={<div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">Opening PDF viewer…</div>}>
                  <PdfViewer
                    url={preview.url}
                    fileName={preview.file_name}
                    fileKey={preview.ownerId ? `${preview.ownerId}:${preview.id}` : preview.id}
                    disableCache={preview.peer || !preview.cacheable}
                    onOpenedBytes={cacheOpenedPreview}
                    httpHeaders={preview.headers}
                    onClose={() => { setPreview(null); setPageExplanation(null); }}
                    onCancel={() => { setPreview(null); setPageExplanation(null); }}
                    onExplain={explainPageInChat}
                    onRetry={retryPreview}
                    explainPanelOpen={pageExplanation !== null}
                  />
                </Suspense>
              ) : preview?.url ? (
                <div className="grid h-full place-items-center bg-background p-6 text-center">
                  <p className="text-sm text-foreground">Preview isn't available for this file type.</p>
                </div>
              ) : (
                <div data-swipe-lock="" className="grid h-full place-items-center p-4">
                  <ErrorCard
                    title={preview?.file_type.toLowerCase() === "pdf" ? "We couldn't open this PDF here." : "We couldn't open this file."}
                    body="Try again to refresh the file link."
                    onAction={() => void retryPreview()}
                    linkLabel="Close"
                    onLink={() => { setPreview(null); setPageExplanation(null); }}
                  />
                </div>
              )}
            </div>
            {pageExplanation ? (
              <div className="hidden min-h-0 w-[380px] shrink-0 overflow-hidden rounded-xl border border-border bg-background md:block">
                <Suspense fallback={<div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">Opening Study Chat…</div>}>
                  <ChatbotScreen embedded pageAttachment={pageExplanation} />
                </Suspense>
              </div>
            ) : null}
          </div>
          {preview?.peer ? (
            <Button
               className="mt-3 h-12 w-full bg-amber text-cream hover:bg-amber/90"
              onClick={() => preview && void doSave({ id: preview.id, course_code: preview.course_code })}
              disabled={busy || savedIds.has(preview.id)}
            >
              <SaveLabel saving={savingId === preview.id} saved={savedIds.has(preview.id)} />
            </Button>
          ) : (
            <p className="mt-3 text-center text-[12px] font-medium text-muted-foreground">View only</p>
          )}
          <p className="mt-2 break-words text-xs text-muted-foreground">{PRICE_LINE}</p>

        </SheetContent>
      </Sheet>
    </div>
  );
}
