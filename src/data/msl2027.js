/* Pure static MSL 2027 tournament groups & fixtures */

export const MSL_2027_GROUPS = {
      A: [{ slot: 'A1', name: 'Intercity' }, { slot: 'A2', name: 'Cosmic' }, { slot: 'A3', name: 'Cobra' }],
      B: [{ slot: 'B1', name: 'Zenyx' }, { slot: 'B2', name: 'Mariners' }, { slot: 'B3', name: 'Unemployed' }],
      C: [{ slot: 'C1', name: 'Benzo', isBenzo: true }, { slot: 'C2', name: 'Monks' }, { slot: 'C3', name: 'Jager' }],
      D: [{ slot: 'D1', name: 'Drakes' }, { slot: 'D2', name: 'Blitz' }, { slot: 'D3', name: 'Timber' }],
    };

export const MSL_2027_FIXTURES = [
      { id: 1,  group: 'A', s1: 'A1', s2: 'A2', t1: 'Intercity', t2: 'Cosmic' },
      { id: 2,  group: 'B', s1: 'B1', s2: 'B2', t1: 'Zenyx',     t2: 'Mariners' },
      { id: 3,  group: 'C', s1: 'C1', s2: 'C2', t1: 'Benzo',     t2: 'Monks', isBenzo: true },
      { id: 4,  group: 'D', s1: 'D1', s2: 'D2', t1: 'Drakes',    t2: 'Blitz' },
      { id: 5,  group: 'A', s1: 'A2', s2: 'A3', t1: 'Cosmic',    t2: 'Cobra' },
      { id: 6,  group: 'B', s1: 'B2', s2: 'B3', t1: 'Mariners',  t2: 'Unemployed' },
      { id: 7,  group: 'C', s1: 'C2', s2: 'C3', t1: 'Monks',     t2: 'Jager' },
      { id: 8,  group: 'D', s1: 'D2', s2: 'D3', t1: 'Blitz',     t2: 'Timber' },
      { id: 9,  group: 'A', s1: 'A1', s2: 'A3', t1: 'Intercity', t2: 'Cobra' },
      { id: 10, group: 'B', s1: 'B1', s2: 'B3', t1: 'Zenyx',     t2: 'Unemployed' },
      { id: 11, group: 'C', s1: 'C1', s2: 'C3', t1: 'Benzo',     t2: 'Jager', isBenzo: true },
      { id: 12, group: 'D', s1: 'D1', s2: 'D3', t1: 'Drakes',    t2: 'Timber' },
    ];
