const test = require('node:test');
const assert = require('node:assert/strict');
const { prepareChat } = require('./coach');

test('Coach validates message counts, roles, lengths and context', () => {
    const message = { role: 'user', content: 'How do I sign A?' };
    assert.equal(prepareChat({ messages: [] }), null);
    assert.equal(prepareChat({ messages: Array(13).fill(message) }), null);
    assert.equal(prepareChat({ messages: [{ ...message, role: 'system' }] }), null);
    assert.equal(prepareChat({ messages: [{ ...message, content: 'a'.repeat(1001) }] }), null);
    assert.equal(prepareChat({ messages: [message], context: { lang: 'fr' } }), null);
    assert.ok(prepareChat({ messages: Array(12).fill({ ...message, content: 'a'.repeat(1000) }) }));
});

test('Coach language and scope stay in the system prompt and context travels as data', () => {
    const message = { role: 'user', content: 'Làm chữ A thế nào?', extra: 'ignored' };
    const chat = prepareChat({ messages: [message], context: { lang: 'vi', page: '/learn', weakLetters: ['A'] } });
    assert.match(chat.system, /Reply in Vietnamese/);
    assert.match(chat.system, /ASL fingerspelling/);
    assert.match(chat.messages[0].content, /"weakLetters":\["A"\]/);
    assert.deepEqual(chat.messages[1], { role: message.role, content: message.content });
});

test('toGemini maps roles and system prompt to Gemini format', () => {
    const { toGemini } = require('./coach');
    const body = toGemini({ system: 'S', messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] });
    assert.deepEqual(body.systemInstruction, { parts: [{ text: 'S' }] });
    assert.deepEqual(body.contents.map(c => c.role), ['user', 'model']);
    assert.equal(body.contents[1].parts[0].text, 'yo');
});
