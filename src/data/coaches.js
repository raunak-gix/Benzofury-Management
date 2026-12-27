/* Pure static coaching staff & match phase definitions */

export const DEFAULT_PHASE_FORMATIONS = {
      attacking: '3-2-1-4',
      normal: '3-2-3-1-1',
      defensive: '5-2-2-1',
    };

export const PHASE_LABELS = {
      attacking: 'Attacking (Ball on Us)',
      normal: 'Normal (Kickoff)',
      defensive: 'Defensive (Opponent Ball)',
    };

export const DEFAULT_COACHES_LIST = [
      { id: 'coach-raunak',    name: 'Raunak Das',    role: 'Goalkeeping Coach', notes: '' },
      { id: 'coach-auvik',     name: 'Auvik Das',     role: 'Scouting Coach',    notes: '' },
      { id: 'coach-tapobrata', name: 'Tapobrata Roy', role: 'Attacking Coach',   notes: '' },
      { id: 'coach-dhiman',    name: 'Dhiman Dey',    role: 'Tactical Coach',    notes: '' },
      { id: 'coach-aftab',     name: 'Aftab Hussain', role: 'Defensive Coach',   notes: '' },
    ];
