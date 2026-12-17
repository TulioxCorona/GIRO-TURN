import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { THEMES, type ThemeId } from './settings.svelte';
import { isNative } from './ble';

export function applyTheme(id: ThemeId) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  document.documentElement.dataset.theme = t.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg);
  if (isNative) SystemBars.setStyle({ style: t.light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
}
