import html2canvas from 'html2canvas';
import { PDFDocument } from 'pdf-lib';
import { KINDS, MONTHS, bn, bnDate, calcAge, money, num } from '../data/udyogData';
import type { AppConfig, FormState } from '../types/form';
import { usePdfFonts } from './fontLoader';

const PW = 595.32;
const PH = 841.92;
export const OFFICIAL_W = 794;
export const OFFICIAL_H = Math.round((794 * PH) / PW);
const K = OFFICIAL_W / PW;

const esc = (s: unknown): string =>
  String(s == null ? '' : s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c
  );

const CSS = `
@font-face{font-family:UDLatin;src:url(/fonts/tinos-400.woff2) format("woff2");font-weight:400;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212}
@font-face{font-family:UDLatin;src:url(/fonts/tinos-700.woff2) format("woff2");font-weight:700;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212}
#udoff-host{position:fixed;left:-30000px;top:0;width:${OFFICIAL_W}px;z-index:-1}
.op{width:${OFFICIAL_W}px;height:${OFFICIAL_H}px;position:relative;overflow:hidden;background-size:100% 100%;background-repeat:no-repeat;-webkit-user-select:none;user-select:none}
.op .fx{position:absolute;display:flex;flex-direction:column;justify-content:center;overflow:hidden;padding:${1.6 * K}px ${3 * K}px;color:#0a0a0a;font-family:UDLatin,Nikosh,"Noto Sans Bengali",serif}
.op .bn{font-family:Nikosh,"Noto Sans Bengali","Hind Siliguri",sans-serif;font-size:1.14em}
.op .fx>div{line-height:1.38;white-space:pre-wrap;word-break:break-word;text-align:justify}
.op .fx.c>div{text-align:center}.op .fx.r>div{text-align:right}
.op .fx.c{text-align:center}.op .fx.r{text-align:right}
.op .fx b{font-weight:700}.op .fx i{font-style:normal;color:#333}
.op .fx.over{outline:2px solid rgba(220,38,38,.7)}
.op .wm{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-around;align-items:center;pointer-events:none;z-index:5;overflow:hidden}
.op .wm span{font-family:"Hind Siliguri","Noto Sans Bengali",sans-serif;font-size:21px;font-weight:700;color:rgba(184,13,87,.16);transform:rotate(-28deg);white-space:nowrap}
`;

