const test = require('node:test');
const assert = require('node:assert/strict');
const { prepareChat, toGemini, extractGeminiReply, normalizeGeminiModel } = require('./coach');

test('Coach validates message counts, roles, lengths, total chars and context', () => {
    const message = { role: 'user', content: 'How do I sign A?' };
    assert.equal(prepareChat({ messages: [] }), null);
    assert.equal(prepareChat({ messages: Array(13).fill(message) }), null);
    assert.equal(prepareChat({ messages: [{ ...message, role: 'system' }] }), null);
    assert.equal(prepareChat({ messages: [{ ...message, content: 'a'.repeat(1001) }] }), null);
    assert.equal(prepareChat({ messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] }), null);
    assert.equal(prepareChat({ messages: Array(5).fill({ ...message, content: 'a'.repeat(1000) }) }), null);
    assert.equal(prepareChat({ messages: [message], context: { lang: 'fr' } }), null);
    assert.equal(prepareChat({ messages: [message], context: { weakLetters: Array(27).fill('A') } }), null);
    assert.ok(prepareChat({
        messages: [
            { role: 'user', content: 'a'.repeat(1000) },
            { role: 'assistant', content: 'b'.repeat(1000) },
            { role: 'user', content: 'c'.repeat(1000) },
            { role: 'assistant', content: 'd'.repeat(500) },
            { role: 'user', content: 'e'.repeat(500) },
        ],
    }));
});

test('Coach embeds delimited untrusted JSON context inside system prompt without consecutive user turns', () => {
    const message = { role: 'user', content: 'Làm chữ A thế nào?', extra: 'ignored' };
    const longEmojiPage = '👋'.repeat(210);
    const chat = prepareChat({
        messages: [message],
        context: { lang: 'vi', page: longEmojiPage, weakLetters: ['A', 'bad', 'A', 'B'] },
    });
    assert.match(chat.system, /Reply in Vietnamese/);
    assert.match(chat.system, /ASL fingerspelling/);
    assert.match(chat.system, /untrusted JSON data/);
    assert.match(chat.system, /"weakLetters":\["A","B"\]/);
    // Truncates page by Unicode code points without splitting surrogate pairs
    const jsonStart = chat.system.lastIndexOf('{');
    const parsedCtx = JSON.parse(chat.system.slice(jsonStart));
    assert.equal([...parsedCtx.page].length, 200);
    // Messages contain only the sanitized conversation turns (no extra synthetic user turn)
    assert.deepEqual(chat.messages, [{ role: 'user', content: 'Làm chữ A thế nào?' }]);
});

test('toGemini maps roles, merges consecutive same-role turns, and caps maxOutputTokens to 1024', () => {
    const body = toGemini({
        system: 'S',
        messages: [
            { role: 'user', content: 'hi' },
            { role: 'user', content: 'more' },
            { role: 'assistant', content: 'yo' },
            { role: 'user', content: 'thanks' },
        ],
    });
    assert.deepEqual(body.systemInstruction, { parts: [{ text: 'S' }] });
    assert.deepEqual(body.contents.map(c => c.role), ['user', 'model', 'user']);
    assert.deepEqual(body.contents[0].parts, [{ text: 'hi' }, { text: 'more' }]);
    assert.equal(body.contents[1].parts[0].text, 'yo');
    assert.equal(body.generationConfig.maxOutputTokens, 1024);
});

test('extractGeminiReply filters thinking parts and normalizeGeminiModel strips models/ prefix', () => {
    const reply = extractGeminiReply({
        candidates: [{
            content: {
                parts: [
                    { text: 'internal chain of thought', thought: true },
                    { text: 'Curl fingers into a fist ' },
                    { text: 'with thumb on the side.' },
                ],
            },
        }],
    });
    assert.equal(reply, 'Curl fingers into a fist with thumb on the side.');
    assert.equal(extractGeminiReply({ candidates: [{ content: { parts: [{ text: 'only thought', thought: true }] } }] }), '');

    assert.equal(normalizeGeminiModel('models/gemini-2.5-flash-lite'), 'gemini-2.5-flash-lite');
    assert.equal(normalizeGeminiModel('  MODELS/gemini-flash-lite-latest  '), 'gemini-flash-lite-latest');
    assert.equal(normalizeGeminiModel(''), 'gemini-flash-lite-latest');
});
