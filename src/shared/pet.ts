import type { MonitorState } from './types';

export const PET_IPC = {
  MOVE_BY: 'pet:moveBy',
  HIDE: 'pet:hide',
  OPEN_MAIN: 'pet:openMain',
  TOGGLE: 'pet:toggle',
} as const;

export interface PetApi {
  list(): Promise<MonitorState[]>;
  onChange(callback: (states: MonitorState[]) => void): () => void;
  moveBy(dx: number, dy: number): void;
  hide(): void;
  openMain(): void;
}

declare global {
  interface Window {
    petApi: PetApi;
  }
}
