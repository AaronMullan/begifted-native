import { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Link, usePathname, useRootNavigationState } from "expo-router";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "../lib/colors";
import { interceptLeave } from "../lib/leave-guard";
import { useAuth } from "../hooks/use-auth";
import { Spacing } from "../lib/spacing";
import { FontFamily, Typography } from "../lib/typography";
import { INVITE_PATH } from "./open/InviteLinkPreview";
import AddPersonFlow from "./AddPersonFlow";
import AddMomentFlow from "./AddMomentFlow";
import type { AddMomentFlowHandle } from "./AddMomentFlow";
import AddMenu from "./nav/AddMenu";
import { isTabPath, useTabNavigate } from "./nav/use-tab-navigate";
import { HomeIcon, MomentsIcon, PeopleIcon, PlusIcon } from "./nav/NavIcons";
import {
  NAV_MAX_WIDTH,
  NAV_PILL_HEIGHT,
  navBottomOffset,
} from "./nav/nav-geometry";

type NavItem = {
  key: "dashboard" | "people" | "moments";
  label: string;
  href: "/dashboard" | "/contacts" | "/calendar";
  Icon: React.FC<{ color: string }>;
};

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Home", href: "/dashboard", Icon: HomeIcon },
  { key: "people", label: "People", href: "/contacts", Icon: PeopleIcon },
  { key: "moments", label: "Moments", href: "/calendar", Icon: MomentsIcon },
];

/**
 * Floating pill nav with the + beside it (Figma 7148:11235). The + is the one
 * place to add a person or a moment, on every tab.
 */