function ensureStyle(): void {
  if (!document.getElementById('udoff-css')) {
    const s = document.createElement('style');
    s.id = 'udoff-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
}

interface FieldPlacement {
  p: number;
  x: number;
  y: number;
  w: number;
  h: number;
  html: string;
  lab?: string;
  a?: 'c' | 'r';
  b?: number;
  fs?: number;
  min?: number;
}

function buildFields(st: FormState, cfg: AppConfig): FieldPlacement[] {
  const v = (k: string) => esc(String(st[k] == null ? '' : st[k]).trim());
  const L: FieldPlacement[] = [];
  const f = (
    p: number,
    x: number,
    y: number,
    w: number,
    h: number,
    html: string,
    o: Partial<FieldPlacement> = {}
  ) => {
    if (html) L.push({ p, x, y, w, h, html, ...o });
  };

  const NA = '<i>প্রযোজ্য নয়</i>';
  const run = st.has_biz === 'চালু';
  const tk = (k: string) => (v(k) ? v(k) + ' টাকা' : '');
  const yn = (k: string, d: string, lab?: string) =>
    st[k] === 'হ্যাঁ' && v(d) ? `হ্যাঁ — ${lab ? lab + ': ' : ''}${v(d)}` : v(k);
  const kinds = (kp: string, k: string) => {
    const ks = KINDS.filter((_, i) => st[kp + (i + 1)] === true);
    return (
      (ks.length ? `<b>${ks.join(', ')}</b>` + (v(k) ? ' — ' : '') : '') + v(k)
    );
  };
  const comp = (kp: string, k: string) => {
    const r = [1, 2, 3]
      .map((i) => [v(kp + i + '_n'), v(kp + i + '_l'), v(kp + i + '_x')])
      .filter((x) => x[0]);
    return (
      (r.length
        ? '<b>প্রতিযোগী প্রতিষ্ঠান:</b> ' +
          r
            .map(
              (x, i) =>
                `${bn(i + 1)}) ${x[0]}${x[1] ? ` (${x[1]})` : ''}${x[2] ? ` — ${x[2]}` : ''}`
            )
            .join('; ')
        : '') +
      (v(k) ? (r.length ? '\n' : '') + '<b>বাজারে অবস্থান:</b> ' + v(k) : '')
    );
  };
  const emp = (k: string) =>
    v(k + 't') || v(k + 'f')
      ? `মোট ${v(k + 't') || '—'} জন, তন্মধ্যে নারী ${v(k + 'f') || '০'} জন`
      : '';

  // Page 1
  f(1, 284, 441, 275, 39, v('name_bn'), { lab: 'আবেদনকারীর নাম (বাংলা)' });
  f(1, 284, 480, 275, 38, v('name_en').toUpperCase(), { lab: 'নাম (ইংরেজি)' });
  f(1, 207, 518, 352, 23, v('father'), { lab: 'পিতার নাম' });
  f(1, 207, 541, 352, 22, v('mother'), { lab: 'মাতার নাম' });
  f(1, 207, 563, 352, 22, v('nid'), { lab: 'NID' });

  if (typeof st.dob === 'string' && st.dob) {
    const [y, m, d] = st.dob.split('-');
    const a = calcAge(st.dob, cfg.deadline);
    f(
      1,
      207,
      585,
      352,
      38,
      `জন্ম তারিখ: ${bn(+d)} ${MONTHS[+m - 1]} ${bn(y)} (${d}-${m}-${y})\nআবেদনের শেষ তারিখ (${bnDate(cfg.deadline)}) অনুযায়ী বয়স: <b>${a ? a.txt : ''}</b>`,
      { lab: 'জন্ম তারিখ' }
    );
  }

  f(1, 207, 623, 352, 22, v('marital'));
  const notM = typeof st.marital === 'string' && st.marital !== '' && st.marital !== 'বিবাহিত';
  f(1, 207, 645, 352, 38, notM ? NA : v('spouse'), { lab: 'স্বামী/স্ত্রীর নাম' });
  f(1, 207, 683, 352, 23, notM ? NA : v('spouse_nid'));
  f(1, 207, 706, 352, 38, v('edu'), { lab: 'শিক্ষাগত যোগ্যতা' });
  f(1, 207, 744, 352, 22, [v('phone'), v('phone2')].filter(Boolean).join(' / '));
  f(1, 207, 766, 352, 22, v('email'));

  // Page 2
  f(2, 207, 28, 352, 69, v('train'), { lab: 'প্রশিক্ষণের বিবরণ' });
  f(2, 207, 97, 352, 121, v('exp'), { lab: 'অভিজ্ঞতা' });
  f(2, 207, 240, 352, 95, v('bank'), { lab: 'ব্যাংক হিসাব' });
  f(2, 207, 335, 352, 99, yn('loan', 'loan_d'), { lab: 'বিদ্যমান ঋণ' });
  const AX: [number, number][] = [
    [36, 84],
    [120, 100],
    [220, 77],
    [297, 89],
    [386, 84],
    [470, 89],
  ];
  AX.forEach(([x, w], i) => {
    f(2, x, 497, w, 69, v('pre' + (i + 1)), { a: 'c', lab: 'বর্তমান ঠিকানা' });
    f(2, x, 629, w, 68, v('per' + (i + 1)), { a: 'c', lab: 'স্থায়ী ঠিকানা' });
  });

  // Page 3-4: Part 2
  const p2 = (
    p: number,
    x: number,
    y: number,
    w: number,
    h: number,
    html: string,
    o: Partial<FieldPlacement> = {}
  ) => f(p, x, y, w, h, run ? (h > 24 || w > 200 ? NA : '—') : html, o);

  p2(3, 202, 81, 357, 300, v('p2_01'), { lab: 'পার্ট-২ (০১) ব্যবসায়িক ধারণা' });
  p2(3, 202, 381, 357, 22, v('p2_02'), { lab: 'পার্ট-২ (০২) সম্ভাব্য ক্রেতা' });
  p2(3, 202, 403, 357, 38, v('p2_03'), { lab: 'পার্ট-২ (০৩)' });
  p2(3, 202, 441, 357, 66, kinds('p2_t', 'p2_04'), { lab: 'পার্ট-২ (০৪) ব্যবসার ধরন' });
  p2(3, 202, 507, 357, 63, v('p2_05'), { lab: 'পার্ট-২ (০৫) অবস্থান' });
  p2(3, 202, 570, 357, 54, v('p2_06'), { lab: 'পার্ট-২ (০৬) পণ্যের ধরন' });
  p2(3, 202, 624, 357, 38, v('p2_07'), { lab: 'পার্ট-২ (০৭) কাঁচামালের উৎস' });
  p2(3, 202, 662, 357, 38, v('p2_08'), { lab: 'পার্ট-২ (০৮) পণ্যের বাজার' });

  [
    [202, 111],
    [313, 120],
    [433, 126],
  ].forEach(([x, w], i) => {
    const s = '_' + 'mqa'[i];
    p2(3, x, 722, w, 22, tk('p2_09' + s), { a: 'c' });
    p2(3, x, 767, w, 22, tk('p2_10' + s), { a: 'c' });
  });

  p2(4, 202, 28, 357, 97, v('p2_11'), { lab: 'পার্ট-২ (১১) ঝুঁকি' });
  p2(4, 202, 125, 357, 54, emp('p2_12'));
  if (!run) {
    f(4, 94, 148.5, 21, 11, v('p2_12t'), { a: 'c', fs: 9 });
    f(4, 117, 164.3, 21, 11, v('p2_12f'), { a: 'c', fs: 9 });
  }
  p2(4, 202, 179, 357, 140, comp('n', 'p2_13'), {
    lab: 'পার্ট-২ (১৩) বাজারে অবস্থান',
  });

  // Page 4-5: Part 3
  const p3 = (
    p: number,
    x: number,
    y: number,
    w: number,
    h: number,
    html: string,
    o: Partial<FieldPlacement> = {}
  ) => f(p, x, y, w, h, !run ? (h > 24 || w > 200 ? NA : '—') : html, o);

  p3(4, 202, 356, 357, 22, v('p3_01'), { lab: 'পার্ট-৩ (০১) প্রতিষ্ঠানের নাম' });
  p3(4, 202, 378, 357, 54, kinds('p3_t', 'p3_02'), { lab: 'পার্ট-৩ (০২) ব্যবসার ধরন' });
  p3(4, 202, 432, 357, 22, v('p3_03'));
  p3(4, 202, 454, 357, 54, yn('p3_04', 'p3_04d'), {
    lab: 'পার্ট-৩ (০৪) ট্রেড লাইসেন্স',
  });
  p3(4, 202, 508, 357, 72, v('p3_05'), { lab: 'পার্ট-৩ (০৫) বিক্রয়মূল্য' });

  [
    [202, 104],
    [306, 123],
    [429, 130],
  ].forEach(([x, w], i) => {
    const s = '_' + 'mqa'[i];
    p3(4, x, 602, w, 22, tk('p3_06' + s), { a: 'c' });
    p3(4, x, 647, w, 22, tk('p3_07' + s), { a: 'c' });
  });

  let ct = 0;
  const cl: string[] = [];
  for (let i = 1; i <= 7; i++) {
    if (v('c_l' + i) || v('c_a' + i)) {
      cl.push(`${v('c_l' + i)} ${v('c_a' + i)}`);
      ct += num(st['c_a' + i]);
    }
  }
  p3(
    4,
    202,
    669,
    357,
    86,
    cl.length
      ? cl.join('; ') + (ct ? `\n<b>মোট মাসিক খরচ: ${money(ct)} টাকা</b>` : '')
      : '',
    { lab: 'পার্ট-৩ (০৮) মাসিক খরচ' }
  );

  p3(5, 202, 28, 357, 88, v('p3_09'), { lab: 'পার্ট-৩ (০৯)' });
  p3(5, 202, 116, 357, 38, v('p3_10'), { lab: 'পার্ট-৩ (১০) মোট বিনিয়োগ' });
  p3(5, 202, 154, 357, 52, v('p3_11'), { lab: 'পার্ট-৩ (১১) কাঁচামালের উৎস' });
  p3(5, 202, 206, 357, 22, v('p3_12'), { lab: 'পার্ট-৩ (১২) বিপণন এলাকা' });
  p3(5, 202, 228, 357, 140, comp('m', 'p3_13'), {
    lab: 'পার্ট-৩ (১৩) বাজারে অবস্থান',
  });
  p3(5, 202, 368, 357, 135, v('p3_14'), { lab: 'পার্ট-৩ (১৪) ঝুঁকি' });
  p3(5, 202, 503, 357, 54, emp('p3_15'));
  if (run) {
    f(5, 94, 526.5, 21, 11, v('p3_15t'), { a: 'c', fs: 9 });
    f(5, 117, 542.4, 21, 11, v('p3_15f'), { a: 'c', fs: 9 });
  }
  p3(5, 202, 557, 357, 202, yn('p3_16y', 'p3_16'), {
    lab: 'পার্ট-৩ (১৬) সম্প্রসারণ পরিকল্পনা',
  });

  // Page 6: Part 4
  f(6, 308, 120, 251, 17, tk('fin_total'), { a: 'r', b: 1 });
  f(6, 308, 137, 251, 17, tk('fin_own'), { a: 'r' });
  f(6, 308, 154, 251, 18, tk('fin_req'), { a: 'r', b: 1 });
  const RY = [218, 235, 252, 270, 287, 304, 322, 339, 356, 373, 391, 408, 425];
  let fs = 0;
  for (let n = 1; n <= 12; n++) {
    const y = RY[n - 1];
    const h = RY[n] - y;
    fs += num(st['fa' + n]);
    f(6, 234, y, 128, h, v('fd' + n), {
      lab: `পার্ট-৪ খাত ${bn(n)} বিবরণ`,
      min: 4.6,
    });
    f(6, 362, y, 109, h, v('fa' + n), { a: 'r' });
    f(6, 471, y, 88, h, v('fs' + n), { a: 'c', min: 4.6 });
  }
  if (fs) f(6, 362, 425, 109, 17, `<b>${money(fs)}</b>`, { a: 'r' });

  // Page 7: Part 5
  f(7, 318, 80, 241, 22, yn('dis', 'dis_t', 'ধরন'), { a: 'c' });
  f(7, 318, 102, 241, 23, v('eth'), { a: 'c' });
  f(7, 318, 125, 241, 22, v('other'), { lab: 'পার্ট-৫ (০৩) অন্যান্য' });

  return L;
}

const lead = (h: string) =>
  h
    .split('\n')
    .map((l) =>
      l.replace(
        /^((?:[১-৯0-9]+[).]\s*)?[^:<\n.।]{2,38}?):(\s)/,
        '<b>$1:</b>$2'
      )
    )
    .join('\n')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');

