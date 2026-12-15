import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { postJson } from '@/utils/api';
import { ScreenRecovery, StudyRecovery } from './screen-recovery';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@/utils/api', () => ({ postJson: jest.fn(async () => { throw new Error('offline'); }) }));

test('retry and home survive diagnostic failure without sending error details', async () => {
  const props = { retry: jest.fn(), error: new Error('private token and learner text'), params: { id: 'private deck' } };
  await render(<ScreenRecovery {...props} />);
  expect(screen.queryByText(/private/)).toBeNull();
  expect(postJson).toHaveBeenCalledTimes(1);
  expect(postJson).toHaveBeenCalledWith('/api/diagnostics/frontend', { kind: 'script' });
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(props.retry).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Study' }));
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('a broken home tab has a way out', async () => {
  await render(<StudyRecovery retry={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Open Coach' }));
  expect(router.replace).toHaveBeenCalledWith('/coach');
});
