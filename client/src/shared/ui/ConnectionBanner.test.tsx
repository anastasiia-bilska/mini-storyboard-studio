import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ConnectionBanner } from './ConnectionBanner';

test('shows the retry message only while offline and offers no button', () => {
  const { rerender } = render(<ConnectionBanner offline={false} />);
  expect(screen.queryByText('No connection to the server, retrying…')).toBeNull();
  rerender(<ConnectionBanner offline />);
  expect(screen.getByText('No connection to the server, retrying…')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
