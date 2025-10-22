export interface AuditRecord {
  event: 'session' | 'step-up' | 'tool-access-denied';
  handoffId?: string;
  nullifierHash?: string;
  timestamp: string;
  details?: Record<string, unknown>;
}

export class AuditLogger {
  private records: AuditRecord[] = [];

  log(record: AuditRecord): void {
    this.records.push(record);
    const output = JSON.stringify(record);
    // eslint-disable-next-line no-console
    console.log(`[audit] ${output}`);
  }

  getRecords(): AuditRecord[] {
    return [...this.records];
  }
}
