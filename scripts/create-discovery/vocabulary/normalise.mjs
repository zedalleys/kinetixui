/**
 * normalise.mjs — the PURE half of the purpose vocabulary: text normalisation, and attaching a
 * vocabulary to a corpus.
 *
 * Pure means no `node:fs`. The dev harness runs this exact module in a browser, which cannot import
 * `node:fs` at all, so the file reader lives next door in `load.mjs` and nothing here reaches for it.
 *
 * ## What this file is
 *
 * An ADDITIVE layer. It holds one short sentence per catalogue entry saying what a product team would
 * use that entry *for*, in English and in Arabic, plus a small list of the domain words a team would
 * type instead of the component's own name. It is keyed by the entity keys the corpus already mints
 * (`component:<slug>`, `block:<slug>`, `iot:<Export>`), so it introduces no new identifier for an
 * existing thing.
 *
 * ## What it is NOT
 *
 * It is not canonical metadata. Codex owns `components.manifest.json`, `blocks.manifest.json` and
 * `docs/business-capabilities.json`, and this track edits none of them. M5.52 Track C measured why
 * this file has to exist: a component carries no purpose text anywhere canonical, and the 108
 * `registry/registry.json` descriptions are 98 copies of one provenance sentence. The request to move
 * this text into the manifests is the Codex handoff, not this file.
 *
 * It also confers nothing. A purpose line does not make an entry verified, integrated, published or
 * installable; those come from `verification.json` and the manifests, through `capabilityState`.
 *
 * ## Arabic
 *
 * Arabic is a first-class half of the vocabulary, not a translation pass over the English. A product
 * team in Riyadh or Cairo types `قراءات المستشعرات`, and the engine before this file tokenised that to
 * nothing and then matched all 226 entities — see the baseline in `../evaluation/CRITERIA.md`.
 *
 * Normalisation here is deliberate and bounded:
 *
 * - **tashkeel and tatweel removed** — a reader types `مواعيد`, a writer may store `مَوَاعِيد`.
 * - **alef, ya, ta-marbuta and hamza-carrier forms folded** (`أإآٱ→ا`, `ى→ي`, `ة→ه`, `ؤ→و`, `ئ→ي`),
 *   the standard fold, because these differ by typing habit rather than by meaning.
 * - **the definite article `ال` stripped before the hamza fold, not after.** `المريض → مريض` and
 *   `الحقل → حقل` are the gain. Folding first would turn `ألوان` (colours) into `الوان`, strip the
 *   article and leave `وان`; stripping first leaves it whole, because it never began with `ال`. Both
 *   cases are asserted in the test suite.
 *
 * There is **no stemming**. Arabic broken plurals (`موعد` → `مواعيد`) cannot be stemmed by rule
 * without inventing words, so where singular and plural differ the vocabulary lists both terms
 * explicitly. That is more text and less cleverness, and it is auditable.
 */
/** Arabic letters, excluding the diacritics we strip first. */
const AR_LETTER = "ء-غف-ي";
const TASHKEEL = /[ً-ٰٟۖ-ۭ]/g;
const TATWEEL = /ـ/g;

/** Remove the marks that carry no lexical difference. Runs before anything else looks at a letter. */
export function stripMarks(s) {
  return s.replace(TASHKEEL, "").replace(TATWEEL, "");
}

/** Fold the forms that differ by typing habit rather than meaning. */
export function foldArabic(s) {
  return stripMarks(s)
    .replace(/[أإآٱ]/g, "ا") // أ إ آ ٱ → ا
    .replace(/ى/g, "ي") // ى → ي
    .replace(/ة/g, "ه") // ة → ه
    .replace(/ؤ/g, "و") // ؤ → و
    .replace(/ئ/g, "ي"); // ئ → ي
}

/**
 * Strip the definite article, on a token whose marks are gone but whose hamza is NOT yet folded.
 *
 * The order is what makes this safe. `ألوان` (colours) begins with hamza-on-alef, so it is not `ال`
 * and keeps all five letters; fold first and it becomes `الوان`, the article strips, and the word is
 * `وان`. That over-strip is why a naive rule reaches for a length floor and still loses
 * `الحقل → حقل`. Stripping before the fold needs only a three-letter floor, the shortest real root.
 */
export function stripArabicArticle(token) {
  if (!/^ال/.test(token)) return token;
  const stem = token.slice(2);
  return stem.length >= 3 ? stem : token;
}

/**
 * Words that carry no discriminating purpose. A query is mostly these; keeping them would make every
 * query's unmatched-token list noise, and in `purpose` mode they would dilute the coverage threshold.
 * Intent verbs (`show`, `build`, `need`) are here too: every query has one and no entry is about them.
 */
