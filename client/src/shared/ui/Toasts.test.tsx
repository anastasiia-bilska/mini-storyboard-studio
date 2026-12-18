import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Toast, Toasts } from './Toasts';

test('several toasts show at once; one closes by itself, the other on its button', async () => {
  const first = vi.fn();
  const second = vi.fn();

  render(
    <Toasts>
      <Toast onClose={first} autoHide={50}>
        {() => <p>First</p>}
      </Toast>
      <Toast onClose={second}>{(close) => <button onClick={close}>Second</button>}</Toast>
    </Toasts>,
  );

  expect(screen.getByText('First')).toBeTruthy();
  fireEvent.click(screen.getByText('Second'));
  await waitFor(() => expect(first).toHaveBeenCalledTimes(1), { timeout: 2000 });
  await waitFor(() => expect(second).toHaveBeenCalledTimes(1), { timeout: 2000 });
});
