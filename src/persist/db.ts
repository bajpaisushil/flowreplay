import Dexie, { type Table } from 'dexie';
import type { Doc } from '@/types';

/** One stored document. The light fields are duplicated next to `doc` so lists never need to touch the heavy payload. */
export interface DocRow {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  boardCount: number;
  doc: Doc;
}

export type FlowReplayDB = Dexie & { docs: Table<DocRow, string> };

// Dexie opens lazily on the first query, so constructing it never throws — even where IndexedDB is unavailable.
export const db = new Dexie('flowreplay') as FlowReplayDB;
db.version(1).stores({ docs: 'id, updatedAt' });
