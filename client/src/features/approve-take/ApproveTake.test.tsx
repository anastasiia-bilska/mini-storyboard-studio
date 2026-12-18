import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { approveTake, removeApproval } from '../../shared/api';
import { makeShot, makeTake } from '../../shared/testing';
import { ApproveTake } from './index';

vi.mock('../../shared/api', async (orig) => ({
  ...(await orig<typeof import('../../shared/api')>()),
  approveTake: vi.fn(),
  removeApproval: vi.fn(),
}));

const removeMock = vi.mocked(removeApproval);
const approveMock = vi.mocked(approveTake);

beforeEach(() => {
  approveMock.mockReset();
  removeMock.mockReset();
});

const button = () => screen.getByRole('button', { name: /^Approve/ }) as HTMLButtonElement;

test('approves the take being viewed and refreshes the board', async () => {
  approveMock.mockResolvedValue({ ok: true });
  const refresh = vi.fn().mockResolvedValue(undefined);

  render(
    <ApproveTake shot={makeShot({ id: 's9' })} take={makeTake({ id: 't9' })} refresh={refresh} />,
  );

  fireEvent.click(button());
  await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(approveMock).toHaveBeenCalledWith('s9', 't9');
});

test.each([
  ['no take', null],
  ['a take that is not finished', makeTake({ status: 'generating' })],
  ['a take that failed', makeTake({ status: 'error' })],
])('is disabled for %s', (_name, take) => {
  render(<ApproveTake shot={makeShot()} take={take} refresh={vi.fn()} />);
  expect(button().disabled).toBe(true);
});

test('reads Approved and stays disabled for the already approved take', () => {
  render(
    <ApproveTake
      shot={makeShot({ approvedTakeId: 't1' })}
      take={makeTake({ id: 't1' })}
      refresh={vi.fn()}
    />,
  );

  expect(button().textContent).toBe('Approved');
  expect(button().disabled).toBe(true);
});

test('an approved take offers Remove approval, which removes it and refreshes', async () => {
  removeMock.mockResolvedValue({ ok: true });
  const refresh = vi.fn().mockResolvedValue(undefined);

  render(
    <ApproveTake
      shot={makeShot({ id: 's9', approvedTakeId: 't9' })}
      take={makeTake({ id: 't9' })}
      refresh={refresh}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Remove approval' }));
  await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(removeMock).toHaveBeenCalledWith('s9');
});

test('there is nothing to remove before an approval', () => {
  render(<ApproveTake shot={makeShot()} take={makeTake()} refresh={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Remove approval' })).toBeNull();
});

test('a take made before the last edit can be approved too', () => {
  render(<ApproveTake shot={makeShot()} take={makeTake({ beforeEdit: true })} refresh={vi.fn()} />);
  expect(button().disabled).toBe(false);
});
