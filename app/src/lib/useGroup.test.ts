import { describe, expect, it } from 'vitest';
import { coachGroup } from './useGroup';

describe('coachGroup', () => {
  it('ger tränarens egen grupp', () => {
    expect(coachGroup({ isCoach: true, allGroups: false, myGroups: ['U12'] })).toBe('U12');
  });
  it('tar den yngsta av flera egna grupper, oavsett ordning', () => {
    expect(coachGroup({ isCoach: true, allGroups: false, myGroups: ['U16', 'U12'] })).toBe('U12');
  });
  it('ingen egen grupp: åkare, admin med alla grupper, tränare utan grupper', () => {
    expect(coachGroup({ isCoach: false, allGroups: false, myGroups: [] })).toBeNull();
    expect(coachGroup({ isCoach: true, allGroups: true, myGroups: ['U8', 'U10'] })).toBeNull();
    expect(coachGroup({ isCoach: true, allGroups: false, myGroups: [] })).toBeNull();
  });
});
