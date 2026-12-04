import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  ADDR,
  ATT,
  DECL,
  FIN_ROWS,
  KINDS,
  P1,
  P2,
  P3,
  P5,
  bn,
  bnDate,
  calcAge,
  money,
  num,
} from '../data/udyogData';
import type { AppConfig, FormState, QuestionDef } from '../types/form';
import { usePdfFonts } from './fontLoader';

export const CLEAN_W = 794;
export const CLEAN_H = 1123;
const CH = CLEAN_H - 40 - 58;

const esc = (s: unknown): string =>
  String(s == null ? '' : s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c
  );

const CSS = `
@font-face{font-family:UDLatin;src:url(/fonts/tinos-400.woff2) format("woff2");font-weight:400;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212}
@font-face{font-family:UDLatin;src:url(/fonts/tinos-700.woff2) format("woff2");font-weight:700;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212}
#udpdf-host{position:fixed;left:-30000px;top:0;width:${CLEAN_W}px;z-index:-1}
.pg{width:${CLEAN_W}px;height:${CLEAN_H}px;background:#fff;color:#111;font-family:UDLatin,Nikosh,"Noto Sans Bengali","Hind Siliguri",serif;font-size:15.5px;font-weight:400;line-height:1.42;position:relative;overflow:hidden;padding:40px 44px 58px;box-sizing:border-box;-webkit-user-select:none;user-select:none}
.pg *{box-sizing:border-box}
.pg .ft{position:absolute;left:44px;right:44px;bottom:20px;border-top:1px solid #777;padding-top:5px;font-size:12.5px;color:#333;display:flex;justify-content:space-between;gap:10px}
.pg .ft .id{color:#999;font-size:11px}
.pg .hd{text-align:center;margin-bottom:8px}
.pg .t1{font-size:28px;font-weight:700;color:#0b3d1f;letter-spacing:.3px}
.pg .t2{font-size:17px;font-weight:700}
.pg .t3{font-size:15px}
.pg .t4{display:inline-block;margin-top:8px;font-size:19px;font-weight:700;border:1.5px solid #111;padding:2px 26px;border-radius:4px}
.pg .t5{font-size:13.5px;margin-top:4px}
.pg .top2{display:grid;grid-template-columns:1fr 150px;gap:14px;margin:8px 0 6px}
.pg .bank{border:1px solid #333;padding:6px 10px}
.pg .bank .bt{text-align:center;font-weight:700;border-bottom:1px solid #333;margin:-6px -10px 6px;padding:3px;background:#f1f1f1}
.pg .bl{display:flex;gap:6px;font-size:14px;line-height:1.9}
.pg .bl i{flex:1;border-bottom:1px dotted #777;margin-bottom:6px}
.pg .photo{border:1.5px dashed #333;height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-size:14.5px;font-weight:700;color:#333}
.pg .photo small{font-weight:400;font-size:12px;color:#666;margin-top:6px}
.pg .xph{display:block;color:#0b3d1f;border:1px solid #222;background:#e3ece5;font-weight:700;text-align:center;padding:5px 8px;font-size:16.5px;margin-top:12px}
.pg .ct>.blk:first-child .xph{margin-top:0}
.pg .r{display:grid;grid-template-columns:42px 245px 1fr;border:1px solid #222;border-top:none;min-height:36px}
.pg .ct>.blk:first-child>.r{border-top:1px solid #222}
.pg .r>div{padding:5px 7px}
.pg .r .n{border-right:1px solid #222;text-align:center;font-weight:700}
.pg .r .l{border-right:1px solid #222;font-weight:700;font-size:15px}
.pg .r .l small{display:block;font-weight:400;font-size:12.5px;color:#333}
.pg .r .v{white-space:pre-wrap;word-break:break-word;font-weight:400}
.pg .r.rw{grid-template-columns:42px 1fr}
.pg .r.na{grid-template-columns:1fr;text-align:center;color:#444;font-style:italic}
.pg .sl{color:#444;font-size:13px}
.pg table{width:100%;border-collapse:collapse}
.pg td,.pg th{border:1px solid #555;padding:3px 6px;vertical-align:top;font-size:14.5px}
.pg th{background:#f3f3f3;font-weight:700;font-size:13.5px;text-align:center}
.pg td.a{text-align:right;white-space:nowrap}
.pg .bx{display:inline-block;width:13px;height:13px;border:1.4px solid #111;margin:0 4px -1px 0;vertical-align:baseline}
.pg .bx.on{background:#111;box-shadow:inset 0 0 0 2px #fff}
.pg .opt{margin-right:16px;white-space:nowrap}
.pg .blank{display:inline-block;min-width:90px;border-bottom:1px dotted #777}
.pg .box{border:1px solid #222;padding:8px 10px;margin-top:12px}
.pg .decl{padding:0;text-align:justify;font-size:14.5px;white-space:pre-line}
.pg .sign{display:flex;justify-content:space-between;align-items:flex-end;margin-top:34px;gap:20px}
.pg .sign .s{border-top:1px solid #111;padding-top:3px;min-width:270px;text-align:center}
.pg .wm{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-around;align-items:center;pointer-events:none;z-index:5;overflow:hidden}
.pg .wm span{font-family:"Hind Siliguri","Noto Sans Bengali",sans-serif;font-size:21px;font-weight:700;color:rgba(184,13,87,.16);transform:rotate(-28deg);white-space:nowrap}
`;

