/* ───── لعبة «اسم، حيوان، نبات، جماد»: الأنواع والحروف الجاهزة ───── */

export interface NameCategory {
  name: string;
  emoji: string;
}

/** الأنواع الجاهزة (المذيع يقدر يكتب أي نوع ثاني من عنده) */
export const NAME_CATEGORIES: NameCategory[] = [
  { name: "اسم ولد", emoji: "👦" },
  { name: "اسم بنت", emoji: "👧" },
  { name: "حيوان", emoji: "🦁" },
  { name: "نبات", emoji: "🌿" },
  { name: "جماد", emoji: "🪨" },
  { name: "دولة", emoji: "🌍" },
  { name: "دولة عربية", emoji: "🕌" },
  { name: "مدينة", emoji: "🏙️" },
  { name: "عاصمة", emoji: "🏛️" },
  { name: "فاكهة", emoji: "🍎" },
  { name: "خضار", emoji: "🥕" },
  { name: "أكلة", emoji: "🍲" },
  { name: "حلويات", emoji: "🍰" },
  { name: "مشروب", emoji: "🥤" },
  { name: "مهنة", emoji: "👷" },
  { name: "لون", emoji: "🎨" },
  { name: "طير", emoji: "🦅" },
  { name: "حشرة", emoji: "🐞" },
  { name: "حيوان بحري", emoji: "🐠" },
  { name: "عضو في الجسم", emoji: "🫀" },
  { name: "شي في البيت", emoji: "🏠" },
  { name: "شي في المطبخ", emoji: "🍳" },
  { name: "شي في المدرسة", emoji: "🏫" },
  { name: "شي في السيارة", emoji: "🚗" },
  { name: "شي في البحر", emoji: "🌊" },
  { name: "شي يطير", emoji: "🪁" },
  { name: "لبس", emoji: "👕" },
  { name: "أداة", emoji: "🔧" },
  { name: "رياضة", emoji: "⚽" },
  { name: "لاعب كرة", emoji: "🏃" },
  { name: "نادي كرة", emoji: "🏟️" },
  { name: "ماركة", emoji: "🏷️" },
  { name: "ماركة سيارة", emoji: "🚘" },
  { name: "وسيلة نقل", emoji: "🚆" },
  { name: "تطبيق", emoji: "📱" },
  { name: "لعبة فيديو", emoji: "🎮" },
  { name: "مسلسل", emoji: "📺" },
  { name: "فلم", emoji: "🎬" },
  { name: "مطرب أو مطربة", emoji: "🎤" },
  { name: "شخصية مشهورة", emoji: "⭐" },
  { name: "شخصية كرتون", emoji: "🧸" },
  { name: "سورة قرآن", emoji: "📖" },
  { name: "نبي أو صحابي", emoji: "🕋" },
  { name: "شهر أو يوم", emoji: "📅" },
  { name: "شي في الفضاء", emoji: "🪐" },
  { name: "آلة موسيقية", emoji: "🎸" },
  { name: "مادة دراسية", emoji: "📚" },
  { name: "صفة حلوة", emoji: "💖" },
  { name: "صفة شينة", emoji: "😤" },
  { name: "فعل", emoji: "🏃‍♂️" },
  { name: "شي يتاكل", emoji: "😋" },
  { name: "شي في السوق", emoji: "🛒" },
  { name: "شي في المستشفى", emoji: "🏥" },
  { name: "مكان سياحي", emoji: "🗺️" },
  { name: "معلم مشهور", emoji: "🗼" },
  { name: "شي بارد", emoji: "🧊" },
  { name: "شي حار", emoji: "🔥" },
  { name: "شي ناعم", emoji: "🪶" },
  { name: "شي في الحديقة", emoji: "🌳" },
  { name: "شي في الحمام", emoji: "🛁" },
  { name: "عطر أو ريحة", emoji: "🌸" },
  { name: "اسم عائلة", emoji: "👨‍👩‍👧" },
  { name: "لقب أو كنية", emoji: "🏷️" },
  { name: "كلمة إنجليزية", emoji: "🔠" },
];

/** الحروف (بدون الحروف الصعبة جدًا) */
export const NAME_LETTERS = ["أ", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "هـ", "و", "ي"];

/** حروف سهلة للتحدي العشوائي (تنفع لأغلب الأنواع) */
export const EASY_LETTERS = ["أ", "ب", "ت", "ج", "ح", "خ", "د", "ر", "ز", "س", "ش", "ص", "ط", "ع", "ف", "ق", "ك", "ل", "م", "ن", "هـ", "و", "ي"];

/** تحديات جاهزة: كل نوع مع كل حرف سهل */
export const NAME_PRESETS: Array<{ category: string; emoji: string; letter: string }> = NAME_CATEGORIES.flatMap((category) =>
  EASY_LETTERS.map((letter) => ({ category: category.name, emoji: category.emoji, letter })),
);

export const emojiForCategory = (name: string) => NAME_CATEGORIES.find((category) => category.name === name.trim())?.emoji ?? "✨";

/** اسم الحرف بالكلام (ر ← الراء) */
const LETTER_NAMES: Record<string, string> = {
  "ا": "الألف", "أ": "الألف", "إ": "الألف", "آ": "الألف", "ٱ": "الألف", "ء": "الهمزة",
  "ب": "الباء", "ت": "التاء", "ث": "الثاء", "ج": "الجيم", "ح": "الحاء", "خ": "الخاء",
  "د": "الدال", "ذ": "الذال", "ر": "الراء", "ز": "الزاي", "س": "السين", "ش": "الشين",
  "ص": "الصاد", "ض": "الضاد", "ط": "الطاء", "ظ": "الظاء", "ع": "العين", "غ": "الغين",
  "ف": "الفاء", "ق": "القاف", "ك": "الكاف", "ل": "اللام", "م": "الميم", "ن": "النون",
  "ه": "الهاء", "هـ": "الهاء", "ة": "التاء المربوطة", "و": "الواو", "ؤ": "الواو",
  "ي": "الياء", "ى": "الياء", "ئ": "الياء",
};

export const letterName = (letter: string) => LETTER_NAMES[letter.trim()] ?? LETTER_NAMES[letter.trim().charAt(0)] ?? `«${letter}»`;
