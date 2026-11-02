// The staff login address is secret; each device remembers the one it last signed in from.
const KEY = "servisrumah-staff-login-path";

export function rememberStaffLoginPath(path: string): void {
  localStorage.setItem(KEY, path);
}

/** Where to send a signed-out staff member: the remembered login address, or home when unknown. */
export function staffLoginPath(): string {
  return localStorage.getItem(KEY) || "/";
}
