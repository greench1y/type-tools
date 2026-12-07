/* Font Bench — reference data: feature names, languages, Unicode blocks, sample copy. */
(function () {
'use strict';

const FEATURES = {
  aalt: 'All alternates', abvm: 'Above-base marks', abvs: 'Above-base substitutions', afrc: 'Vertical fractions',
  blwm: 'Below-base marks', blws: 'Below-base substitutions', c2pc: 'Petite caps from capitals', c2sc: 'Small caps from capitals',
  calt: 'Contextual alternates', case: 'Case-sensitive forms', ccmp: 'Glyph composition', clig: 'Contextual ligatures',
  cpsp: 'Capital spacing', cswh: 'Contextual swash', curs: 'Cursive positioning', dist: 'Distances', dlig: 'Discretionary ligatures',
  dnom: 'Denominators', dtls: 'Dotless forms', expt: 'Expert forms', falt: 'Final glyph alternates', fina: 'Final forms',
  flac: 'Flattened accents', frac: 'Fractions', fwid: 'Full widths', half: 'Half forms', halt: 'Half-width alternates',
  hist: 'Historical forms', hlig: 'Historical ligatures', hwid: 'Half widths', init: 'Initial forms', isol: 'Isolated forms',
  ital: 'Italics', jalt: 'Justification alternates', kern: 'Kerning', liga: 'Standard ligatures', lnum: 'Lining figures',
  locl: 'Localized forms', mark: 'Mark positioning', medi: 'Medial forms', mgrk: 'Mathematical Greek', mkmk: 'Mark to mark',
  nalt: 'Alternate annotation', numr: 'Numerators', onum: 'Oldstyle figures', opbd: 'Optical bounds', ordn: 'Ordinals',
  ornm: 'Ornaments', palt: 'Proportional alternate widths', pcap: 'Petite capitals', pnum: 'Proportional figures',
  pres: 'Pre-base substitutions', psts: 'Post-base substitutions', pwid: 'Proportional widths', rclt: 'Required contextual alternates',
  rlig: 'Required ligatures', rtlm: 'Right-to-left mirrored forms', rvrn: 'Required variation alternates', salt: 'Stylistic alternates',
  sinf: 'Scientific inferiors', size: 'Optical size', smcp: 'Small capitals', smpl: 'Simplified forms', ssty: 'Math script style',
  subs: 'Subscript', sups: 'Superscript', swsh: 'Swash', titl: 'Titling', tnum: 'Tabular figures', trad: 'Traditional forms',
  twid: 'Third widths', unic: 'Unicase', valt: 'Vertical alternates', vert: 'Vertical writing', vkrn: 'Vertical kerning',
  vrt2: 'Vertical rotation', zero: 'Slashed zero',
};
const featureName = t => FEATURES[t] || (/^ss\d\d$/.test(t) ? 'Stylistic set ' + +t.slice(2) : /^cv\d\d$/.test(t) ? 'Character variant ' + +t.slice(2) : t);

/* on by default in browsers: shown as on, switching them off is the test */
const DEFAULT_ON = new Set('ccmp locl rlig rvrn mark mkmk kern liga clig calt curs dist rclt init medi fina isol abvm blwm abvs blws pres psts'.split(' '));
/* shaping machinery: listed in Features, but not offered as switches */
const REQUIRED = new Set('ccmp locl rlig rvrn mark mkmk curs dist rclt init medi fina fin2 fin3 med2 isol abvm blwm abvs blws pres psts akhn rphf blwf half vatu haln pstf nukt cjct pref rkrf abvf blwf ljmo vjmo tjmo stch'.split(' '));

/* sample strings that suit a feature better than the bare list of glyphs it touches */
const FEATURE_SAMPLES = {
  frac: '1/2 3/4 5/8 7/16', afrc: '1/2 3/4', tnum: '1111 2025 0.98', pnum: '1111 2025 0.98', onum: '0123456789', lnum: '0123456789',
  zero: '0 10 2000', sups: 'x2 m3 Na+ 1st', subs: 'H2O CO2 x1', sinf: 'H2O CO2', numr: '1234', dnom: '1234', ordn: '1a 2o No 1st',
  case: '(HELLO) [WORLD] {A-B} ¿QUÉ? «OK» H:M', cpsp: 'CAPITAL SPACING', smcp: 'Small capitals 2025', c2sc: 'SMALL CAPS FROM CAPITALS',
  pcap: 'Petite capitals', c2pc: 'PETITE CAPS', titl: 'TITLING', unic: 'Unicase Text', kern: 'AVATAR Type, Wave. To LT',
};

/* languages: the letters a font needs (lowercase; capitals are derived) */
const LANGS = [
  ['English', 'Latin', 'abcdefghijklmnopqrstuvwxyz'],
  ['German', 'Latin', 'abcdefghijklmnopqrstuvwxyzäöüß'],
  ['French', 'Latin', 'abcdefghijklmnopqrstuvwxyzàâæçéèêëîïôœùûüÿ'],
  ['Spanish', 'Latin', 'abcdefghijklmnopqrstuvwxyzáéíñóúü¡¿'],
  ['Portuguese', 'Latin', 'abcdefghijklmnopqrstuvwxyzáâãàçéêíóôõú'],
  ['Italian', 'Latin', 'abcdefghijklmnopqrstuvwxyzàèéìíîòóùú'],
  ['Dutch', 'Latin', 'abcdefghijklmnopqrstuvwxyzéëïöü'],
  ['Danish, Norwegian', 'Latin', 'abcdefghijklmnopqrstuvwxyzæøå'],
  ['Swedish, Finnish', 'Latin', 'abcdefghijklmnopqrstuvwxyzåäö'],
  ['Icelandic', 'Latin', 'abcdefghijklmnopqrstuvwxyzáðéíóúýþæö'],
  ['Polish', 'Latin', 'abcdefghijklmnopqrstuvwxyząćęłńóśźż'],
  ['Czech', 'Latin', 'abcdefghijklmnopqrstuvwxyzáčďéěíňóřšťúůýž'],
  ['Slovak', 'Latin', 'abcdefghijklmnopqrstuvwxyzáäčďéíĺľňóôŕšťúýž'],
  ['Hungarian', 'Latin', 'abcdefghijklmnopqrstuvwxyzáéíóöőúüű'],
  ['Romanian', 'Latin', 'abcdefghijklmnopqrstuvwxyzăâîșț'],
  ['Croatian', 'Latin', 'abcdefghijklmnopqrstuvwxyzčćđšž'],
  ['Turkish', 'Latin', 'abcdefghijklmnopqrstuvwxyzçğıöşüİ'],
  ['Lithuanian', 'Latin', 'abcdefghijklmnopqrstuvwxyząčęėįšųūž'],
  ['Latvian', 'Latin', 'abcdefghijklmnopqrstuvwxyzāčēģīķļņšūž'],
  ['Estonian', 'Latin', 'abcdefghijklmnopqrstuvwxyzäõöüšž'],
  ['Russian', 'Cyrillic', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'],
  ['Ukrainian', 'Cyrillic', 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюя’'],
  ['Belarusian', 'Cyrillic', 'абвгдеёжзійклмнопрстуўфхцчшыьэюя'],
  ['Bulgarian', 'Cyrillic', 'абвгдежзийклмнопрстуфхцчшщъьюя'],
  ['Serbian', 'Cyrillic', 'абвгдђежзијклљмнњопрстћуфхцчџш'],
  ['Kazakh', 'Cyrillic', 'аәбвгғдеёжзийкқлмнңоөпрстуұүфхһцчшщъыіьэюя'],
  ['Greek', 'Greek', 'αβγδεζηθικλμνξοπρστυφχψωςάέήίόύώ'],
];
const langChars = s => { const out = new Set(); for (const c of s) { out.add(c); const u = c.toUpperCase(); if (u.length === 1) out.add(u); } return [...out]; };

const PANGRAMS = {
  English: 'Sphinx of black quartz, judge my vow. The quick brown fox jumps over the lazy dog.',
  German: 'Victor jagt zwölf Boxkämpfer quer über den großen Sylter Deich.',
  French: 'Portez ce vieux whisky au juge blond qui fume.',
  Spanish: 'El veloz murciélago hindú comía feliz cardillo y kiwi.',
  Polish: 'Pchnąć w tę łódź jeża lub ośm skrzyń fig.',
  Czech: 'Příliš žluťoučký kůň úpěl ďábelské ódy.',
  Turkish: 'Pijamalı hasta yağız şoföre çabucak güvendi.',
  Russian: 'Съешь же ещё этих мягких французских булок, да выпей чаю.',
  Ukrainian: 'Чуєш їх, доцю, га? Кумедна ж ти, прощайся без ґольфів!',
  Greek: 'Ξεσκεπάζω την ψυχοφθόρα βδελυγμία.',
};

/* plain copy for paragraph tests, written for this tool */
const COPY = {
  Latin: 'A typeface shows its character in running text long before it shows it in a headline. Watch how the counters hold at small sizes, whether the rhythm of stems stays even, and where the spacing opens up or crowds. Numbers such as 1984, 3.14 and 2,560 sit beside words, so the figures have to belong to the same family of shapes.',
  Cyrillic: 'Характер шрифта виден в наборном тексте задолго до того, как он проявится в заголовке. Посмотрите, держатся ли внутрибуквенные просветы в мелком кегле, ровен ли ритм штрихов и где пробелы раскрываются или слипаются. Цифры вроде 1984, 3,14 и 2 560 стоят рядом со словами, поэтому они должны быть из той же семьи форм.',
  Greek: 'Ο χαρακτήρας μιας γραμματοσειράς φαίνεται στο κείμενο πολύ πριν φανεί σε έναν τίτλο. Κοιτάξτε αν τα εσωτερικά κενά αντέχουν στα μικρά μεγέθη και αν ο ρυθμός των κορμών μένει σταθερός.',
};

/* Unicode blocks the glyph set is grouped by */
const BLOCKS = [
  [0x0000, 0x007F, 'Basic Latin'], [0x0080, 0x00FF, 'Latin-1 Supplement'], [0x0100, 0x017F, 'Latin Extended-A'],
  [0x0180, 0x024F, 'Latin Extended-B'], [0x0250, 0x02AF, 'IPA Extensions'], [0x02B0, 0x02FF, 'Spacing Modifier Letters'],
  [0x0300, 0x036F, 'Combining Diacritical Marks'], [0x0370, 0x03FF, 'Greek and Coptic'], [0x0400, 0x04FF, 'Cyrillic'],
  [0x0500, 0x052F, 'Cyrillic Supplement'], [0x0530, 0x058F, 'Armenian'], [0x0590, 0x05FF, 'Hebrew'], [0x0600, 0x06FF, 'Arabic'],
  [0x0700, 0x074F, 'Syriac'], [0x0900, 0x097F, 'Devanagari'], [0x0E00, 0x0E7F, 'Thai'], [0x10A0, 0x10FF, 'Georgian'],
  [0x1100, 0x11FF, 'Hangul Jamo'], [0x1AB0, 0x1AFF, 'Combining Diacritical Marks Extended'], [0x1D00, 0x1D7F, 'Phonetic Extensions'],
  [0x1D80, 0x1DBF, 'Phonetic Extensions Supplement'], [0x1DC0, 0x1DFF, 'Combining Diacritical Marks Supplement'],
  [0x1E00, 0x1EFF, 'Latin Extended Additional'], [0x1F00, 0x1FFF, 'Greek Extended'], [0x2000, 0x206F, 'General Punctuation'],
  [0x2070, 0x209F, 'Superscripts and Subscripts'], [0x20A0, 0x20CF, 'Currency Symbols'], [0x20D0, 0x20FF, 'Combining Marks for Symbols'],
  [0x2100, 0x214F, 'Letterlike Symbols'], [0x2150, 0x218F, 'Number Forms'], [0x2190, 0x21FF, 'Arrows'],
  [0x2200, 0x22FF, 'Mathematical Operators'], [0x2300, 0x23FF, 'Miscellaneous Technical'], [0x2400, 0x243F, 'Control Pictures'],
  [0x2460, 0x24FF, 'Enclosed Alphanumerics'], [0x2500, 0x257F, 'Box Drawing'], [0x2580, 0x259F, 'Block Elements'],
  [0x25A0, 0x25FF, 'Geometric Shapes'], [0x2600, 0x26FF, 'Miscellaneous Symbols'], [0x2700, 0x27BF, 'Dingbats'],
  [0x27C0, 0x27EF, 'Misc. Mathematical Symbols-A'], [0x27F0, 0x27FF, 'Supplemental Arrows-A'], [0x2800, 0x28FF, 'Braille Patterns'],
  [0x2900, 0x297F, 'Supplemental Arrows-B'], [0x2980, 0x29FF, 'Misc. Mathematical Symbols-B'], [0x2A00, 0x2AFF, 'Supplemental Mathematical Operators'],
  [0x2B00, 0x2BFF, 'Misc. Symbols and Arrows'], [0x2C60, 0x2C7F, 'Latin Extended-C'], [0x2DE0, 0x2DFF, 'Cyrillic Extended-A'],
  [0x2E00, 0x2E7F, 'Supplemental Punctuation'], [0x3000, 0x303F, 'CJK Symbols and Punctuation'], [0x3040, 0x309F, 'Hiragana'],
  [0x30A0, 0x30FF, 'Katakana'], [0x4E00, 0x9FFF, 'CJK Unified Ideographs'], [0xA640, 0xA69F, 'Cyrillic Extended-B'],
  [0xA720, 0xA7FF, 'Latin Extended-D'], [0xAB30, 0xAB6F, 'Latin Extended-E'], [0xAC00, 0xD7AF, 'Hangul Syllables'],
  [0xE000, 0xF8FF, 'Private Use Area'], [0xFB00, 0xFB4F, 'Alphabetic Presentation Forms'], [0xFE00, 0xFE0F, 'Variation Selectors'],
  [0xFE20, 0xFE2F, 'Combining Half Marks'], [0xFE70, 0xFEFF, 'Arabic Presentation Forms-B'], [0xFF00, 0xFFEF, 'Halfwidth and Fullwidth Forms'],
  [0xFFF0, 0xFFFF, 'Specials'], [0x1D400, 0x1D7FF, 'Mathematical Alphanumeric Symbols'], [0x1F000, 0x1FAFF, 'Emoji and Pictographs'],
];
const blockOf = cp => { for (const b of BLOCKS) if (cp >= b[0] && cp <= b[1]) return b[2]; return 'Other'; };

const SCRIPT_NAMES = { DFLT: 'Default', latn: 'Latin', cyrl: 'Cyrillic', grek: 'Greek', arab: 'Arabic', hebr: 'Hebrew', armn: 'Armenian', geor: 'Georgian', deva: 'Devanagari', dev2: 'Devanagari', thai: 'Thai', hani: 'CJK', kana: 'Kana', hang: 'Hangul', syrc: 'Syriac', math: 'Math', zyyy: 'Common' };

window.FBData = { FEATURES, featureName, DEFAULT_ON, REQUIRED, FEATURE_SAMPLES, LANGS, langChars, PANGRAMS, COPY, BLOCKS, blockOf, SCRIPT_NAMES };
})();
