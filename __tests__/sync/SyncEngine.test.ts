// __tests__/sync/SyncEngine.test.ts
import { SyncEngine, type SyncEngineConfig, type TablePushConfig } from '../../src/sync';

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

function createEngine(overrides?: Partial<SyncEngineConfig>): SyncEngine {
  return new SyncEngine({
    apiUrl: 'https://api.example.com',
    apiKey: 'test-key',
    appId: 'test-app',
    getLastSync: jest.fn().mockResolvedValue(null),
    setLastSync: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  });
}

function createTableConfig(overrides?: Partial<TablePushConfig>): TablePushConfig {
  return {
    table: 'body_weights',
    getChangedRows: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
}

beforeEach(() => {
  mockFetch.mockReset();
});

describe('SyncEngine', () => {
  describe('registerTable', () => {
    it('registers a table for syncing', () => {
      const engine = createEngine();
      engine.registerTable(createTableConfig());
      // No error thrown = success
    });
  });

  describe('syncTable', () => {
    it('skips push when no changed rows', async () => {
      const engine = createEngine();
      engine.registerTable(createTableConfig({
        getChangedRows: jest.fn().mockResolvedValue([]),
      }));

      await engine.syncTable('body_weights');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('pushes changed rows to the API', async () => {
      const setLastSync = jest.fn().mockResolvedValue(undefined);
      const engine = createEngine({ setLastSync });

      const rows = [
        { id: '1', date: '2026-03-30', weight: 185.5, updated_at: '2026-03-30T08:00:00Z' },
        { id: '2', date: '2026-03-29', weight: 186.0, updated_at: '2026-03-29T08:00:00Z' },
      ];

      engine.registerTable(createTableConfig({
        getChangedRows: jest.fn().mockResolvedValue(rows),
      }));

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ synced: 2, errors: 0 }),
      });

      await engine.syncTable('body_weights');

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/v1/body_weights',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': 'test-key',
          },
          body: JSON.stringify({
            app_id: 'test-app',
            records: rows,
          }),
        },
      );
    });

    it('updates last sync timestamp to max updated_at on success', async () => {
      const setLastSync = jest.fn().mockResolvedValue(undefined);
      const engine = createEngine({ setLastSync });

      const rows = [
        { id: '1', updated_at: '2026-03-29T08:00:00Z' },
        { id: '2', updated_at: '2026-03-30T08:00:00Z' },
        { id: '3', updated_at: '2026-03-28T08:00:00Z' },
      ];

      engine.registerTable(createTableConfig({
        getChangedRows: jest.fn().mockResolvedValue(rows),
      }));

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ synced: 3, errors: 0 }),
      });

      await engine.syncTable('body_weights');

      expect(setLastSync).toHaveBeenCalledWith('body_weights', '2026-03-30T08:00:00Z');
    });

    it('does not update last sync timestamp on API failure', async () => {
      const setLastSync = jest.fn().mockResolvedValue(undefined);
      const engine = createEngine({ setLastSync });

      engine.registerTable(createTableConfig({
        getChangedRows: jest.fn().mockResolvedValue([
          { id: '1', updated_at: '2026-03-30T08:00:00Z' },
        ]),
      }));

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Database error' }),
      });

      await engine.syncTable('body_weights');

      expect(setLastSync).not.toHaveBeenCalled();
    });

    it('passes last sync timestamp to getChangedRows', async () => {
      const getLastSync = jest.fn().mockResolvedValue('2026-03-29T00:00:00Z');
      const getChangedRows = jest.fn().mockResolvedValue([]);
      const engine = createEngine({ getLastSync });

      engine.registerTable(createTableConfig({ getChangedRows }));

      await engine.syncTable('body_weights');

      expect(getLastSync).toHaveBeenCalledWith('body_weights');
      expect(getChangedRows).toHaveBeenCalledWith('2026-03-29T00:00:00Z');
    });

    it('uses epoch when no last sync timestamp exists', async () => {
      const getLastSync = jest.fn().mockResolvedValue(null);
      const getChangedRows = jest.fn().mockResolvedValue([]);
      const engine = createEngine({ getLastSync });

      engine.registerTable(createTableConfig({ getChangedRows }));

      await engine.syncTable('body_weights');

      expect(getChangedRows).toHaveBeenCalledWith('1970-01-01T00:00:00Z');
    });

    it('applies transformRow when provided', async () => {
      const engine = createEngine();

      const rows = [
        { id: 1, date: '2026-03-30', weight: 185.5, updated_at: '2026-03-30T08:00:00Z' },
      ];

      engine.registerTable(createTableConfig({
        getChangedRows: jest.fn().mockResolvedValue(rows),
        transformRow: (row) => ({
          ...row,
          id: `weight-${row.date}`,
        }),
      }));

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ synced: 1, errors: 0 }),
      });

      await engine.syncTable('body_weights');

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.records[0].id).toBe('weight-2026-03-30');
    });

    it('throws for unregistered table', async () => {
      const engine = createEngine();

      await expect(engine.syncTable('unknown_table')).rejects.toThrow(
        'Table "unknown_table" is not registered',
      );
    });
  });

  describe('syncAll', () => {
    it('syncs all registered tables', async () => {
      const engine = createEngine();

      const getChangedRows1 = jest.fn().mockResolvedValue([]);
      const getChangedRows2 = jest.fn().mockResolvedValue([]);

      engine.registerTable({ table: 'body_weights', getChangedRows: getChangedRows1 });
      engine.registerTable({ table: 'body_comp_scans', getChangedRows: getChangedRows2 });

      await engine.syncAll();

      expect(getChangedRows1).toHaveBeenCalled();
      expect(getChangedRows2).toHaveBeenCalled();
    });

    it('continues syncing other tables when one fails', async () => {
      const engine = createEngine();

      const getChangedRows1 = jest.fn().mockRejectedValue(new Error('DB error'));
      const getChangedRows2 = jest.fn().mockResolvedValue([]);

      engine.registerTable({ table: 'body_weights', getChangedRows: getChangedRows1 });
      engine.registerTable({ table: 'body_comp_scans', getChangedRows: getChangedRows2 });

      // Should not throw
      await engine.syncAll();

      expect(getChangedRows2).toHaveBeenCalled();
    });
  });
});
