import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithStore as render } from '../../../test/renderWithStore';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import PokerPreview from './PokerPreview';
import { defaultPreviewAppearance, guestPreviewAppearance } from '../model/pokerPreviewAppearance';

const loadScene = vi.hoisted(() => vi.fn());
vi.mock('../scene/pokerPreviewScene', () => ({ createPokerPreviewScene: loadScene }));

const scene = { setAppearance: vi.fn(), sip: vi.fn(), showAvatarFlames: vi.fn(), dispose: vi.fn() };

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  loadScene.mockResolvedValue(scene);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('takes a name and reapplies the saved character and accessories when the preview reopens', async () => {
  const user = userEvent.setup();
  const view = render(<PokerPreview />);
  await screen.findByText('Drag to look around');
  expect(scene.setAppearance).toHaveBeenCalledWith(1, guestPreviewAppearance);
  expect(screen.getByRole('button', { name: 'Vote 3' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Join preview' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a name');
  await user.type(screen.getByRole('textbox'), '  Sam  ');
  await user.click(screen.getByRole('button', { name: 'Join preview' }));
  expect(localStorage.getItem('planning-poker.name')).toBe('Sam');
  await user.click(screen.getByRole('radio', { name: 'Man' }));
  await user.click(screen.getByRole('radio', { name: 'Bomber jacket' }));
  await user.click(screen.getByRole('radio', { name: 'Brick red' }));
  await user.click(screen.getByRole('button', { name: 'Accessories' }));
  for (const label of ['Studio headphones', 'Aviators']) {
    await user.click(screen.getByRole('radio', { name: label }));
  }
  await user.click(screen.getByRole('button', { name: 'Hair & face' }));
  for (const label of ['Curls', 'Handlebar', 'Espresso', 'Copper']) {
    await user.click(screen.getByRole('radio', { name: label }));
  }
  const expected = { model: 'guest', hair: 'curls', hairColor: 'copper', garment: 'bomber', hat: 'headphones', glasses: 'aviator', beard: 'handlebar', skin: 'espresso', outfit: 'brick' };
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, expected);
  await user.click(screen.getByRole('radio', { name: 'Woman' }));
  expect(screen.queryByRole('group', { name: 'Facial hair' })).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Waves' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Bun' }));
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, { ...defaultPreviewAppearance, hair: 'bun' });
  await user.click(screen.getByRole('radio', { name: 'Man' }));
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, expected);
  view.unmount();
  expect(scene.dispose).toHaveBeenCalledOnce();
  render(<PokerPreview />);
  await screen.findByText('Drag to look around');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Bomber jacket' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Accessories' }));
  expect(screen.getByRole('radio', { name: 'Studio headphones' })).toBeChecked();
  await waitFor(() => expect(scene.setAppearance).toHaveBeenLastCalledWith(0, expected));
  await user.click(screen.getByRole('radio', { name: 'Woman' }));
  await user.click(screen.getByRole('button', { name: 'Hair & face' }));
  expect(screen.getByRole('radio', { name: 'Bun' })).toBeChecked();
  expect(screen.queryByRole('radio', { name: 'Handlebar' })).not.toBeInTheDocument();
});

test('a present equips a hidden Santa hat over the current headwear until it is changed or expires', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-25T12:00:00Z'));
  onTestFinished(() => { clock.mockRestore(); });
  localStorage.setItem('planning-poker.name', 'Sam');
  render(<PokerPreview />);
  await screen.findByText('Drag to look around');
  fireEvent.click(screen.getByRole('button', { name: 'Accessories' }));
  const santa = () => screen.queryByRole('radio', { name: 'Santa hat' });
  const openPresent = loadScene.mock.calls[0][2];
  expect(santa()).toBeNull();
  act(() => openPresent());
  expect(santa()).toBeChecked();
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, { ...defaultPreviewAppearance, santaHat: true });
  const calls = scene.setAppearance.mock.calls.length;
  act(() => openPresent());
  expect(scene.setAppearance).toHaveBeenCalledTimes(calls);
  fireEvent.click(screen.getByRole('radio', { name: 'Cap' }));
  expect(santa()).toBeNull();
  const cap = { ...defaultPreviewAppearance, hat: 'cap' };
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, cap);
  fireEvent.click(screen.getByRole('button', { name: 'Save look' }));
  act(() => openPresent());
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, { ...cap, santaHat: true });
  fireEvent.click(screen.getByRole('button', { name: 'Save look' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved looks' }));
  expect(screen.getAllByRole('button', { name: /Wear Teal/ })).toHaveLength(2);
  expect(screen.getByText(/· Santa hat ·/)).toBeVisible();
  clock.mockReturnValue(Date.parse('2027-01-14T22:00:00Z'));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getAllByRole('button', { name: /Wear Teal/ })).toHaveLength(1);
  expect(screen.queryByText(/Santa hat/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Wrapped present' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Accessories' }));
  expect(santa()).toBeNull();
  expect(screen.getByRole('radio', { name: 'Cap' })).toBeChecked();
  expect(scene.setAppearance).toHaveBeenLastCalledWith(0, cap);
  expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance')!)).toEqual(cap);
});