export default function BottomNav() {
  const pathname = usePathname();
  const tabBeneath = useTabBeneath();
  const tabNavigate = useTabNavigate();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [chooserVisible, setChooserVisible] = useState(false);
  // A session can end while the menu or chooser is open (a failed refresh);
  // closing them here keeps the next sign-in from reopening them untapped.
  if (!user && (menuOpen || chooserVisible)) {
    setMenuOpen(false);
    setChooserVisible(false);
  }
  const addMomentRef = useRef<AddMomentFlowHandle | null>(null);

  // Hide on admin, onboarding and AI consent, pre-auth intro/verify routes, and the invite
  // landing page a friend without the app sees. The tab bar on /verify-email
  // would let an unverified (still signed-out) user tap into the (tabs) group
  // instead of acting on the verification prompt.
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/onboarding") ||
    pathname === "/ai-consent" ||
    pathname.startsWith("/intro") ||
    pathname.startsWith("/verify-email") ||
    pathname === INVITE_PATH
  ) {
    return null;
  }

  const navBottom = navBottomOffset(insets.bottom);

  // Both choices leave the current screen, so an in-progress flow (the batch
  // add queue) gets its leave confirmation first.
  const startAddPerson = () => {
    // expo-contacts isn't available on web, so there is nothing to choose.
    if (Platform.OS === "web") {
      if (pathname !== "/contacts/add") tabNavigate("/contacts/add");
      return;
    }
    setChooserVisible(true);
  };

  const handleAddPerson = () => {
    if (interceptLeave("/contacts/add")) return;
    startAddPerson();
  };

  const handleAddMoment = () => {
    if (interceptLeave("/calendar")) return;
    addMomentRef.current?.start();
  };

  return (
    <View pointerEvents="box-none" style={[styles.root, { bottom: navBottom }]}>
      <View pointerEvents="box-none" style={styles.row}>
        <View style={[styles.shadow, styles.pillWrap]}>
          <View style={[styles.pillShape, styles.pill]}>
            <BlurView
              intensity={20}
              tint="light"
              experimentalBlurMethod="dimezisBlurView"
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.glass]} />
            {NAV_ITEMS.map((item) => {
              const isActive = isRouteActive(item, pathname, tabBeneath);
              const tint = isActive
                ? Colors.brand.darkTeal
                : Colors.brand.mediumTeal;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  asChild
                  onPress={(e) => {
                    if (interceptLeave(item.href)) {
                      e.preventDefault();
                      return;
                    }
                    if (!isTabPath(pathname)) {
                      e.preventDefault();
                      tabNavigate(item.href);
                    }
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    // Link's asChild Slot rejects a style array.
                    style={StyleSheet.flatten([
                      styles.tab,
                      isActive && styles.tabActive,
                    ])}
                  >
                    <View style={styles.iconSlot}>
                      <item.Icon color={tint} />
                    </View>
                    <Text
                      style={[
                        styles.label,
                        isActive && styles.labelActive,
                        { color: tint },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                </Link>
              );
            })}
          </View>
        </View>

        {/* Adding needs an account: signed out, the + would open flows that
            write to one. */}
        {user ? (
          <View style={[styles.shadow, styles.circleWrap]}>
            <Pressable
              onPress={() => setMenuOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add a person or a moment"
              style={[styles.circleShape, styles.circle]}
            >
              <BlurView
                intensity={20}
                tint="light"
                experimentalBlurMethod="dimezisBlurView"
                style={StyleSheet.absoluteFill}
              />
              <View style={[StyleSheet.absoluteFill, styles.glass]} />
              <PlusIcon color={Colors.brand.darkTeal} />
            </Pressable>
          </View>
        ) : authLoading ? (
          // Holds the +'s slot until the session is known, so a signed-in
          // launch doesn't show a full-width pill that then shrinks.
          <View style={styles.circleSlot} />
        ) : null}
      </View>

      {user && (
        <>
          <AddMenu
            visible={menuOpen}
            navBottom={navBottom}
            onClose={() => setMenuOpen(false)}
            onAddPerson={handleAddPerson}
            onAddMoment={handleAddMoment}
          />
          <AddPersonFlow
            chooserVisible={chooserVisible}
            onCloseChooser={() => setChooserVisible(false)}
          />
          <AddMomentFlow handleRef={addMomentRef} onNoPeople={startAddPerson} />
        </>
      )}
    </View>
  );
}

const TAB_ROUTE_TO_ITEM: Record<string, NavItem["key"]> = {
  dashboard: "dashboard",
  contacts: "people",
  calendar: "moments",
};

/**
 * The nav item for the tab under a screen pushed above the tabs (gift ideas or
 * a person opened from Home). Those routes' paths name no tab, but the user
 * never left the tab they came from, so it stays selected.
 */
function useTabBeneath(): NavItem["key"] | undefined {
  const tabsRoute = findTabsRoute(useRootNavigationState());
  if (!tabsRoute) return undefined;
  const tabsState = tabsRoute.state;
  // Before the tab navigator reports its own state it sits on its initial tab.
  const tabName = tabsState
    ? tabsState.routes[tabsState.index ?? 0]?.name
    : "dashboard";
  return tabName ? TAB_ROUTE_TO_ITEM[tabName] : undefined;
}

type NavState = {
  index?: number;
  routes: { name: string; state?: NavState }[];
};

// The tab navigator nearest below the focused screen: it sits under
// expo-router's own root route, and a stack can hold an older one further down.
function findTabsRoute(
  state: NavState | undefined
): { name: string; state?: NavState } | undefined {
  if (!state) return undefined;
  const top = state.index ?? state.routes.length - 1;
  const focused = state.routes[top];
  if (focused?.name === "(tabs)") return focused;
  const nested = findTabsRoute(focused?.state);
  if (nested) return nested;
  for (let i = top - 1; i >= 0; i--) {
    if (state.routes[i].name === "(tabs)") return state.routes[i];
  }
  return undefined;
}

function isRouteActive(
  item: NavItem,
  pathname: string,
  tabBeneath: NavItem["key"] | undefined
) {
  if (!isTabPath(pathname)) return item.key === tabBeneath;

  if (item.key === "dashboard") {
    // Treat both / and /dashboard as home
    return pathname === "/" || pathname.startsWith("/dashboard");
  }

  if (item.key === "people") {
    return pathname.startsWith("/contacts");
  }

  if (item.key === "moments") {
    return pathname.startsWith("/calendar");
  }

  return false;
}

// "tab bar" and "context circle · + add": white at 68% over a 20pt background
// blur, a 70% white hairline, and a soft teal shadow.
const styles = StyleSheet.create({
  root: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  row: {
    maxWidth: NAV_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: Spacing.screenGutter,
  },
  shadow: {
    shadowColor: "rgb(26,51,64)",
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pillWrap: {
    flex: 1,
    borderRadius: 34,
  },
  pillShape: {
    borderRadius: 34,
    overflow: "hidden",
  },
  pill: {
    flexGrow: 1,
    // The row grows with the content, so a label scaled up at large Dynamic
    // Type isn't clipped.
    minHeight: NAV_PILL_HEIGHT,
    flexDirection: "row",
    gap: 4,
    padding: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.7)",
  },
  glass: {
    backgroundColor: "rgba(255,255,255,0.68)",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingTop: 8,
    paddingBottom: 7,
    borderRadius: 28,
  },
  tabActive: {
    backgroundColor: "rgba(26,68,83,0.10)",
  },
  iconSlot: {
    width: 22,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    ...Typography.navTabLabel,
  },
  labelActive: {
    fontFamily: FontFamily.sans.semibold,
  },
  circleShape: {
    borderRadius: NAV_PILL_HEIGHT / 2,
    overflow: "hidden",
  },
  circleSlot: {
    width: NAV_PILL_HEIGHT,
  },
  circleWrap: {
    alignSelf: "flex-end",
    borderRadius: NAV_PILL_HEIGHT / 2,
  },
  circle: {
    width: NAV_PILL_HEIGHT,
    height: NAV_PILL_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.7)",
  },
});
