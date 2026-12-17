import { usePathname, useRouter } from "expo-router";
import type { Href } from "expo-router";

const TAB_PATH_PREFIXES = [
  "/dashboard",
  "/contacts",
  "/calendar",
  "/notifications",
  "/settings",
];

/** Whether a path is a screen inside the tabs, rather than one pushed above
 * them (gift ideas or a person opened from Home). */
export function isTabPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    TAB_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/**
 * Navigate to a route inside the tabs from anywhere. From a screen pushed above
 * the tabs, a push would stack a second tab navigator on top of the first;
 * dismissTo pops back to the tabs underneath and opens the route there.
 */
export function useTabNavigate(): (href: Href) => void {
  const router = useRouter();
  const pathname = usePathname();
  return (href) => {
    if (isTabPath(pathname)) router.push(href);
    else router.dismissTo(href);
  };
}
