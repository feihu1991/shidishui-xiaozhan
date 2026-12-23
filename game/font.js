/* 加载包内的中文字体；先用系统字体兜底，字体就绪后自动切换。 */

import { setFontFamilies } from './render.js';

const SOURCES = [
  { key: 'regular', file: 'fonts/NotoSansSC-Subset.ttf', family: 'PopitSans', weight: '400' },
  { key: 'bold', file: 'fonts/NotoSansSC-Bold-Subset.ttf', family: 'PopitSansBold', weight: '700' },
];

export function loadGameFont() {
  const families = { regular: '', bold: '' };

  for (const source of SOURCES) {
    let loadedByHost = '';
    try {
      if (typeof dy !== 'undefined' && typeof dy.loadFont === 'function') {
        loadedByHost = dy.loadFont(source.file) || '';
      }
    } catch (error) {
      loadedByHost = '';
    }
    if (loadedByHost) {
      families[source.key] = loadedByHost;
      setFontFamilies(families);
      continue;
    }

    if (typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
      try {
        const face = new FontFace(source.family, `url(${source.file})`, { weight: source.weight });
        face.load()
          .then((loaded) => {
            document.fonts.add(loaded);
            families[source.key] = source.family;
            setFontFamilies({ ...families });
          })
          .catch(() => {});
      } catch (error) {
        /* 系统字体兜底 */
      }
    }
  }

  if (families.regular || families.bold) setFontFamilies({ ...families });
}
