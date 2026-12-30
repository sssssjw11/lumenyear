import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.lumenyear.app',
  appName: 'LumenYear',
  webDir: '../web/dist',
  backgroundColor: '#09090B',
  android: {
    allowMixedContent: true,
    backgroundColor: '#09090B',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
