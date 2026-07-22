// __tests__/api/tables.test.ts
import {
  ALLOWED_TABLES,
  isAllowedTable,
  validateRecords,
  sanitizeRecord,
  type TableName,
} from '../../src/api';

describe('API Tables', () => {
  describe('ALLOWED_TABLES', () => {
    it('defines all expected tables', () => {
      const tables = Object.keys(ALLOWED_TABLES);
      expect(tables).toContain('sessions');
      expect(tables).toContain('set_logs');
      expect(tables).toContain('exercises');
      expect(tables).toContain('programs');
      expect(tables).toContain('run_logs');
      expect(tables).toContain('exercise_notes');
      expect(tables).toContain('personal_records');
      expect(tables).toContain('session_protocols');
      expect(tables).toContain('daily_health');
      expect(tables).toContain('body_weights');
      expect(tables).toContain('body_comp_scans');
      // 12 = 11 original + weight_adjustments (contracts/sync.json)
      expect(tables).toHaveLength(12);
    });

    it('each table has columns and required arrays', () => {
      for (const [name, config] of Object.entries(ALLOWED_TABLES)) {
        expect(config.columns).toBeInstanceOf(Array);
        expect(config.required).toBeInstanceOf(Array);
        expect(config.columns.length).toBeGreaterThan(0);
        expect(config.required.length).toBeGreaterThan(0);
        for (const req of config.required) {
          expect(config.columns).toContain(req);
        }
      }
    });
  });

  describe('isAllowedTable', () => {
    it('returns true for valid tables', () => {
      expect(isAllowedTable('sessions')).toBe(true);
      expect(isAllowedTable('body_weights')).toBe(true);
    });

    it('returns false for unknown tables', () => {
      expect(isAllowedTable('users')).toBe(false);
      expect(isAllowedTable('')).toBe(false);
      expect(isAllowedTable('drop_table')).toBe(false);
    });
  });

  describe('validateRecords', () => {
    it('passes when all required columns present', () => {
      const result = validateRecords('sessions', [
        { id: '1', date: '2026-03-30', updated_at: '2026-03-30T00:00:00Z' },
      ]);
      expect(result).toEqual({ valid: true });
    });

    it('fails when required column is missing', () => {
      const result = validateRecords('sessions', [
        { id: '1', updated_at: '2026-03-30T00:00:00Z' },
      ]);
      expect(result).toEqual({
        valid: false,
        error: 'Missing required column: date in records[0]',
      });
    });

    it('fails when required column is null', () => {
      const result = validateRecords('sessions', [
        { id: '1', date: null, updated_at: '2026-03-30T00:00:00Z' },
      ]);
      expect(result).toEqual({
        valid: false,
        error: 'Missing required column: date in records[0]',
      });
    });

    it('reports correct index for invalid record', () => {
      const result = validateRecords('sessions', [
        { id: '1', date: '2026-03-30', updated_at: '2026-03-30T00:00:00Z' },
        { id: '2', updated_at: '2026-03-30T00:00:00Z' },
      ]);
      expect(result).toEqual({
        valid: false,
        error: 'Missing required column: date in records[1]',
      });
    });
  });

  describe('sanitizeRecord', () => {
    it('strips unknown columns', () => {
      const result = sanitizeRecord('body_weights', {
        id: '1',
        date: '2026-03-30',
        weight: 185.5,
        unit: 'lbs',
        updated_at: '2026-03-30T00:00:00Z',
        is_sample: 0,
        extra_junk: 'should be stripped',
      });
      expect(result).toEqual({
        id: '1',
        date: '2026-03-30',
        weight: 185.5,
        unit: 'lbs',
        updated_at: '2026-03-30T00:00:00Z',
      });
      expect(result).not.toHaveProperty('is_sample');
      expect(result).not.toHaveProperty('extra_junk');
    });

    it('omits allowed columns not present in input', () => {
      const result = sanitizeRecord('body_weights', {
        id: '1',
        date: '2026-03-30',
        weight: 185.5,
        updated_at: '2026-03-30T00:00:00Z',
      });
      expect(result).not.toHaveProperty('unit');
    });
  });
});
