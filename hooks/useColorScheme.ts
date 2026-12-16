import { useTheme } from '../contexts/themecontext';

export function useColorScheme() {
  return useTheme().themeMode;
}
