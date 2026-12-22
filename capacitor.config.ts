import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'mx.giro.cubo',
  appName: 'Giro',
  webDir: 'dist',
  backgroundColor: '#1C2733',
  android: { backgroundColor: '#1C2733' },
  plugins: {
    SystemBars: { insetsHandling: 'css', style: 'DARK', initialViewportFitValueHint: 'cover' },
    LocalNotifications: { smallIcon: 'ic_stat_giro', iconColor: '#18B35A' },
  },
};

export default config;
