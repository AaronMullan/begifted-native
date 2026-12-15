import { useSafeAreaInsets } from "react-native-safe-area-context";
import { navClearance } from "./nav-geometry";

/** The screen-bottom area the floating nav covers on this device. */
export function useNavClearance(): number {
  return navClearance(useSafeAreaInsets().bottom);
}
