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

const FAQ = [
  [/\bcamera\b|webcam|ánh sáng|lighting/iu,
    'Keep your full hand in the frame and place a light in front of you. Hold each sign steady for about a second.',
    'Giữ cả bàn tay trong khung hình, đặt nguồn sáng phía trước và giữ yên ký hiệu khoảng một giây.'],
  [/\b[jz]\b/iu,
    'J and Z use motion. See the alphabet guide for the starting handshape and trace the letter in the air.',
    'J và Z có chuyển động. Xem tư thế tay ban đầu trong bảng hướng dẫn rồi vẽ chữ trong không khí.'],
  [/accuracy|score|distance|result|điểm|chính xác|kết quả|khoảng cách/iu,
    'Accuracy is the percentage of attempts marked correct. A smaller distance means the handshape is closer to the reference sample.',
    'Độ chính xác là tỷ lệ lượt được chấm đúng. Khoảng cách càng nhỏ thì tư thế tay càng giống mẫu.'],
];

export function mockCoachReply({ messages, context = {} }) {
  const vi = context.lang === 'vi';
  const question = messages.findLast(message => message.role === 'user')?.content ?? '';
  const faq = FAQ.find(([pattern]) => pattern.test(question));
  if (faq) return faq[vi ? 2 : 1];

  const weakLetters = [...new Set((context.weakLetters ?? []).filter(letter => /^[A-Z]$/.test(letter)))];
  if (weakLetters.length && /review|weak|practice|ôn|yếu|luyện/iu.test(question)) {
    const letters = weakLetters.join(', ');
    return vi ? 'Hãy bắt đầu ôn các chữ ' + letters + '. So sánh tay của bạn với mẫu rồi giữ yên từng ký hiệu.'
      : 'Start by reviewing ' + letters + '. Compare your hand with the reference, then hold each sign steady.';
  }
  return vi ? 'Mở Hướng dẫn để xem tư thế tay ASL. Hãy tập từng chữ trước khi ghép thành từ.'
    : 'Open the Guide to see ASL handshapes. Practice one letter at a time before spelling a word.';
}
