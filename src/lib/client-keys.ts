"use client";

const CREATOR_PREFIX = "antiapp_creator_";
const ENTRY_PREFIX = "antiapp_entry_";
const MUTE_KEY = "antiapp_sfx_muted";

export function saveCreatorKey(appId: string, key: string): void {
  try {
    localStorage.setItem(`${CREATOR_PREFIX}${appId}`, key);
  } catch {
    // ignore storage errors
  }
}

export function loadCreatorKey(appId: string): string | null {
  try {
    return localStorage.getItem(`${CREATOR_PREFIX}${appId}`);
  } catch {
    return null;
  }
}

/**
 * Checks URL hash fragment (#k=...) for the secret admin key, stores it in
 * localStorage, and strips the hash so accidental URL copies stay public.
 */
export function extractAndStoreCreatorKeyFromHash(appId: string): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (hash && hash.includes("k=")) {
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const key = params.get("k");
    if (key && key.length >= 16) {
      saveCreatorKey(appId, key);
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, "", cleanUrl);
      return key;
    }
  }
  return loadCreatorKey(appId);
}

export function saveEntryKey(appId: string, slot: string, key: string): void {
  try {
    localStorage.setItem(`${ENTRY_PREFIX}${appId}_${slot}`, key);
  } catch {
    // ignore
  }
}

export function loadEntryKey(appId: string, slot: string): string | null {
  try {
    return localStorage.getItem(`${ENTRY_PREFIX}${appId}_${slot}`);
  } catch {
    return null;
  }
}

export function loadSfxMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveSfxMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // ignore
  }
}
