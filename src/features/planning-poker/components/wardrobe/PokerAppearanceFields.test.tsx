import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { defaultPreviewAppearance, guestPreviewAppearance, normalizePokerAppearance } from '../../model/pokerPreviewAppearance';
import { loadSavedLooks, shuffleLook } from '../../model/pokerSavedLooks';
import PokerAppearanceFields from './PokerAppearanceFields';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

const Wardrobe = () => {
  const [look, setLook] = useState(defaultPreviewAppearance);
  return <PokerAppearanceFields appearance={look} onChange={setLook} />;
};

it.each([defaultPreviewAppearance, guestPreviewAppearance])('shuffles valid styles without changing $model or skin', look => {
  for (const fraction of [0, .35, .76, .999]) {
    vi.spyOn(Math, 'random').mockReturnValue(fraction);
    const shuffled = shuffleLook(look);
    expect(shuffled).toEqual(normalizePokerAppearance(shuffled));
    expect(shuffled.model).toBe(look.model);
    expect(shuffled.skin).toBe(look.skin);
    expect(shuffled.garment).not.toBe(look.garment);
    expect(shuffled.outfit).not.toBe(look.outfit);
  }
});

it('saves a look across visits and restores its full outfit without losing the other character', () => {
  const first = render(<Wardrobe />);
  const action = (name: string) => screen.getByRole('button', { name });
  fireEvent.click(screen.getByRole('radio', { name: 'Man' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Henley' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Coral' }));
  fireEvent.click(action('Accessories'));
  fireEvent.click(screen.getByRole('radio', { name: 'Pom beanie' }));
  fireEvent.click(action('Save look'));
  expect(action('Saved')).toBeDisabled();
  expect(loadSavedLooks()).toHaveLength(1);
  first.unmount();

  render(<Wardrobe />);
  fireEvent.click(screen.getByRole('radio', { name: 'Turtleneck' }));
  fireEvent.click(action('Saved looks'));
  fireEvent.click(action('Wear Coral henley'));
  expect(screen.getByRole('radio', { name: 'Man' })).toBeChecked();
  expect(action('Wear Coral henley')).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(action('Remove Coral henley'));
  expect(loadSavedLooks()).toHaveLength(0);
  fireEvent.click(action('Accessories'));
  expect(screen.getByRole('radio', { name: 'Pom beanie' })).toBeChecked();
  fireEvent.click(action('Clothes'));
  expect(screen.getByRole('radio', { name: 'Henley' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Woman' }));
  expect(screen.getByRole('radio', { name: 'Turtleneck' })).toBeChecked();
});

it('reports when local saving is disabled and leaves the character editable', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('disabled'); });
  render(<Wardrobe />);
  fireEvent.click(screen.getByRole('button', { name: 'Save look' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t update saved looks');
  fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
  expect(screen.getByRole('radio', { name: 'Teal' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Woman' })).toBeChecked();
});
