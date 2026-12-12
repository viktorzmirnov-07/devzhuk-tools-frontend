import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PokerClubView from './PokerClubView';

afterEach(cleanup);

it('shows a read-only paper note with only a back button', () => {
  const onExit = vi.fn();
  render(<PokerClubView view="note" onExit={onExit} />);
  const dialog = within(screen.getByRole('dialog', { name: 'Personal invitation' }));
  expect(dialog.getByText('1337')).toBeVisible();
  expect(dialog.queryByRole('textbox')).toBeNull();
  expect(dialog.getAllByRole('button')).toHaveLength(1);
  fireEvent.click(dialog.getByRole('button', { name: 'Back to table' }));
  expect(onExit).toHaveBeenCalledOnce();
});
