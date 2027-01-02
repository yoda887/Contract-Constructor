import { describe, expect, it } from 'vitest';
import { parseRoute } from './useAppRoute';

describe('parseRoute', () => {
  it('opens the constructor by default and the questionnaire by its address', () => {
    expect(parseRoute('')).toEqual({ part: 'constructor' });
    expect(parseRoute('#/')).toEqual({ part: 'constructor' });
    expect(parseRoute('#/anketa')).toEqual({ part: 'questionnaire', templateId: undefined });
    expect(parseRoute('#/anketa/tpl-%D0%B0')).toEqual({ part: 'questionnaire', templateId: 'tpl-а' });
    expect(parseRoute('#/anketa/%')).toEqual({ part: 'questionnaire', templateId: '%' });
  });
});
