import { useEffect, useRef, useState } from "react";

/**
 * Draft persistence for new-entry forms.
 *
 * The problem: an educator starts writing a reflection or observation,
 * gets interrupted (child needs something, shift ends, app closes), and
 * loses everything. Precedent is supposed to be a trust-building tool;
 * losing their typing is the single most trust-breaking thing.
 *
 * The solution: a tiny localStorage-backed draft store keyed per form.
 * Every change to the form values is debounced-saved. When the form
 * mounts, if a draft exists with real content, the caller can prompt the
 * educator to resume or discard. On successful save, discard() clears it.
 *
 * Usage:
 *   const { savedDraft, savedAt, discard } = useFormDraft("obs-new", values, isNonEmpty);
 *   // if savedDraft exists, show "Resume draft from {savedAt}?" banner that
 *   // either calls setValues(savedDraft) or discard() on the user's choice.
 *   // On successful save, call discard().
 *
 * isNonEmpty filters out "the form is empty" states so we don't persist
 * a draft of literally nothing.
 */

type DraftEnvelope<T> = {
  values: T;
  savedAt: string; // ISO
};

export function useFormDraft<T>(
  key: string,
  values: T,
  isNonEmpty: (v: T) => boolean,
) {
  const storageKey = `precedent.draft.${key}`;
  // Captures the draft we found on initial mount; stays stable afterwards
  // so a "Resume" banner doesn't flicker as the user types.
  const initialDraftRef = useRef<DraftEnvelope<T> | null>(null);
  const [savedDraft, setSavedDraft] = useState<T | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // On mount: check for an existing draft.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DraftEnvelope<T>;
      if (!parsed || !parsed.values) return;
      if (!isNonEmpty(parsed.values)) return;
      initialDraftRef.current = parsed;
      setSavedDraft(parsed.values);
      setSavedAt(new Date(parsed.savedAt));
    } catch {
      // Corrupted draft - drop it quietly
      try { localStorage.removeItem(storageKey); } catch { /* no-op */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced save on values change. Skip until the user has actually
  // put content in; stops us from immediately writing an empty draft
  // over a legitimate one.
  useEffect(() => {
    if (!isNonEmpty(values)) return;
    const t = setTimeout(() => {
      try {
        const envelope: DraftEnvelope<T> = {
          values,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(storageKey, JSON.stringify(envelope));
      } catch {
        // localStorage may be full or disabled; best-effort only
      }
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const discard = () => {
    try { localStorage.removeItem(storageKey); } catch { /* no-op */ }
    setSavedDraft(null);
    setSavedAt(null);
    initialDraftRef.current = null;
  };

  const dismissBanner = () => {
    // Hide the resume banner without discarding the underlying draft.
    // Useful if the user clicks "Keep editing" - the new changes just
    // overwrite the saved draft as they type.
    setSavedDraft(null);
    setSavedAt(null);
  };

  return { savedDraft, savedAt, discard, dismissBanner };
}
