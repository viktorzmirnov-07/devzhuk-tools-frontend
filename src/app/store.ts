import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { modeChanged, playerNamed, preferenceKeys, preferencesSlice } from './preferencesSlice';
import { roomSlice } from '../features/planning-poker/model/roomSlice';

export const createToolsStore = () => {
  const persistence = createListenerMiddleware();
  const store = configureStore({
    reducer: { preferences: preferencesSlice.reducer, pokerRoom: roomSlice.reducer },
    middleware: getDefaultMiddleware => getDefaultMiddleware().prepend(persistence.middleware),
  });
  const persist = (key: string, value: string) => {
    try { localStorage.setItem(key, value); } catch { /* Keep preferences in this tab when storage is unavailable. */ }
  };
  persistence.startListening({ actionCreator: modeChanged, effect: () => {
    persist(preferenceKeys.mode, store.getState().preferences.mode);
  } });
  persistence.startListening({ actionCreator: playerNamed, effect: () => {
    persist(preferenceKeys.playerName, store.getState().preferences.playerName);
  } });
  return store;
};

export type ToolsStore = ReturnType<typeof createToolsStore>;
export const useToolsDispatch = useDispatch.withTypes<ToolsStore['dispatch']>();
export const useToolsSelector = useSelector.withTypes<ReturnType<ToolsStore['getState']>>();
