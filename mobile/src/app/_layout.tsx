import { Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { SourceSans3_400Regular, SourceSans3_600SemiBold, SourceSans3_700Bold } from '@expo-google-fonts/source-sans-3';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Button, Text, View, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { postJson } from '@/utils/api';
import { Colors, Fonts } from '@/constants/theme';
import { ModelProvider } from '@/hooks/use-model';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { SessionProvider, useSession } from '@/hooks/use-session';

SplashScreen.preventAutoHideAsync();

export function ErrorBoundary({ retry }: { retry: () => void }) {
  useEffect(() => {
    void SplashScreen.hideAsync();
    void postJson('/api/diagnostics/frontend', { kind: 'script' }).catch(() => undefined);
  }, []);
  return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: 'white', padding: 32 }}>
    <Text accessibilityRole="alert">This screen could not open. Try reloading it.</Text>
    <Button title="Try again" onPress={retry} />
  </View>;
}

function Navigator({ fontsReady }: { fontsReady: boolean }) {
  const { state } = useSession();
  // The profile is per account: load it only inside a signed-in session.
  return state === 'signed-in'
    ? <ProfileProvider><ModelProvider><Routes signedIn fontsReady={fontsReady} /></ModelProvider></ProfileProvider>
    : <Routes signedIn={false} fontsReady={fontsReady} loading={state === 'loading'} />;
}

function Routes({ signedIn, fontsReady, loading = false }: { signedIn: boolean; fontsReady: boolean; loading?: boolean }) {
  const { profile, status, retry: retryProfile } = useProfile();
  const [slow, setSlow] = useState(false);
  const ready = fontsReady && !loading && (!signedIn || status !== 'loading');
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => { setSlow(true); void SplashScreen.hideAsync(); }, 12000);
    return () => clearTimeout(timer);
  }, [ready]);
  const { state, notice, signOut, retry } = useSession();
  if (state === 'unavailable') return <View style={{ flex: 1, justifyContent: 'center', padding: 32, backgroundColor: 'white' }}>
    <Text accessibilityRole="alert">{notice}</Text>
    <Button title="Try again" onPress={retry} />
    <Button title="Sign out" onPress={() => void signOut()} />
  </View>;
  if (!ready) return slow ? <View style={{ flex: 1, justifyContent: 'center', padding: 32, backgroundColor: 'white' }}>
    <Text accessibilityRole="alert">Startup is taking longer than usual. Check your connection.</Text>
    {signedIn && status === 'loading' && <Button title="Retry profile" onPress={retryProfile} />}
    {loading && <Button title="Try again" onPress={retry} />}
    <Button title="Return to sign in" onPress={() => void signOut()} />
  </View> : null;
  // A learner who has not made the app theirs yet starts there (if the profile could not be loaded,
  // offline on a first launch, they get the app with defaults rather than a blocked screen).
  const needsSetup = signedIn && status === 'ready' && !profile.onboarded;
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Protected guard={signedIn && !needsSetup}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="models" options={{ presentation: 'modal' }} />
      <Stack.Screen name="deck/[id]" options={{ headerShown: true, title: '', headerTransparent: true, headerBackTitle: 'Decks', headerTintColor: '#ffffff' }} />
    </Stack.Protected>
    <Stack.Protected guard={signedIn}>
      <Stack.Screen name="setup" options={{ presentation: needsSetup ? 'card' : 'modal', gestureEnabled: !needsSetup }} />
    </Stack.Protected>
    <Stack.Protected guard={!signedIn}>
      <Stack.Screen name="sign-in" />
    </Stack.Protected>
  </Stack>;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  // A font that fails to load falls back to the system font rather than blocking the app.
  const [loaded, failed] = useFonts({ Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, SourceSans3_400Regular, SourceSans3_600SemiBold, SourceSans3_700Bold });
  const [fontTimeout, setFontTimeout] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setFontTimeout(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  const palette = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: palette.tint, background: palette.background, card: palette.surface, text: palette.text, border: palette.border },
    fonts: { ...base.fonts, bold: { fontFamily: Fonts.heading, fontWeight: '700' as const }, heavy: { fontFamily: Fonts.display, fontWeight: '800' as const } } };
  return <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={theme}>
      <StatusBar style="auto" />
      <SessionProvider><Navigator fontsReady={loaded || !!failed || fontTimeout} /></SessionProvider>
    </ThemeProvider>
  </GestureHandlerRootView>;
}
