import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'ng.trove.riders',
  appName: 'Trove Riders',
  webDir: '.output/public',
  server: {
    androidScheme: 'https',
    iosScheme: 'https'
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#020617'
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#090d16'
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    }
  }
}

export default config
