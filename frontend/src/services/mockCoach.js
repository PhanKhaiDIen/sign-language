import { STRINGS } from '../i18n/strings.js';
import { MOTION_LETTERS } from '../utils/letters.js';

export function validChat(body) {
  const { messages, context = {} } = body ?? {};
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12 ||
      messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim() || [...message.content].length > 1000)) return false;
  if (!context || typeof context !== 'object' || Array.isArray(context)) return false;
  const { page, lang = 'en', weakLetters = [] } = context;
  return (page === undefined || typeof page === 'string') && ['en', 'vi'].includes(lang) &&
    Array.isArray(weakLetters) && weakLetters.every(letter => typeof letter === 'string');
}

// Trích chữ cái đơn A–Z khi người dùng hỏi cách làm một chữ cụ thể (vd "How do I sign R?", "Cách làm chữ M", "chữ A").
// Tránh bắt nhầm từ tiếng Anh thông thường như "a" hoặc "I" trong câu hỏi chung.
export function extractAskedLetter(question) {
  if (typeof question !== 'string') return null;
  const q = question.trim();
  if (!q) return null;

  // Nếu nhắc đồng thời cả J và Z thì để FAQ chung về chữ chuyển động trả lời
  if (/\bj\b.*\bz\b|\bz\b.*\bj\b/iu.test(q)) return null;

  const patterns = [
    // Câu chỉ gồm 1 chữ cái (vd "R?", "M", "'A'")
    /^\s*["'“”‘’]?([a-z])["'“”‘’]?\s*[?!.]*\s*$/iu,
    // Tiếng Việt: "chữ M", "chữ cái A", "ký hiệu R", "ký tự B"
    /(?:chữ(?:\s+cái)?|ký\s+hiệu|ký\s+tự)\s+["'“”‘’]?([a-z])["'“”‘’]?(?=[\s?!.,:;)]|$)/iu,
    // Tiếng Anh rõ nghĩa: "letter R", "the letter A"
    /\bletter\s+["'“”‘’]?([a-z])["'“”‘’]?(?=[\s?!.,:;)]|$)/iu,
    // Động từ kèm chữ trong ngoặc kép: sign "A", make 'I'
    /\b(?:sign|make|form|show|practice|fingerspell|do)\s+["'“”‘’]([a-z])["'“”‘’]/iu,
    // Động từ kèm chữ ở cuối vế hoặc trước in/asl/please/correctly: "How do I sign R?", "How to make I in ASL?"
    /\b(?:sign|make|form|show|practice|fingerspell)\s+([a-z])(?=\s*(?:[?!.,:;)]|$|\bin\b|\basl\b|\bplease\b|\bcorrectly\b|\bproperly\b|\bwith\b))/iu,
  ];

  for (const pattern of patterns) {
    const match = q.match(pattern);
    if (match?.[1]) return match[1].toUpperCase();
  }
  return null;
}

const FAQ = [
  [/\bcamera\b|webcam|ánh sáng|lighting/iu,
    'Keep your full hand in the frame and place a light in front of you. Hold each sign steady for about a second.',
    'Giữ cả bàn tay trong khung hình, đặt nguồn sáng phía trước và giữ yên ký hiệu khoảng một giây.'],
  [/\b[jz]\b/iu,
    'J and Z use motion. See the alphabet guide for the starting handshape and trace the letter in the air.',
    'J và Z có chuyển động. Xem tư thế tay ban đầu trong bảng hướng dẫn rồi vẽ chữ trong không khí.'],
  [/accuracy|score|distance|result|điểm|chính xác|kết quả|khoảng cách/iu,
    'Accuracy is the percentage of attempts marked correct. A higher match score (smaller distance) means your handshape is closer to the reference sample.',
    'Độ chính xác là tỷ lệ lượt được chấm đúng. Độ khớp càng cao (khoảng cách càng nhỏ) thì tư thế tay càng giống mẫu.'],
];

export function mockCoachReply({ messages, context = {} }) {
  const lang = context.lang === 'vi' ? 'vi' : 'en';
  const vi = lang === 'vi';
  const question = messages.findLast(message => message.role === 'user')?.content ?? '';

  const askedLetter = extractAskedLetter(question);
  if (askedLetter) {
    const hint = STRINGS[lang]?.voice?.hints?.[askedLetter];
    if (hint) {
      if (MOTION_LETTERS.includes(askedLetter)) {
        return vi
          ? `Chữ ${askedLetter}: ${hint} Vì ${askedLetter} là chữ có chuyển động tay, camera chưa chấm tĩnh được — bạn có thể xem minh hoạ chi tiết trong trang Hướng dẫn.`
          : `For ${askedLetter}: ${hint} Since ${askedLetter} uses hand motion, the camera does not score it as a static pose yet — check the Guide for the full illustration.`;
      }
      return vi
        ? `Chữ ${askedLetter}: ${hint} Giữ bàn tay ngay giữa khung camera khoảng 1 giây và đặt nguồn sáng phía trước để máy nhận diện chuẩn hơn.`
        : `For ${askedLetter}: ${hint} Keep your hand centered in the camera frame for about a second with even lighting in front of you.`;
    }
  }

  const faq = FAQ.find(([pattern]) => pattern.test(question));
  if (faq) return faq[vi ? 2 : 1];

  const weakLetters = [...new Set((context.weakLetters ?? []).filter(letter => /^[A-Z]$/.test(letter)))];
  if (weakLetters.length && /review|weak|practice|ôn|yếu|luyện/iu.test(question)) {
    const letters = weakLetters.join(', ');
    return vi ? 'Hãy bắt đầu ôn các chữ ' + letters + '. So sánh tay của bạn với mẫu rồi giữ yên từng ký hiệu.'
      : 'Start by reviewing ' + letters + '. Compare your hand with the reference, then hold each sign steady.';
  }
  return vi ? 'Mở Hướng dẫn để xem tư thế tay ASL. Bạn cũng có thể hỏi cách làm bất kỳ chữ nào (ví dụ: “Cách làm chữ R?”).'
    : 'Open the Guide to see ASL handshapes. You can also ask how to sign any letter (for example: “How do I sign R?”).';
}
