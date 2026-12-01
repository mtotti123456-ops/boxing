// Silences React Native's harmless "Cannot find single active touch" dev
// error. RN logs it when a touch ends after its view has gone away (e.g. a
// popup closing on the same tap). It does not affect the app, but in Expo Go
// it opened a blocking red error screen. Imported first in app/_layout.tsx.

import { LogBox } from "react-native";

const IGNORED = ["Cannot find single active touch", "Touch Bank", "Ended a touch event which was not counted"];

LogBox.ignoreLogs(IGNORED);

function isIgnored(args: unknown[]): boolean {
  return args.some((a) => {
    const text = typeof a === "string" ? a : a instanceof Error ? a.message : "";
    return IGNORED.some((msg) => text.includes(msg));
  });
}

const originalError = console.error;
const originalWarn = console.warn;

console.error = (...args: unknown[]) => {
  if (isIgnored(args)) return;
  originalError(...args);
};

console.warn = (...args: unknown[]) => {
  if (isIgnored(args)) return;
  originalWarn(...args);
};
