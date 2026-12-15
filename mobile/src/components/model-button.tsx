import { router } from 'expo-router';

import { Button } from '@/components/ui';
import { useModel } from '@/hooks/use-model';

export function ModelButton() {
  const { model } = useModel();
  return <Button compact variant="secondary" label={model ? `Model info · ${model}` : 'Model info'}
    icon={{ ios: 'cpu', android: 'memory' }} onPress={() => router.push('/models')} />;
}
