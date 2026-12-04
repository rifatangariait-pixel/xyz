const UR =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212';

const FONTS: [string, string, FontFaceDescriptors][] = [
  ['Nikosh', '/fonts/Nikosh.woff2', {}],
  ['UDLatin', '/fonts/tinos-400.woff2', { weight: '400', unicodeRange: UR }],
  ['UDLatin', '/fonts/tinos-700.woff2', { weight: '700', unicodeRange: UR }],
];

let fontBuffersPromise: Promise<[string, ArrayBuffer, FontFaceDescriptors][]> | null =
  null;
const loadedDocs = new WeakSet<Document>();
const failedFamilies = new Set<string>();

export async function usePdfFonts(doc: Document = document): Promise<void> {
  if (loadedDocs.has(doc)) return;
  try {
    if (!fontBuffersPromise) {
      fontBuffersPromise = Promise.all(
        FONTS.map(async ([family, url, desc]) => {
          const r = await fetch(url);
          if (!r.ok) throw new Error(url);
          return [family, await r.arrayBuffer(), desc];
        })
      );
    }
    const W = (doc.defaultView || window) as typeof window;
    const bufs = await fontBuffersPromise;
    for (const [family, buf, desc] of bufs) {
      const key = `${family}:${desc.weight || '400'}`;
      if (failedFamilies.has(key)) continue;
      try {
        const ff = new W.FontFace(family, buf.slice(0), desc);
        await ff.load();
        doc.fonts.add(ff);
      } catch {
        failedFamilies.add(key);
      }
    }
    loadedDocs.add(doc);
  } catch {
    fontBuffersPromise = null;
  }
  try {
    await doc.fonts.ready;
  } catch {
    // ignore
  }
}
