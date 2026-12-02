import { describe, expect, it } from 'vitest';

import {
  MAX_RECENTS,
  addRecent,
  clearSaved,
  emptyState,
  parseState,
  removeRecent,
  saveAs,
} from '@/lib/savedPlaces';

describe('saved places', () => {
  it('starts empty and survives missing or broken storage', () => {
    expect(parseState(null)).toEqual(emptyState());
    expect(parseState('not json')).toEqual(emptyState());
    expect(parseState('42')).toEqual(emptyState());
    expect(parseState('null')).toEqual(emptyState());
  });

  it('drops anything that is not a place ID', () => {
    const state = parseState(
      JSON.stringify({
        recents: ['ChIJvalid_id-1', 'bad id!', 7, '<script>', 'ChIJvalid_id-1'],
        saved: { home: 'ChIJhome_id', work: 'x', other: 'ChIJother_id' },
      }),
    );
    expect(state.recents).toEqual(['ChIJvalid_id-1']);
    expect(state.saved).toEqual({ home: 'ChIJhome_id' });
  });

  it('keeps the newest recents first without duplicates and within the cap', () => {
    let state = emptyState();
    for (let index = 0; index < MAX_RECENTS + 3; index += 1) {
      state = addRecent(state, `place-id-${index}`);
    }
    expect(state.recents).toHaveLength(MAX_RECENTS);
    expect(state.recents[0]).toBe(`place-id-${MAX_RECENTS + 2}`);

    const again = addRecent(state, state.recents[2]);
    expect(again.recents[0]).toBe(state.recents[2]);
    expect(new Set(again.recents).size).toBe(again.recents.length);
  });

  it('rejects an invalid ID without changing state', () => {
    const state = addRecent(emptyState(), 'ok-place-id');
    expect(addRecent(state, '../etc')).toBe(state);
    expect(saveAs(state, 'home', 'bad id')).toBe(state);
  });

  it('removes recents and saves or clears Home and Work independently', () => {
    let state = addRecent(addRecent(emptyState(), 'place-aaa'), 'place-bbb');
    state = removeRecent(state, 'place-aaa');
    expect(state.recents).toEqual(['place-bbb']);

    state = saveAs(state, 'home', 'place-home');
    state = saveAs(state, 'work', 'place-work');
    expect(state.saved).toEqual({ home: 'place-home', work: 'place-work' });
    state = clearSaved(state, 'home');
    expect(state.saved).toEqual({ work: 'place-work' });
  });
});
