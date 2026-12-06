import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.abraaoulhoa.familyfinance',
  appName: 'Family Finance',
  webDir: 'capacitor-web',
  server: {
    url: 'https://famillyfinance-jade.vercel.app',
    cleartext: false,
  },
  ios: {
    contentInset: 'automatic',
  },
};

export default config;
