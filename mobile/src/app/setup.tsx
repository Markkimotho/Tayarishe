import { useLocalSearchParams } from 'expo-router';

import { Setup } from '@/screens/setup';

export default function SetupRoute() {
  const { edit, avatar } = useLocalSearchParams<{ edit?: string; avatar?: string }>();
  return <Setup editing={edit === '1'} avatarOnly={avatar === '1'} />;
}
