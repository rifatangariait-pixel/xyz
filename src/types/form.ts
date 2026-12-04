export type ProjectTypeKey =
  | 'cattle'
  | 'poultry'
  | 'fish'
  | 'agri'
  | 'food'
  | 'eng'
  | 'tailor'
  | 'shop'
  | 'it'
  | 'other';

export type BusinessStatus = 'নতুন' | 'চালু';
export type PdfFormat = 'official' | 'clean';

export interface AppConfig {
  price: string;
  bkash: string;
  dl_limit: number;
  deadline: string;
  whatsapp: string;
  notice: string;
}

export type PaymentStatusType = 'none' | 'approved' | 'done';

export interface PaymentRecord {
  phone: string;
  trx: string;
  sender: string;
  left: number;
  status: 'approved' | 'done';
  updatedAt: string;
}

export interface PaymentStatusInfo {
  status: PaymentStatusType;
  phone: string;
  left: number;
  trx?: string;
}

export type SubmissionApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UnlockedFormLink {
  token: string;
  phone: string;
  trx: string;
  status: SubmissionApprovalStatus;
  downloadPath: string;
  downloadCount: number;
  createdAt: string;
}

export interface AdminSubmissionSummary {
  token: string;
  phone: string;
  trx: string;
  sender: string;
  applicantName: string;
  projectType: string;
  pct: number;
  status: SubmissionApprovalStatus;
  downloadCount: number;
  downloadPath: string;
  createdAt: string;
  updatedAt: string;
}

export type FormValue = string | number | boolean | undefined;

export interface FormState {
  [key: string]: FormValue;
  _type?: ProjectTypeKey;
  _step?: number;
  _fmt?: PdfFormat;
  has_biz?: BusinessStatus;
  sign_date?: string;
}

export type QuestionType =
  | 'raw'
  | 'text'
  | 'area'
  | 'name'
  | 'dob'
  | 'radio'
  | 'g2'
  | 'addr'
  | 'period'
  | 'emp'
  | 'kinds'
  | 'costs'
  | 'comp';

export interface QuestionDef {
  no: string;
  l: string;
  s?: string;
  t: QuestionType;
  k?: string;
  kp?: string;
  num?: number;
  em?: number;
  tel?: number;
  wc?: number;
  o?: string[];
  det?: string;
  on?: string;
  detText?: number;
  ks?: [string, string][];
  when?: 'married';
  same?: number;
  tip?: string;
}

export interface ProjectTypeDef {
  key: ProjectTypeKey;
  ic: string;
  n: string;
  short: string;
  what: string;
  biz: string;
  kind: string[];
  verb?: string;
  prod: string;
  desc: string;
  buy: string;
  imp: string;
  raw: string;
  price: string;
  mkt?: string;
  sales: number;
  cost: [string, number][];
  equip: string;
  fa1: number;
  rawfd: string;
  fa2: number;
  risk: string;
  solve: string;
  cname: string;
  adv: string;
  emp: [number, number];
  train: string;
  org: string;
}

export interface StepConfig {
  k: string;
  t: string;
  d: string;
}

export interface StepCount {
  t: number;
  f: number;
}

export interface AgeResult {
  y: number;
  m: number;
  d: number;
  ok: boolean;
  txt: string;
}

export interface FinanceAlert {
  level: 'o' | 'w' | 'i';
  text: string;
}

export interface FinanceSummary {
  breakdownSum: number;
  hasAnyBreakdown: boolean;
  total: number;
  own: number;
  req: number;
  alerts: FinanceAlert[];
}
