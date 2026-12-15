import type { TableAction } from '../api/pokerApi';

export type WorldCommand = Exclude<TableAction, 'host'> | 'room' | 'players' | 'santa-hat';