const BNRUN =
  /([\u0980-\u09FF]+(?:[\s,;:()\-\u2013\u2014'"\u201C\u201D\u2018\u2019/.%]*[\u0980-\u09FF]+)*)/;

function wrapBn(root: HTMLElement): void {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const ns: Text[] = [];
  while (w.nextNode()) ns.push(w.currentNode as Text);
  ns.forEach((n) => {
    const parts = (n.nodeValue || '').split(BNRUN);
    if (parts.length < 2) return;
    const f = document.createDocumentFragment();
    parts.forEach((x, i) => {
      if (!x) return;
      if (i % 2) {
        const sp = document.createElement('span');
        sp.className = 'bn';
        sp.textContent = x;
        f.appendChild(sp);
      } else {
        f.appendChild(document.createTextNode(x));
      }
    });
    n.parentNode?.replaceChild(f, n);
  });
}

function getHost(): HTMLDivElement {
  let h = document.getElementById('udoff-host') as HTMLDivElement | null;
  if (!h) {
    h = document.createElement('div');
    h.id = 'udoff-host';
    document.body.appendChild(h);
  }
  h.innerHTML = '';
  return h;
}

export function cleanupOfficialHost(): void {
  const h = document.getElementById('udoff-host');
  if (h) h.remove();
}

export async function renderOfficialPages(
  st: FormState,
  cfg: AppConfig,
  opts: { preview?: boolean; unlocked?: boolean } = {}
): Promise<{ pages: HTMLDivElement[]; over: string[] }> {
  ensureStyle();
  await usePdfFonts(document);
  const h = getHost();
  const L = buildFields(st, cfg);
  const list: HTMLDivElement[] = [];
  const over: string[] = [];

  for (let p = 1; p <= 7; p++) {
    const pg = document.createElement('div');
    pg.className = 'op';
    if (opts.preview) {
      pg.style.backgroundImage = `url(/form/p-${p}.jpg)`;
    }
    h.appendChild(pg);
    list.push(pg);

    L.filter((x) => x.p === p).forEach((x) => {
      const b = document.createElement('div');
      b.className = 'fx' + (x.a ? ' ' + x.a : '');
      Object.assign(b.style, {
        left: x.x * K + 'px',
        top: x.y * K + 'px',
        width: x.w * K + 'px',
        height: x.h * K + 'px',
      });

      const t = document.createElement('div');
      t.innerHTML = x.b
        ? `<b>${x.html}</b>`
        : x.h > 26 && x.lab
          ? lead(x.html)
          : x.html;
      wrapBn(t);
      b.appendChild(t);
      pg.appendChild(b);

      const maxW = b.clientWidth - 6 * K;
      const maxH = b.clientHeight - 3.2 * K;
      const min = (x.min || 5) * K;
      let fsz = (x.fs || (x.h <= 26 ? 9.5 : 9)) * K;
      t.style.fontSize = fsz + 'px';
      while (
        (t.scrollHeight > maxH + 0.5 || t.scrollWidth > maxW + 0.5) &&
        fsz > min
      ) {
        fsz -= 0.25 * K;
        t.style.fontSize = fsz + 'px';
      }
      if (t.scrollHeight > maxH + 1) {
        over.push(x.lab || 'একটি ঘর');
        if (opts.preview) b.classList.add('over');
      }
    });

    if (opts.preview && !opts.unlocked) {
      const wmText = `প্রিভিউ — ডাউনলোডের জন্য ${bn(cfg.price)} টাকা পেমেন্ট প্রয়োজন`;
      const wm = document.createElement('div');
      wm.className = 'wm';
      wm.innerHTML = Array.from({ length: 4 }, () => `<span>${wmText}</span>`).join('');
      pg.appendChild(wm);
    }
  }

  return { pages: list, over: [...new Set(over)] };
}

export async function generateOfficialPdfBlob(
  st: FormState,
  cfg: AppConfig,
  onProgress?: (page: number, total: number) => void
): Promise<Blob> {
  const res = await fetch('/form/udyog-form.pdf');
  if (!res.ok) throw new Error('অফিসিয়াল ফরম টেমপ্লেট লোড হয়নি');
  const bytes = await res.arrayBuffer();
  const { pages } = await renderOfficialPages(st, cfg, { preview: false });

  try {
    const pdf = await PDFDocument.load(bytes);
    for (let i = 0; i < pages.length; i++) {
      onProgress?.(i + 1, pages.length);
      const canvas = await html2canvas(pages[i], {
        onclone: (d) => usePdfFonts(d),
        scale: 2.2,
        backgroundColor: null,
        logging: false,
        width: OFFICIAL_W,
        height: OFFICIAL_H,
        windowWidth: OFFICIAL_W,
      });
      const img = await pdf.embedPng(canvas.toDataURL('image/png'));
      const pg = pdf.getPage(i);
      const sz = pg.getSize();
      pg.drawImage(img, { x: 0, y: 0, width: sz.width, height: sz.height });
    }
    pdf.setTitle(
      'UDYOG Application Form — ' + (typeof st.name_en === 'string' ? st.name_en : '')
    );
    pdf.setCreator('UDYOG Form Tool');
    const saved = await pdf.save();
    const copy = new Uint8Array(saved);
    return new Blob([copy], { type: 'application/pdf' });
  } finally {
    cleanupOfficialHost();
  }
}
