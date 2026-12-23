// Screens a person passes through before reaching the signed-in app: the
// launch gate, intro and signup, email verification, AI consent, the opening
// conversation, and the auth callbacks.
const PRE_HOME_ROOTS = [
  "/intro",
  "/verify-email",
  "/ai-consent",
  "/onboarding",
  "/auth",
];

export function isPreHomeRoute(pathname: string): boolean {
  if (pathname === "/") return true;
  return PRE_HOME_ROOTS.some(
    (root) => pathname === root || pathname.startsWith(`${root}/`)
  );
}
