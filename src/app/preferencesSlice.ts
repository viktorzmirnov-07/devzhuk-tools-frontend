import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ColorMode = 'dark' | 'light';
export type Preferences = { mode: ColorMode; playerName: string };
export const preferenceKeys = { mode: 'devzhuk.theme', playerName: 'planning-poker.name' } as const;

export const readPreferences = (): Preferences => {
  try {
    return {
      mode: localStorage.getItem(preferenceKeys.mode) === 'light' ? 'light' : 'dark',
      playerName: localStorage.getItem(preferenceKeys.playerName)?.trim().slice(0, 40) ?? '',
    };
  } catch {
    return { mode: 'dark', playerName: '' };
  }
};

export const preferencesSlice = createSlice({
  name: 'preferences',
  initialState: readPreferences,
  reducers: {
    modeChanged: (state, { payload }: PayloadAction<ColorMode>) => { state.mode = payload; },
    playerNamed: (state, { payload }: PayloadAction<string>) => { state.playerName = payload.trim().slice(0, 40); },
    preferencesRestored: (_, { payload }: PayloadAction<Preferences>) => payload,
  },
});

export const { modeChanged, playerNamed, preferencesRestored } = preferencesSlice.actions;
