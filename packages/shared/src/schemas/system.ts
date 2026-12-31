export type ServiceState = 'up' | 'down' | 'off';

export interface SystemStatusDto {
  checkedAt: string;
  api: { uptimeSeconds: number; memoryBytes: number; node: string };
  database: {
    state: ServiceState;
    latencyMs: number | null;
    sizeBytes: number | null;
    connections: number | null;
    maxConnections: number | null;
    version: string | null;
  };
  video: { state: ServiceState; latencyMs: number | null };
  /** Null when this installation has no backup service. */
  backup: {
    ok: boolean;
    checkedAt: string;
    lastAt: string | null;
    bytes: number;
    kept: number;
    freeBytes: number;
  } | null;
}
