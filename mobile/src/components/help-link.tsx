import { useState } from 'react';
import { Linking } from 'react-native';
import { API_URL } from '@/constants/config';
import { Button, Notice } from './ui';

export function HelpLink() {
  const [error, setError] = useState('');
  return <>
    <Button label="Help, privacy and terms" variant="ghost" compact onPress={() => {
      Linking.openURL(`${API_URL}/help`).catch(() => setError(`Visit ${API_URL}/help in your browser.`));
    }} />
    <Notice text={error} kind="error" />
  </>;
}