export const STOPWORDS = new Set([
  // English function words and intent verbs
  "a", "an", "the", "of", "for", "to", "in", "on", "with", "and", "or", "my", "our", "your", "this",
  "that", "is", "are", "be", "it", "as", "at", "by", "from", "how", "i", "we", "you", "want", "need",
  "show", "display", "use", "using", "make", "build", "create", "add", "new", "when", "where", "some",
  // Arabic function words and intent verbs, already folded
  "في", "من", "علي", "عن", "الي", "مع", "و", "او", "هذا", "هذه", "ذلك", "التي", "الذي", "عند", "لدي",
  "كل", "ما", "هل", "ان", "له", "لها", "يكون", "تكون", "بعد", "قبل", "عرض", "اعرض", "اريد", "احتاج",
  "استخدم", "انشاء", "جديد", "جديده", "عندما", "يتم", "بين",
]);

/**
 * Tokenise a query or a field. Latin and Arabic both survive; everything else separates.
 *
 * The pre-existing tokeniser split on `[^a-z0-9]+`, which turned an Arabic query into zero tokens —
 * and a zero-token query matched every entity. The fix is in two halves: Arabic tokenises here, and
 * `normaliseQuery` now refuses a non-empty query that still yields no tokens instead of matching all.
 */
export function tokenizeMultilingual(s) {
  return stripMarks(String(s ?? "").toLowerCase())
    .split(new RegExp(`[^a-z0-9${AR_LETTER}\u0623\u0625\u0622\u0671\u0649\u0629\u0624\u0626]+`))
    .filter(Boolean)
    .map(stripArabicArticle) // before the fold: see stripArabicArticle
    .map(foldArabic);
}

/**
 * The singular forms a query token could be the regular plural of, most specific first.
 *
 * This exists because prefix matching is one-directional — the query token must be a prefix of a field
 * token — so a reader typing the plural of a thing cannot reach the entity named after its singular:
 * `alerts` does not match the component titled `Alert`, and `تنبيهات` does not match `تنبيه`.
 *
 * It is applied to the QUERY token only, never to a field token. 96 tokens in this corpus end in `s`
 * with a stem that is not itself a token (`access`, `success`, `pass`, `across`), so folding the corpus
 * would corrupt them. Folding the query is safe because a fold that hits nothing simply does not match.
 *
 * Regular plurals only. Arabic broken plurals (`موعد` / `مواعيد`) cannot be related by rule without
 * inventing words, so a vocabulary still lists both forms — see `arabic-search-normalisation-rules`.
 */
export function singularCandidates(token) {
  const out = [];
  const push = (stem) => { if (stem.length >= 3 && !out.includes(stem)) out.push(stem); };
  if (token.endsWith("\u0627\u062a")) push(token.slice(0, -2)); // Arabic sound plural -āt
  if (token.endsWith("es")) push(token.slice(0, -2));
  if (token.endsWith("s")) push(token.slice(0, -1));
  return out;
}

/** Query tokens: tokenised, then stopwords dropped. Content tokens are what coverage is measured over. */
export function contentTokens(s) {
  return tokenizeMultilingual(s).filter((t) => !STOPWORDS.has(t));
}

/**
 * Attach the vocabulary to a corpus. Returns a NEW corpus object; the input is not mutated, so a test
 * can hold a vocabulary-free corpus and a vocabulary-bearing one at the same time and compare them.
 *
 * A vocabulary key that names no entity is an error, not a warning: it means the catalogue moved and
 * the vocabulary is describing something that is not there any more.
 *
 * `vocabulary` is required rather than defaulted, because a default would mean reading a file, and
 * this module has to stay runnable in the browser the dev harness uses.
 */
export function withPurpose(corpus, vocabulary) {
  const known = new Set(corpus.entities.map((e) => e.key));
  const orphans = Object.keys(vocabulary.entries).filter((k) => !known.has(k));
  if (orphans.length) throw new Error(`purpose vocabulary describes ${orphans.length} entity/entities that are not in the corpus: ${orphans.slice(0, 5).join(", ")}`);
  return { ...corpus, purpose: vocabulary };
}

/** Coverage of the vocabulary over a corpus, by entity kind. Reported, never asserted as complete. */
export function purposeCoverage(corpus) {
  const vocab = corpus.purpose?.entries ?? {};
  const by = {};
  for (const e of corpus.entities) {
    const k = e.kind;
    by[k] = by[k] ?? { total: 0, covered: 0, en: 0, ar: 0 };
    by[k].total += 1;
    const v = vocab[e.key];
    if (v) by[k].covered += 1;
    if (v?.en?.purpose) by[k].en += 1;
    if (v?.ar?.purpose) by[k].ar += 1;
  }
  return by;
}
