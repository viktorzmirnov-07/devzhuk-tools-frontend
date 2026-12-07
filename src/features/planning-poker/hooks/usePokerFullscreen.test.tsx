import { useRef } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePokerFullscreen } from './usePokerFullscreen';

const Room = () => {
  const room = useRef<HTMLElement>(null);
  const { fullscreen, toggleFullscreen, fullscreenButton } = usePokerFullscreen(room);
  return <><nav>Main navigation</nav><main ref={room}>
    <button ref={fullscreenButton} onClick={toggleFullscreen}>{fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}</button>
  </main></>;
};

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

it('syncs native browser entry and exit with the button and keeps the entire room in fullscreen', async () => {
  render(<Room />);
  const room = screen.getByRole('main');
  let nativeElement: HTMLElement | null = null;
  const nativeChange = (value: HTMLElement | null) => {
    nativeElement = value;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  const exit = vi.fn(async () => nativeChange(null));
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => nativeElement });
  document.exitFullscreen = exit;
  room.requestFullscreen = async () => nativeChange(room);
  fireEvent.click(screen.getByText('Enter fullscreen'));
  await waitFor(() => expect(room).toHaveAttribute('data-poker-fullscreen'));
  fireEvent.click(screen.getByText('Exit fullscreen'));
  await waitFor(() => expect(exit).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByText('Enter fullscreen'));
  await screen.findByText('Exit fullscreen');
  act(() => nativeChange(null)); // External exit such as the browser's Escape shortcut.
  expect(room).not.toHaveAttribute('data-poker-fullscreen');
  expect(screen.getByText('Enter fullscreen')).toHaveFocus();
});

it('supports Escape and button exit in the in-page fallback and restores navigation on unmount', async () => {
  const { unmount } = render(<Room />);
  const room = screen.getByRole('main');
  room.requestFullscreen = vi.fn().mockRejectedValue(new Error('Fullscreen unavailable'));
  const nav = screen.getByRole('navigation');
  const enter = async () => {
    fireEvent.click(screen.getByText('Enter fullscreen'));
    await screen.findByText('Exit fullscreen');
    expect(room).toHaveAttribute('data-poker-fullscreen');
    expect(nav.inert).toBe(true);
  };
  await enter();
  fireEvent.keyDown(room, { key: 'Escape' });
  expect(nav.inert).toBe(false);
  expect(screen.getByText('Enter fullscreen')).toHaveFocus();
  await enter();
  fireEvent.click(screen.getByText('Exit fullscreen'));
  expect(nav.inert).toBe(false);
  await enter();
  unmount();
  expect(nav.inert).toBe(false);
  expect(room).not.toHaveAttribute('data-poker-fullscreen');
});
