// Rule-based amount parsing for English, Hinglish, Hindi and Marathi (used when Groq is off or as a cross-check).
const DEVANAGARI_DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9 };

const WORDS = {
  // roman
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5,
  chhe: 6, che: 6, saha: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, daha: 10, ten: 10,
  // devanagari (hindi + marathi)
  'एक': 1, 'दो': 2, 'दोन': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'पाच': 5, 'छह': 6, 'छः': 6, 'सहा': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'नऊ': 9, 'दस': 10, 'दहा': 10, 'बीस': 20, 'वीस': 20,
};
const MULT = { k: 1000, thousand: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, 'हज़ार': 1000, 'हजार': 1000, sau: 100, hundred: 100, 'सौ': 100, 'शे': 100, lakh: 100000, 'लाख': 100000 };

export function normalise(text) {
  return String(text).replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d]).replace(/,/g, '').toLowerCase();
}

export function parseAmountRules(text) {
  const t = normalise(text);
  const num = t.match(/(\d+(?:\.\d+)?)\s*(k\b|thousand|hazaar|hazar|hajar|हज़ार|हजार|lakh|लाख|sau|hundred|सौ)?/);
  if (num) return Math.round(Number(num[1]) * (MULT[num[2]] || 1));
  const tokens = t.split(/[\s.!?]+/);
  for (let i = 0; i < tokens.length - 1; i++) {
    if (WORDS[tokens[i]] && MULT[tokens[i + 1]]) return WORDS[tokens[i]] * MULT[tokens[i + 1]];
  }
  return null;
}
