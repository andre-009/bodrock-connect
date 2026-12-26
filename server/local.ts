import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { initialProfile, initialSettings, type Lead, type Profile, type Settings } from '../src/model.ts';

type State = { profile: Profile; settings: Settings; leads: Lead[]; rate: Record<string, { hits: number; expires: number }> };
const fixture: Lead[] = [
  { id: 'a0311423-bb10-4167-8c8c-6f6980997e41', name: 'Jamie Example', company: 'Example Studio', email: 'jamie@example.test', phone: '', interest: 'AI Automation', status: 'new', created_at: '2026-12-26T09:00:00.000Z', consent: initialProfile.consent },
  { id: 'f4079dca-eba2-4ddb-b07e-b382087582f3', name: 'Morgan Sample', company: 'Sample Works', email: 'morgan@example.test', phone: '', interest: 'Web Applications', status: 'followed-up', created_at: '2026-12-25T15:30:00.000Z', consent: initialProfile.consent },
];

export function localFile(path: string) {
  function read(): State {
    try { return JSON.parse(readFileSync(path, 'utf8')); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return { profile: { ...initialProfile, formEnabled: true }, settings: initialSettings, leads: fixture, rate: {} };
    }
  }
  function change<T>(update: (state: State) => T) {
    const state = read();
    const result = update(state);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const temp = path + '.' + randomUUID();
    writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    renameSync(temp, path);
    return result;
  }
  return { read, change };
}
