// An invite link opens the app in the right phase and joins the right contract,
// so nobody copies an address by hand.
//
// Template-owned: the generator replaces this file unless you have edited it.

export function inviteLink(phase: string, address: string): string {
  const url = new URL(window.location.href);
  url.search = new URLSearchParams({ phase, join: address }).toString();
  url.hash = "";
  return url.toString();
}

/** The address to join, from a pasted invite link, an address, or this page's URL. */
export function invitedAddress(input: string = window.location.href): string | null {
  const text = input.trim();
  try {
    return new URL(text).searchParams.get("join");
  } catch {
    return text || null;
  }
}

export function invitedPhase(): string | null {
  return new URLSearchParams(window.location.search).get("phase");
}

/** Once joined, a reload should follow what is remembered, not the old link. */
export function clearInvite(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("join");
  url.searchParams.delete("phase");
  window.history.replaceState(null, "", url.toString());
}
