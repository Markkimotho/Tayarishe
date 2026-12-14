import { answerBuffer, followReader } from './answer-flow';

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('a burst paints the first word promptly and flushes every remaining character exactly once', () => {
  const write = jest.fn();
  const buffer = answerBuffer(write);
  buffer.push('First');
  for (let n = 0; n < 100; n++) buffer.push(' ' + n);
  expect(write.mock.calls).toEqual([['First']]);
  jest.advanceTimersByTime(50);
  expect(write).toHaveBeenCalledTimes(2);
  buffer.push(' more'); buffer.push(' text'); buffer.finish();
  jest.runAllTimers();
  expect(write.mock.calls.flat().join('')).toBe('First' + Array.from({ length: 100 }, (_, i) => ' ' + i).join('') + ' more text');
  buffer.push('new'); buffer.push(' cancelled'); buffer.cancel();
  jest.runAllTimers();
  expect(write).toHaveBeenLastCalledWith('new');
});

test('scroll work coalesces, pauses while reading and resumes at the live edge', () => {
  const jump = jest.fn();
  const reader = followReader();
  reader.reset(true);
  reader.changed(jump); reader.changed(jump); jest.advanceTimersByTime(32);
  reader.changed(jump); jest.advanceTimersByTime(32);
  expect(jump.mock.calls).toEqual([[true], [false]]);
  reader.changed(jump); reader.begin(); reader.position(0); reader.changed(jump);
  reader.position(220, true); reader.changed(jump); jest.advanceTimersByTime(32);
  expect(jump).toHaveBeenCalledTimes(2);
  reader.position(12); reader.changed(jump); jest.advanceTimersByTime(32);
  expect(jump).toHaveBeenCalledTimes(3);
  reader.changed(jump); reader.cancel(); jest.advanceTimersByTime(32);
  expect(jump).toHaveBeenCalledTimes(3);
});

test('latest reply appears after dragging away and disappears on a manual jump', () => {
  const show = jest.fn();
  const reader = followReader(show);
  reader.begin();
  reader.position(260, true);
  expect(show).toHaveBeenLastCalledWith(true);
  reader.reset(false);
  const jump = jest.fn();
  reader.changed(jump);
  jest.advanceTimersByTime(32);
  expect(show).toHaveBeenLastCalledWith(false);
  expect(jump).toHaveBeenCalledWith(false);
});
