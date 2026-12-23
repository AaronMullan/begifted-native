import { isPreHomeRoute } from "../pre-home-route";

describe("isPreHomeRoute", () => {
  it.each([
    "/",
    "/intro",
    "/intro/signup",
    "/verify-email",
    "/ai-consent",
    "/onboarding",
    "/auth/callback",
    "/auth/reset-password",
  ])("treats %s as before Home", (pathname) => {
    expect(isPreHomeRoute(pathname)).toBe(true);
  });

  it.each([
    "/dashboard",
    "/calendar",
    "/contacts",
    "/settings/invite",
    "/gifts/abc",
    "/open/home",
    "/introductions",
  ])("treats %s as inside the app", (pathname) => {
    expect(isPreHomeRoute(pathname)).toBe(false);
  });
});
