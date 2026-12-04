/** One question on Home when this device holds practice done in guest mode: add it to this account, or not. */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { findGuestProgress, guestMergePatch, rememberGuestAnswer, type GuestProgress } from "@/lib/guest-merge";
import { useProfileData } from "@/lib/profile-store";

export function GuestMergeCard() {
  const { profile, update } = useProfileData();
  const [userId, setUserId] = useState<string | null>(null);
  const [offer, setOffer] = useState<GuestProgress | null>(null);
  const isAccount = profile.identity?.kind === "email";

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => { if (alive) setUserId(data.session?.user.id ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [profile.identity?.email]);

  useEffect(() => {
    if (!isAccount || !userId) { setOffer(null); return; }
    try { setOffer(findGuestProgress(window.localStorage, profile, userId)); }
    catch { setOffer(null); }
  }, [isAccount, userId, profile.attempts, profile.courses]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!offer || !userId) return null;
  const tests = offer.attempts.length;
  const courses = offer.courses.length;

  const answer = (choice: "added" | "not-mine") => {
    rememberGuestAnswer(window.localStorage, offer, userId, choice);
    if (choice === "added") {
      update(guestMergePatch(profile, offer));
      toast.success("Guest practice added to your account.");
    }
    setOffer(null);
  };

  return (
    <section aria-label="Practice saved in guest mode" className="mb-4 rounded-2xl border border-accent/50 bg-card p-4 shadow-sm">
      <h2 className="text-base font-semibold text-foreground">Add your guest practice?</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        This device has {tests} {tests === 1 ? "test" : "tests"}{courses ? ` and ${courses} ${courses === 1 ? "course" : "courses"}` : ""} saved in guest mode.
        Add {tests + courses === 1 ? "it" : "them"} to this account only if the practice was yours.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" className="min-h-11" onClick={() => answer("added")}>Add to my account</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => answer("not-mine")}>Not mine</Button>
      </div>
    </section>
  );
}
