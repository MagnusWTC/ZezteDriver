import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.magnuswtc.zeztzdriver',
  appName: 'DX Zeztz Driver',
  webDir: 'dist',
  android: {
    backgroundColor: '#070a10',
    allowMixedContent: true,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
