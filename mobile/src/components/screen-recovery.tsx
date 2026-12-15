import { router } from 'expo-router';
import { useEffect } from 'react';
import { Button, Text, View } from 'react-native';

import { postJson } from '@/utils/api';

type Props = { retry: () => void; home?: boolean };

// Keep recovery independent of the failed screen's theme, data and fonts.
// The API accepts only a category. Never serialize the exception or a route.
export function ScreenRecovery({ retry, home = false }: Props) {
  useEffect(() => {
    void postJson('/api/diagnostics/frontend', { kind: 'script' }).catch(() => undefined);
  }, []);
  return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#ffffff', padding: 32, gap: 12 }}>
    <Text accessibilityRole="alert" style={{ color: '#142339', fontSize: 19 }}>
      This screen could not open. Try again or switch screens.
    </Text>
    <Button title="Try again" color="#1652a1" onPress={retry} />
    {home
      ? <Button title="Open Coach" color="#1652a1" onPress={() => router.replace('/coach')} />
      : <Button title="Back to Study" color="#1652a1" onPress={() => router.replace('/')} />}
  </View>;
}

export function StudyRecovery({ retry }: Props) {
  return <ScreenRecovery retry={retry} home />;
}
