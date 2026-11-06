// Thin wrapper around Ionicons so dynamic icon names (from the DB) type-check.
// The package self-loads its font on native and web — no extra setup.

import Ionicons from "@react-native-vector-icons/ionicons";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";

export { Ionicons };

export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={name as IoniconsIconName} size={size} color={color} />;
}
