// Default (native: iOS/Android) Mixpanel export.
// A static require lets Metro bundle mixpanel-react-native into the release
// build. (A dynamic eval("require") hides it from Metro, so it goes missing
// from the production bundle and crashes the app at startup.)
// On web this file is replaced by mixpanel.web.ts via Metro's platform
// resolution, so the native module is never pulled into the web bundle.
export const Mixpanel = require("mixpanel-react-native").Mixpanel;
