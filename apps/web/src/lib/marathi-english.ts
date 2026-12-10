/**
 * English (Latin) spelling of Marathi place names — talukas and villages from the vacancy list exist only in
 * Marathi. Rule-based transliteration with Marathi schwa deletion, plus hand-checked spellings for names whose
 * usual English form differs (e.g. बीड → Beed, -गाव → -gaon). Display only: stored values stay in Marathi.
 */

const VOWELS: Record<string, string> = {
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ऋ": "ru", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ॲ": "a",
};
const MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ru", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "a",
};
const CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l", "ऱ": "r", "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "dh", "फ़": "f",
};
const VIRAMA = "्";
const NUKTA = "़";
const DIGITS = "०१२३४५६७८९";

/** Usual English spellings that plain transliteration would not produce. Keys are exact Marathi words. */
const WORDS: Record<string, string> = {
  "बु": "Bk", "बु.": "Bk.", "ब्रु": "Bk", "ब्रु.": "Bk.", "बुद्रुक": "Budruk", "खु": "Kh", "खु.": "Kh.", "खुर्द": "Khurd",
  "बीड": "Beed", "पुणे": "Pune", "मुंबई": "Mumbai", "नागपूर": "Nagpur", "नाशिक": "Nashik", "ठाणे": "Thane",
  "सातारा": "Satara", "सांगली": "Sangli", "कोल्हापूर": "Kolhapur", "सोलापूर": "Solapur", "लातूर": "Latur",
  "जालना": "Jalna", "परभणी": "Parbhani", "हिंगोली": "Hingoli", "नांदेड": "Nanded", "धाराशिव": "Dharashiv",
  "उस्मानाबाद": "Osmanabad", "छत्रपती": "Chhatrapati", "संभाजीनगर": "Sambhajinagar", "अहिल्यानगर": "Ahilyanagar",
  "अहमदनगर": "Ahmednagar", "जळगाव": "Jalgaon", "धुळे": "Dhule", "नंदुरबार": "Nandurbar", "बुलढाणा": "Buldhana",
  "अकोला": "Akola", "अमरावती": "Amravati", "वाशिम": "Washim", "यवतमाळ": "Yavatmal", "वर्धा": "Wardha",
  "भंडारा": "Bhandara", "गोंदिया": "Gondia", "चंद्रपूर": "Chandrapur", "गडचिरोली": "Gadchiroli", "रायगड": "Raigad",
  "रत्नागिरी": "Ratnagiri", "सिंधुदुर्ग": "Sindhudurg", "पालघर": "Palghar", "हवेली": "Haveli", "शिरूर": "Shirur",
  "शिरुर": "Shirur", "बारामती": "Baramati", "इंदापूर": "Indapur", "दौंड": "Daund", "जुन्नर": "Junnar", "खेड": "Khed",
  "मावळ": "Maval", "मुळशी": "Mulshi", "भोर": "Bhor", "वेल्हे": "Velhe", "पुरंदर": "Purandar", "आंबेगाव": "Ambegaon",
  "कराड": "Karad", "वाई": "Wai", "माण": "Man", "फलटण": "Phaltan", "कोरेगाव": "Koregaon", "महाबळेश्वर": "Mahabaleshwar",
  "मिरज": "Miraj", "तासगाव": "Tasgaon", "वाळवा": "Walwa", "शिराळा": "Shirala", "जत": "Jat", "आटपाडी": "Atpadi",
  "करवीर": "Karveer", "कागल": "Kagal", "राधानगरी": "Radhanagari", "पन्हाळा": "Panhala", "शाहूवाडी": "Shahuwadi",
  "गडहिंग्लज": "Gadhinglaj", "चंदगड": "Chandgad", "आजरा": "Ajara", "भुदरगड": "Bhudargad", "हातकणंगले": "Hatkanangale",
  "शिरोळ": "Shirol", "गगनबावडा": "Gaganbawada", "पंढरपूर": "Pandharpur", "बार्शी": "Barshi", "अक्कलकोट": "Akkalkot",
  "माढा": "Madha", "करमाळा": "Karmala", "सांगोला": "Sangola", "मंगळवेढा": "Mangalwedha", "मोहोळ": "Mohol",
  "माळशिरस": "Malshiras", "अंबाजोगाई": "Ambajogai", "आष्टी": "Ashti", "केज": "Kaij", "गेवराई": "Georai",
  "धारूर": "Dharur", "परळी": "Parli", "पाटोदा": "Patoda", "माजलगाव": "Majalgaon", "वडवणी": "Wadwani",
  "कासार": "Kasar", "शिरूरकासार": "Shirur Kasar", "शिरुरकासार": "Shirur Kasar", "श्रीरामपूर": "Shrirampur",
  "संगमनेर": "Sangamner", "कोपरगाव": "Kopargaon", "राहुरी": "Rahuri", "राहाता": "Rahata", "नेवासा": "Newasa",
  "शेवगाव": "Shevgaon", "पाथर्डी": "Pathardi", "पारनेर": "Parner", "श्रीगोंदा": "Shrigonda", "कर्जत": "Karjat",
  "जामखेड": "Jamkhed", "अकोले": "Akole", "नगर": "Nagar", "नं.": "No.", "नं": "No.",
  "कवठेमहांकाळ": "Kavathe Mahankal", "शिरूरअनंतपाळ": "Shirur Anantpal", "मोरगावअर्जुनी": "Morgaon Arjuni",
  "सडकअर्जुनी": "Sadak Arjuni", "जाफ्राबाद": "Jafrabad", "दारव्हा": "Darwha", "भद्रावती": "Bhadravati",
  "रेल्वे": "Railway", "चांदूररेल्वे": "Chandur Railway", "चांदूरबाजार": "Chandur Bazar", "चिखलदरा": "Chikhaldara",
  "त्र्यंबकेश्वर": "Trimbakeshwar", "संगमेश्वर": "Sangameshwar", "जव्हार": "Jawhar", "जळगावजामोद": "Jalgaon Jamod",
  "देऊळगावराजा": "Deulgaon Raja", "सिंदखेडराजा": "Sindkhed Raja", "बार्शीटाकळी": "Barshitakli",
  "अंजनगावसुर्जी": "Anjangaon Surji", "मंगरुळपीर": "Mangrulpir", "वसईविरार": "Vasai Virar", "भिवंडी": "Bhiwandi",
  "ब्रम्हपुरी": "Brahmapuri", "मूर्तिजापूर": "Murtijapur", "कळमेश्वर": "Kalmeshwar",
  "वेंगुर्ला": "Vengurla", "वैभववाडी": "Vaibhavwadi", "सावंतवाडी": "Sawantwadi", "शहर": "City", "ग्रामीण": "Rural",
};