test('each player sips once per round and only revealed estimates appear at their seats', async () => {
  localStorage.setItem('planning-poker.name', 'Sam');
  render(<PokerPreview />);
  await screen.findByText('Drag to look around');
  vi.useFakeTimers();
  fireEvent.click(screen.getByRole('button', { name: 'Vote 2' }));
  fireEvent.click(screen.getByRole('button', { name: 'Vote 8' }));
  expect(scene.sip.mock.calls).toEqual([[0]]);
  expect(screen.getByRole('button', { name: 'Reveal votes' })).toBeDisabled();
  act(() => { vi.advanceTimersByTime(1000); });
  expect(scene.sip.mock.calls).toEqual([[0], [1]]);
  const seats = within(screen.getByRole('region', { name: 'Two-seat lounge' }));
  expect(seats.getAllByText('Voted')).toHaveLength(2);
  expect(seats.queryByText(/points/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal votes' }));
  expect(seats.getByText('8 points')).toBeInTheDocument();
  expect(seats.getByText('5 points')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Next round/ }));
  expect(seats.getAllByText('Thinking')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Vote 3' }));
  expect(scene.sip.mock.calls).toEqual([[0], [1], [0]]);
});

test('the Konami Code only triggers in gameplay and leaves the round intact', async () => {
  localStorage.setItem('planning-poker.name', 'Sam');
  const view = render(<><input aria-label="Unrelated text field" /><PokerPreview /></>);
  await screen.findByText('Drag to look around');
  const keys = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ArrowLeft', 'ArrowRight', 'B', 'A'];
  for (const key of keys) fireEvent.keyDown(screen.getByRole('textbox', { name: 'Unrelated text field' }), { key });
  expect(scene.showAvatarFlames).not.toHaveBeenCalled();

  fireEvent.keyDown(document.body, { key: 'ArrowUp' });
  for (const key of keys) fireEvent.keyDown(document.body, { key });
  expect(scene.showAvatarFlames).toHaveBeenCalledOnce();
  expect(scene.sip).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Reveal votes' })).toBeDisabled();

  view.unmount();
  for (const key of keys) fireEvent.keyDown(document.body, { key });
  expect(scene.showAvatarFlames).toHaveBeenCalledOnce();
});

test('the editor recovers from invalid saved options and applies changes made while 3D is unavailable', async () => {
  localStorage.setItem('planning-poker.preview-appearance', JSON.stringify({ hat: 'invalid', glasses: 'square', beard: 'full' }));
  loadScene.mockRejectedValueOnce(new Error('WebGL unavailable'));
  render(<PokerPreview />);
  await screen.findByText('3D view unavailable');
  expect(screen.getByRole('radio', { name: 'Crewneck tee' })).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Accessories' }));
  expect(screen.getByRole('radio', { name: 'Beanie' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Cap' }));
  fireEvent.click(screen.getByRole('button', { name: 'Retry 3D' }));
  await screen.findByText('Drag to look around');
  await waitFor(() => expect(scene.setAppearance).toHaveBeenLastCalledWith(
    0, { ...defaultPreviewAppearance, glasses: 'square', hat: 'cap' },
  ));
});

test('leaving during a model load disposes the scene when the load finishes', async () => {
  let finish!: (world: typeof scene) => void;
  loadScene.mockReturnValueOnce(new Promise<typeof scene>(resolve => { finish = resolve; }));
  const view = render(<PokerPreview />);
  await waitFor(() => expect(loadScene).toHaveBeenCalled());
  view.unmount();
  await act(async () => { finish(scene); });
  expect(scene.dispose).toHaveBeenCalledOnce();
  expect(scene.setAppearance).not.toHaveBeenCalled();
});
