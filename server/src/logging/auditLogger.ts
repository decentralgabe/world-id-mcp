export type AuditEvent =
  | 'session'
  | 'step-up'
  | 'tool-access-denied'
  | 'tool-invocation'
  | 'step-up-required';

export interface AuditRecord {
  event: AuditEvent;
  handoffId?: string;
  nullifierHash?: string;
  sessionId?: string;
  policy?: {
    id: string;
    version: string;
  };
  toolId?: string;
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