function ensureStyle(): void {
  if (!document.getElementById('udpdf-css')) {
    const s = document.createElement('style');
    s.id = 'udpdf-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
}

interface Block {
  h: string;
  keep?: number;
}

function buildBlocks(st: FormState, cfg: AppConfig): Block[] {
  const v = (k: string) => esc(String(st[k] == null ? '' : st[k]).trim());
  const B: Block[] = [];
  const add = (h: string, keep?: number) => B.push({ h: `<div class="blk">${h}</div>`, keep });
  const box = (on: boolean, l: string) =>
    `<span class="opt"><span class="bx${on ? ' on' : ''}"></span>${l}</span>`;
  const row = (q: QuestionDef, val: string) =>
    `<div class="r"><div class="n">${q.no}</div><div class="l">${q.l}${q.s ? `<small>${q.s}</small>` : ''}</div><div class="v">${val}</div></div>`;
  const head = (t: string) => add(`<div class="xph">${t}</div>`, 1);
  const bl = (x: string, w?: number) =>
    x || `<span class="blank" style="min-width:${w || 90}px"></span>`;

  function val(q: QuestionDef): string {
    switch (q.t) {
      case 'text':
      case 'area':
        return v(q.k!);
      case 'name':
        return `<span class="sl">বাংলায়:</span> ${v('name_bn')}\n<span class="sl">In English (Block Letters):</span> ${v('name_en').toUpperCase()}`;
      case 'dob': {
        const dobStr = typeof st.dob === 'string' ? st.dob : '';
        const a = calcAge(dobStr, cfg.deadline);
        const d = dobStr ? bn(dobStr.split('-').reverse().join('/')) : '';
        return `<span class="sl">জন্ম তারিখ:</span> ${bl(d, 120)}\n<span class="sl">আবেদনের শেষ তারিখে (${bnDate(cfg.deadline)}) বয়স:</span> ${bl(a ? a.txt : '', 150)}`;
      }
      case 'radio': {
        const opts = (q.o || ['হ্যাঁ', 'না']).map((o) => box(st[q.k!] === o, o)).join('');
        const det =
          q.det && st[q.k!] === q.on && v(q.det)
            ? `\n<span class="sl">${q.detText ? 'ধরন' : 'বিবরণ'}:</span> ${v(q.det)}`
            : '';
        return opts + det;
      }
      case 'g2': {
        if (q.when === 'married' && st.marital && st.marital !== 'বিবাহিত') {
          return '<span class="sl">প্রযোজ্য নয়</span>';
        }
        return (q.ks || []).map(([k, l]) => `<span class="sl">${l}:</span> ${v(k)}`).join('\n');
      }
      case 'period':
        return `<table><tr><th>মাসিক</th><th>ত্রৈমাসিক</th><th>বার্ষিক</th></tr><tr>${['m', 'q', 'a']
          .map((x) => `<td class="a">${v(q.k + '_' + x)}${v(q.k + '_' + x) ? ' টাকা' : ''}&nbsp;</td>`)
          .join('')}</tr></table>`;
      case 'emp':
        return `মোট ${bl(v(q.k + 't'), 50)} জন, তন্মধ্যে নারী ${bl(v(q.k + 'f'), 50)} জন`;
      case 'kinds': {
        const kp = q.kp || '';
        return (
          KINDS.map((l, i) => box(st[kp + (i + 1)] === true, l)).join('') +
          (v(q.k!) ? '\n' + v(q.k!) : '')
        );
      }
      case 'costs': {
        let r = '';
        let tot = 0;
        for (let i = 1; i <= 7; i++) {
          if (v('c_l' + i) || v('c_a' + i)) {
            r += `<tr><td>${v('c_l' + i)}</td><td class="a">${v('c_a' + i)}</td></tr>`;
            tot += num(st['c_a' + i]);
          }
        }
        if (!r) r = '<tr><td>&nbsp;</td><td></td></tr>'.repeat(4);
        return `<table><tr><th>খাত</th><th style="width:130px">টাকা</th></tr>${r}<tr><th style="text-align:right">মোট মাসিক খরচ</th><td class="a"><b>${tot ? money(tot) : ''}</b></td></tr></table>`;
      }
      case 'comp': {
        const kp = q.kp || '';
        let r = '';
        for (let i = 1; i <= 3; i++) {
          r += `<tr><td style="width:24px;text-align:center">${bn(i)}</td><td>${v(kp + i + '_n')}</td><td>${v(kp + i + '_l')}</td><td>${v(kp + i + '_x')}</td></tr>`;
        }
        return `<table><tr><th></th><th>প্রতিযোগী প্রতিষ্ঠান</th><th>অবস্থান</th><th>তুলনা/পার্থক্য</th></tr>${r}</table>${v(q.k!) ? `<div style="margin-top:4px">${v(q.k!)}</div>` : ''}`;
      }
      default:
        return '';
    }
  }

  const addr = (q: QuestionDef) =>
    `<div class="r rw"><div class="n">${q.no}</div><div class="v" style="padding:5px 7px"><b>${q.l}</b> ${q.s || ''}<table style="margin-top:4px"><tr>${ADDR.map((a) => `<th>${a}</th>`).join('')}</tr><tr>${[1, 2, 3, 4, 5, 6].map((i) => `<td style="height:30px">${v(q.k! + i)}</td>`).join('')}</tr></table></div></div>`;

  const rows = (list: QuestionDef[]) =>
    list.forEach((q) => add(q.t === 'addr' ? addr(q) : row(q, val(q))));

  // Page 1 header
  add(
    `<div class="hd"><div class="t1">উদ্যোগ (UDYOG)</div><div class="t2">উপজেলাভিত্তিক তরুণ উদ্যোক্তা অনুসন্ধান, চিহ্নিতকরণ ও অর্থায়ন কর্মসূচি</div><div class="t3">এসএমই এন্ড স্পেশাল প্রোগ্রামস্ ডিপার্টমেন্ট, বাংলাদেশ ব্যাংক।</div><div class="t4">আবেদন ফরম</div><div class="t5">(আবেদন জমাদানের সর্বশেষ তারিখ: ${bnDate(cfg.deadline)})</div></div>
    <div class="top2"><div class="bank"><div class="bt">ব্যাংক শাখায় ব্যবহারের জন্য</div>${['ট্র্যাকিং নম্বর', 'আবেদন গ্রহণকারী ব্যাংক ও শাখা', 'গ্রহণের তারিখ', 'জেলা', 'উপজেলা', 'শাখা ব্যবস্থাপকের নাম', 'স্বাক্ষর ও সীল'].map((l) => `<div class="bl"><span>${l}:</span><i></i></div>`).join('')}</div>
    <div class="photo">পাসপোর্ট সাইজ ছবি<br>(২ কপি)<small>এখানে আঠা দিয়ে লাগান</small></div></div>`
  );

  head('পার্ট-১: ব্যক্তিগত তথ্যাবলি');
  rows(P1);

  const run = st.has_biz === 'চালু';
  head('পার্ট-২: ব্যবসায়িক পরিকল্পনা সংক্রান্ত তথ্যাদি (ইতোপূর্বে ব্যবসা না থেকে থাকলে)');
  if (run) {
    add(
      '<div class="r na"><div>প্রযোজ্য নয় — আবেদনকারীর চলমান ব্যবসা রয়েছে, তাই পার্ট-৩ পূরণ করা হয়েছে।</div></div>'
    );
  } else {
    rows(P2);
  }

  head('পার্ট-৩: ব্যবসা সম্পর্কিত তথ্যাবলি (বর্তমানে কোন ব্যবসা পরিচালনা করে থাকলে)');
  if (!run) {
    add(
      '<div class="r na"><div>প্রযোজ্য নয় — আবেদনকারী নতুন ব্যবসা শুরু করবেন, তাই পার্ট-২ পূরণ করা হয়েছে।</div></div>'
    );
  } else {
    rows(P3);
  }

  // Part 4
  head('পার্ট-৪: অর্থায়ন পরিকল্পনা ও ব্যয় বিভাজন');
  const tk = (k: string) => (v(k) ? v(k) : '');
  add(
    `<div class="r rw"><div class="n">ক</div><div class="v" style="padding:5px 7px"><b>অর্থায়ন প্যাকেজ</b><table style="margin-top:4px"><tr><th>বিবরণ</th><th style="width:190px">পরিমাণ (টাকা)</th></tr><tr><td>০১. প্রয়োজনীয় মোট মূলধনের পরিমাণ</td><td class="a">${tk('fin_total')}</td></tr><tr><td>০২. নিজস্ব বিনিয়োগ (যদি থাকে)</td><td class="a">${tk('fin_own')}</td></tr><tr><td>০৩. আবেদনকৃত অর্থায়নের পরিমাণ</td><td class="a">${tk('fin_req')}</td></tr></table></div></div>`
  );

  let fr = '';
  let fs = 0;
  FIN_ROWS.forEach((l, i) => {
    const n = i + 1;
    fs += num(st['fa' + n]);
    fr += `<tr><td style="text-align:center">${bn(String(n).padStart(2, '0'))}</td><td>${l}</td><td>${v('fd' + n)}</td><td class="a">${v('fa' + n)}</td><td>${v('fs' + n)}</td></tr>`;
  });
  add(
    `<div class="r rw"><div class="n">খ</div><div class="v" style="padding:5px 7px"><b>খাতভিত্তিক ব্যয় বিভাজন</b> (প্রযোজ্য ঘরসমূহ পূরণীয়)<table style="margin-top:4px"><tr><th style="width:36px">ক্রম</th><th style="width:170px">ব্যয়ের খাত</th><th>বিবরণ</th><th style="width:96px">মোট (টাকা)</th><th style="width:100px">অর্থের উৎস</th></tr>${fr}<tr><th></th><th>সর্বমোট</th><th></th><th style="text-align:right">${fs ? money(fs) : ''}</th><th></th></tr></table></div></div>`
  );

  head('পার্ট-৫: অন্যান্য তথ্য');
  rows(P5);

  const signDateStr =
    typeof st.sign_date === 'string' && st.sign_date
      ? bn(st.sign_date.split('-').reverse().join('/'))
      : '<span class="blank" style="min-width:120px"></span>';
  add(
    `<div class="box"><div style="text-align:center;font-weight:700;font-size:16.5px;margin-bottom:4px">ঘোষণা</div><div class="decl">${esc(DECL)}</div>
    <div class="sign"><div>তারিখ: ${signDateStr}</div><div class="s">আবেদনকারীর স্বাক্ষর<br><b>${v('sign_name') || v('name_bn')}</b></div></div></div>`
  );

  add(
    `<div class="box"><b>সংযুক্তি (আবেদনের সঙ্গে দাখিলযোগ্য)</b><div style="margin-top:4px">${ATT.map((a, i) => `<div>${box(st['att' + (i + 1)] === true, a)}</div>`).join('')}</div></div>`
  );

  return B;
}

function getHost(): HTMLDivElement {
  let h = document.getElementById('udpdf-host') as HTMLDivElement | null;
  if (!h) {
    h = document.createElement('div');
    h.id = 'udpdf-host';
    document.body.appendChild(h);
  }
  h.innerHTML = '';
  return h;
}

const frag = (html: string): HTMLElement => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

export function cleanupCleanHost(): void {
  const h = document.getElementById('udpdf-host');
  if (h) h.remove();
}

export async function renderCleanPages(
  st: FormState,
  cfg: AppConfig,
  opts: { preview?: boolean; unlocked?: boolean } = {}
): Promise<HTMLDivElement[]> {
  ensureStyle();
  await usePdfFonts(document);
  const h = getHost();
  const B = buildBlocks(st, cfg);
  const list: HTMLDivElement[] = [];
  let ct!: HTMLDivElement;

  const newPage = () => {
    const pg = document.createElement('div');
    pg.className = 'pg';
    ct = document.createElement('div');
    ct.className = 'ct';
    pg.appendChild(ct);
    h.appendChild(pg);
    list.push(pg);
  };

  newPage();
  for (let i = 0; i < B.length; i++) {
    const el = frag(B[i].h);
    ct.appendChild(el);
    let nx: HTMLElement | null = null;
    if (B[i].keep && B[i + 1]) {
      nx = frag(B[i + 1].h);
      ct.appendChild(nx);
    }
    if (ct.offsetHeight > CH && ct.children.length > (nx ? 2 : 1)) {
      ct.removeChild(el);
      if (nx) ct.removeChild(nx);
      newPage();
      ct.appendChild(el);
      if (nx) ct.appendChild(nx);
    }
    if (nx) i++;
  }

  const n = list.length;
  const wmText = `প্রিভিউ — ডাউনলোডের জন্য ${bn(cfg.price)} টাকা পেমেন্ট প্রয়োজন`;
  list.forEach((pg, i) => {
    pg.insertAdjacentHTML(
      'beforeend',
      `<div class="ft"><span>উদ্যোগ (UDYOG): উপজেলাভিত্তিক তরুণ উদ্যোক্তা অনুসন্ধান, চিহ্নিতকরণ ও অর্থায়ন কর্মসূচি | পৃষ্ঠা ${bn(i + 1)}/${bn(n)}</span><span class="id"></span></div>`
    );
    if (opts.preview && !opts.unlocked) {
      pg.insertAdjacentHTML(
        'beforeend',
        `<div class="wm">${Array.from({ length: 4 }, () => `<span>${wmText}</span>`).join('')}</div>`
      );
    }
  });

  return list;
}

export async function generateCleanPdfBlob(
  st: FormState,
  cfg: AppConfig,
  onProgress?: (page: number, total: number) => void
): Promise<Blob> {
  const list = await renderCleanPages(st, cfg);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });

  try {
    for (let i = 0; i < list.length; i++) {
      onProgress?.(i + 1, list.length);
      const canvas = await html2canvas(list[i], {
        onclone: (d) => usePdfFonts(d),
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        width: CLEAN_W,
        height: CLEAN_H,
        windowWidth: CLEAN_W,
      });
      if (i) doc.addPage();
      doc.addImage(
        canvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        0,
        0,
        210,
        297,
        undefined,
        'FAST'
      );
    }
  } finally {
    cleanupCleanHost();
  }

  doc.setProperties({
    title:
      'UDYOG Application Form — ' +
      (typeof st.name_en === 'string' ? st.name_en : ''),
    subject: 'উদ্যোগ (UDYOG) আবেদন ফরম',
    creator: 'UDYOG Form Tool',
  });

  return doc.output('blob');
}
