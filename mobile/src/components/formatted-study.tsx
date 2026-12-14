import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Markdown from '@/components/markdown';
import { Button } from '@/components/ui';
import { useColorScheme } from '@/hooks/use-color-scheme';

// Keep accessible native text and answers available. Mount a single math/code
// renderer only when requested, even on a long quiz or a low-memory phone.
export function FormattedStudy({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  const dark = useColorScheme() === 'dark';
  if (!/(?:\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\x60[^\n]+\x60|\x60{3}|~~~|\|\s*:?-{3})/.test(text)) return null;
  return <>
    <Button variant="secondary" label={`View formatted ${label}`} onPress={() => setOpen(true)} />
    {open && <Modal visible onRequestClose={() => setOpen(false)} animationType="none">
      <SafeAreaView style={{ flex: 1, backgroundColor: dark ? '#151a20' : '#ffffff' }}>
        <View style={{ padding: 16 }}>
          <Button label="Back to practice" onPress={() => setOpen(false)} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
          <Markdown text={text} dark={dark} dom={{ matchContents: true, scrollEnabled: false }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>}
  </>;
}

export function questionText(q: { question: string; options?: Record<string, string> }) {
  return [q.question, ...Object.entries(q.options ?? {}).map(([key, text]) => `**${key}.** ${text}`)].join('\n\n');
}
