import { describe, expect, it } from 'vitest';
import { generateChatCompletion, type ChatMessage } from '../services/llmService.js';

const showroomContext = `Mode: public. Use only the verified context below.

Source 1: showroom-guide.pdf | faq | customer_service | score 1.000
Store location: Jaipur showroom. Address: MI Road, Jaipur. Phone number: +91 141 400 1111.

---

Source 2: showroom-guide.pdf | faq | customer_service | score 1.000
Store location: Delhi showroom. Address: South Extension, New Delhi. Phone number: +91 11 4000 2222.`;

function messagesFor(message: string): ChatMessage[] {
  return [
    { role: 'system', content: 'You are Sunaar Bot. Use verified company context only.' },
    { role: 'system', content: showroomContext },
    { role: 'user', content: message }
  ];
}

describe('llm service deterministic showroom answers', () => {
  it('formats professional English showroom answers from verified sources', async () => {
    const answer = await generateChatCompletion(messagesFor('Where are all Sunaar showrooms located?'));

    expect(answer).toContain("Here are Sunaar's showroom locations");
    expect(answer).toContain('1. Jaipur showroom');
    expect(answer).toContain('Address: MI Road, Jaipur');
    expect(answer).toContain('Phone: +91 141 400 1111');
    expect(answer).toContain('2. Delhi showroom');
    expect(answer).not.toContain('Source:');
    expect(answer).not.toContain('I do not have enough verified company data');
  });

  it('uses a Hinglish opening when the customer asks in Hinglish', async () => {
    const answer = await generateChatCompletion(messagesFor('Sunaar ke sare showrooms kaha hain?'));

    expect(answer).toContain('Sunaar ke showrooms yahan hain:');
    expect(answer).toContain('Jaipur showroom');
    expect(answer).toContain('Delhi showroom');
    expect(answer).not.toContain('Source:');
  });

  it('treats Hinglish showroom detail requests as showroom list questions', async () => {
    const answer = await generateChatCompletion(messagesFor('Muj showroom ki detail batao'));

    expect(answer).toContain('Sunaar ke showrooms yahan hain:');
    expect(answer).toContain('1. Jaipur showroom');
    expect(answer).toContain('2. Delhi showroom');
    expect(answer).toContain('Phone: +91 11 4000 2222');
  });

  it('treats city plus showrooms plus batao as a list answer', async () => {
    const answer = await generateChatCompletion(messagesFor('delhi ke showrooms batao'));

    expect(answer).toContain('Sunaar ke showrooms yahan hain:');
    expect(answer).not.toContain('Jaipur showroom');
    expect(answer).toContain('1. Delhi showroom');
    expect(answer).toContain('Phone: +91 11 4000 2222');
  });

  it('answers owner-confirmed making charges in direct customer language', async () => {
    const answer = await generateChatCompletion([
      { role: 'system', content: 'You are Sunaar Bot. Use verified company context only.' },
      {
        role: 'system',
        content: `Mode: public. Use only the verified context below.

Source 1: sunaar-public-making-charges-website.txt | Store/showroom information | Public customer support | score 1.000
Source: Sunaar owner confirmed answer style
Q: Making charges puchhne par short answer kya dena hai?
A: Sunaar pe sab gold jewellery par 0% making charges hai - har customer ko, koi scheme zaroori nahi. Aapko gold weight, current gold rate, GST, and selected product ke hisaab se final bill confirm karna hota hai.`
      },
      { role: 'user', content: '0 making charges kis par hai?' }
    ]);

    expect(answer).toContain('0% making charges');
    expect(answer).toContain('sab customers');
    expect(answer).toContain('koi scheme');
    expect(answer).not.toContain('website par');
    expect(answer).not.toContain('Source:');
  });
});
