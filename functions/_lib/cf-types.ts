export interface D1Meta {
  changes?: number;
  last_row_id?: number;
  duration?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface CloudflareEnv {
  ASSETS?: { fetch: (input: Request | string) => Promise<Response> };
  DB?: D1Database;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
  UDYOG_PRICE?: string;
  UDYOG_BKASH?: string;
  UDYOG_WHATSAPP?: string;
  UDYOG_DEADLINE?: string;
  UDYOG_NOTICE?: string;
}

export interface PagesContext {
  request: Request;
  env: CloudflareEnv;
  params?: Record<string, string | string[]>;
}