const isConsonant = (c: string) => c in CONSONANTS;

type Unit = { cons: string; vowel: string; inherent: boolean; nasal?: boolean } | { other: string };

/** One word → Latin, lower case. */
function wordToLatin(word: string): string {
  if (word.length > 3 && word.endsWith("नगर")) return wordToLatin(word.slice(0, -3)) + "nagar";
  const chars = [...word.replace(new RegExp(NUKTA, "g"), "")];
  const units: Unit[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (isConsonant(c)) {
      const next = chars[i + 1];
      if (next === VIRAMA) { units.push({ cons: CONSONANTS[c], vowel: "", inherent: false }); i++; }
      else if (next && next in MATRAS) { units.push({ cons: CONSONANTS[c], vowel: MATRAS[next], inherent: false }); i++; }
      else units.push({ cons: CONSONANTS[c], vowel: "a", inherent: true });
    } else if (c in VOWELS) units.push({ cons: "", vowel: VOWELS[c], inherent: false });
    else if (c === "ं" || c === "ँ") {
      const prev = units[units.length - 1];
      if (prev && "cons" in prev) prev.nasal = true; else units.push({ other: "n" });
    }
    else if (c === "ः") units.push({ other: "h" });
    else if (DIGITS.includes(c)) units.push({ other: String(DIGITS.indexOf(c)) });
    else if (c in MATRAS) units.push({ other: MATRAS[c] });
    else units.push({ other: c });
  }

  // Schwa deletion, right to left: drop the word-final inherent "a", and an inherent "a" that sits between a
  // vowel-bearing syllable and a consonant that keeps its vowel (V C[a] C V → V C C V).
  const syl = units.filter((u): u is Extract<Unit, { cons: string }> => "cons" in u);
  const last = syl[syl.length - 1];
  if (syl.length > 1 && last.inherent && last.cons) last.vowel = "";
  for (let i = syl.length - 2; i >= 1; i--) {
    const u = syl[i], prev = syl[i - 1], next = syl[i + 1];
    // A compound joined straight onto a vowel (शिरूर + अनंतपाळ): the joint's schwa goes.
    if (u.inherent && u.cons && !u.nasal && !next.cons && next.vowel === "a") { u.vowel = ""; continue; }
    if (u.inherent && u.cons && !u.nasal && prev.vowel && next.cons && next.vowel && syl.slice(0, i).some((s) => s.vowel)) {
      u.vowel = "";
      i--; // never drop two schwas in a row
    }
  }

  let out = "";
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if ("cons" in u) {
      out += u.cons + (u.nasal && !u.vowel ? "a" : u.vowel);
      if (u.nasal) {
        const next = units[i + 1];
        out += next && "cons" in next && /^(p|b|m)/.test(next.cons) ? "m" : "n";
      }
    } else out += u.other;
  }
  return out.replace(/gav(?![aeiouh])/g, "gaon");
}

const capitalise = (s: string) => s.replace(/(^|[\s(/-])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());

const cache = new Map<string, string>();

/** English spelling of a Marathi place name; text that is already Latin is returned unchanged. */
export function marathiToEnglish(name: string): string {
  const hit = cache.get(name);
  if (hit !== undefined) return hit;
  const result = /[ऀ-ॿ]/.test(name)
    ? name
        .trim()
        .split(/(\s+|[-/(),])/)
        .map((part) => (WORDS[part] ?? (/[ऀ-ॿ]/.test(part) ? capitalise(wordToLatin(part)) : part)))
        .join("")
        .replace(/\s+/g, " ")
    : name;
  cache.set(name, result);
  return result;
}

/** Label for dropdowns: the English name only. */
export const placeLabel = (name: string) => marathiToEnglish(name);
