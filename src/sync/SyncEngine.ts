// src/sync/SyncEngine.ts
const EPOCH = '1970-01-01T00:00:00Z';

export interface SyncEngineConfig {
  apiUrl: string;
  apiKey: string;
  appId: string;
  getLastSync: (table: string) => Promise<string | null>;
  setLastSync: (table: string, timestamp: string) => Promise<void>;
}

export interface TablePushConfig {
  table: string;
  getChangedRows: (since: string) => Promise<Record<string, unknown>[]>;
  transformRow?: (row: Record<string, unknown>) => Record<string, unknown>;
}

export class SyncEngine {
  private config: SyncEngineConfig;
  private tables = new Map<string, TablePushConfig>();

  constructor(config: SyncEngineConfig) {
    this.config = config;
  }

  registerTable(tableConfig: TablePushConfig): void {
    this.tables.set(tableConfig.table, tableConfig);
  }

  async syncTable(table: string): Promise<void> {
    const tableConfig = this.tables.get(table);
    if (!tableConfig) {
      throw new Error(`Table "${table}" is not registered`);
    }

    const lastSync = await this.config.getLastSync(table) ?? EPOCH;
    const rows = await tableConfig.getChangedRows(lastSync);

    if (rows.length === 0) return;

    const records = tableConfig.transformRow
      ? rows.map((row) => tableConfig.transformRow!(row))
      : rows;

    const response = await fetch(`${this.config.apiUrl}/v1/${table}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.config.apiKey,
      },
      body: JSON.stringify({
        app_id: this.config.appId,
        records,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      console.warn(`[sync] Failed to push ${table}: ${response.status}`, errorBody);
      return;
    }

    const maxUpdatedAt = rows.reduce((max, row) => {
      const val = row.updated_at as string;
      return val > max ? val : max;
    }, '');

    if (maxUpdatedAt) {
      await this.config.setLastSync(table, maxUpdatedAt);
    }
  }

  async syncAll(): Promise<void> {
    for (const table of this.tables.keys()) {
      try {
        await this.syncTable(table);
      } catch (err) {
        console.warn(`[sync] Error syncing ${table}:`, err);
      }
    }
  }
}
