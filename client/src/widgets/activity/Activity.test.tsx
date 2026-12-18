import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Activity, type ActivityItem } from './index';

const failed: ActivityItem = {
  id: 't9',
  severity: 'error',
  text: 'Shot 5 · Take 2 failed.',
  shot: { id: 's5', n: 5 },
};

test('the bell lists this session’s news; Open shot jumps to the shot', () => {
  const onOpenShot = vi.fn();

  render(<Activity items={[failed]} onOpenShot={onOpenShot} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open activity' }));
  expect(screen.getByText('Shot 5 · Take 2 failed.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open shot 5' }));
  expect(onOpenShot).toHaveBeenCalledWith('s5');
});
