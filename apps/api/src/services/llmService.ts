import { config } from '../config.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function generateChatCompletion(messages: ChatMessage[]) {
  if (config.AI_PROVIDER === 'ollama') {
    try {
      const response = await fetch(`${config.OLLAMA_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: config.AI_CHAT_MODEL,
          stream: false,
          options: {
            temperature: 0.2
          },
          messages
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama chat provider failed: ${response.status}`);
      }

      const payload = (await response.json()) as { message?: { content?: string } };
      if (payload.message?.content) return payload.message.content;
    } catch {
      return deterministicFallback(messages);
    }
  }

  if (config.AI_PROVIDER === 'openai' && config.AI_API_KEY) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.AI_API_KEY}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: config.AI_CHAT_MODEL,
        temperature: 0.2,
        messages
      })
    });

    if (!response.ok) {
      throw new Error(`Chat provider failed: ${response.status}`);
    }

    const payload = (await response.json()) as { choices: Array<{ message: { content: string } }> };
    return payload.choices[0]?.message.content ?? '';
  }

  if (config.AI_PROVIDER === 'gemini' && config.GEMINI_API_KEY) {
    const model = config.AI_CHAT_MODEL.startsWith('gemini') ? config.AI_CHAT_MODEL : 'gemini-2.5-flash';
    const system = messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n');
    const contents = messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }]
      }));
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': config.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          contents,
          generationConfig: {
            temperature: config.RAG_LLM_TEMPERATURE
          }
        })
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini chat provider failed: ${response.status}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? '';
  }

  return deterministicFallback(messages);
}

function deterministicFallback(messages: ChatMessage[]) {
  const user = [...messages].reverse().find((message: ChatMessage) => message.role === 'user')?.content ?? '';
  const context = [...messages].reverse().find((message) => message.role === 'system' && message.content.includes('Source 1:'))?.content ?? '';
  const sources = extractSources(context);

  if (!sources.length) {
    return 'I do not have enough verified company data to answer this accurately.';
  }

  const selectedSources = isShowroomListQuestion(user) ? sources : sources.slice(0, 1);
  if (isShowroomListQuestion(user)) {
    return formatShowroomListAnswer(user, selectedSources);
  }

  const faqAnswer = extractFaqAnswer(selectedSources[0]?.content ?? '');
  const tailoredFaqAnswer = faqAnswer ? tailorFaqAnswer(user, faqAnswer, selectedSources[0]?.content ?? '') : null;
  const usefulLines = tailoredFaqAnswer ? [tailoredFaqAnswer] : selectedSources.flatMap((source) => selectRelevantLines(source.content, user));

  return usefulLines
    .map(cleanAnswerLine)
    .filter(Boolean)
    .slice(0, 6)
    .join('\n');
}

function extractSources(context: string) {
  return context
    .split(/\n\n---\n\n/g)
    .map((block) => {
      const lines = block.split('\n');
      const header = lines.find((line) => line.startsWith('Source '))?.trim();
      const content = lines.filter((line) => !line.startsWith('Source ') && !line.startsWith('Mode:')).join('\n').trim();
      return header && content ? { header, content } : null;
    })
    .filter((source): source is { header: string; content: string } => Boolean(source));
}

function selectRelevantLines(content: string, question: string) {
  const lines = content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !isMetadataLine(line));
  const terms = question
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((term) => term.length > 2)
    .filter((term) => !genericQuestionTerms.has(term)) ?? [];
  const selected = new Set<number>();

  lines.forEach((line, index) => {
    const lower = line.toLowerCase();
    if (terms.some((term) => lower.includes(term))) {
      selected.add(index);
      if (index + 1 < lines.length) selected.add(index + 1);
      if (index + 2 < lines.length) selected.add(index + 2);
    }
  });

  const relevant = [...selected].sort((a, b) => a - b).map((index) => lines[index]);
  return (relevant.length ? relevant : lines).map(cleanAnswerLine).filter(Boolean).slice(0, 8);
}

function formatSourceHeader(header: string) {
  return header.replace(/^Source \d+:\s*/i, '').split('|')[0]?.trim() || header;
}

function isShowroomListQuestion(text: string) {
  const normalized = normalizeQuestionText(text);
  const hasShowroom = /\b(showroom|showrooms|store|stores|branch|branches)\b/.test(normalized);
  const hasKnownLocation = hasKnownShowroomLocation(normalized);
  const asksLocation =
    /\b(kaha|kahan|where|location|locations|address|addresses|detail|details|info|information|list|all|sare|saare|sab|kaun|kon|batao|btao|dikhao|show)\b/.test(normalized) ||
    normalized.includes('kaha kaha');
  return (hasShowroom && (asksLocation || hasKnownLocation)) || (asksLocation && hasKnownLocation);
}

function formatShowroomListAnswer(user: string, sources: Array<{ header: string; content: string }>) {
  const showrooms = sources.flatMap((source) => extractShowrooms(source.content));
  const locationTerms = showroomLocationTerms(user);
  const scopedShowrooms = locationTerms.length
    ? showrooms.filter((showroom) => {
        const text = `${showroom.name} ${showroom.address}`.toLowerCase();
        return locationTerms.some((term) => text.includes(term));
      })
    : showrooms;
  const unique = [...new Map(scopedShowrooms.map((showroom) => [showroom.name.toLowerCase(), showroom])).values()];
  const hinglish = prefersHindiOrHinglish(user);
  const heading = hinglish
    ? 'Sunaar ke showrooms yahan hain:'
    : "Here are Sunaar's showroom locations:";

  if (!unique.length) {
    return [
      hinglish ? 'Is location ke showroom details abhi clearly available nahi hain. Current details ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.' : 'Showroom details for this location are not clearly available yet. For current details, please call or WhatsApp Sunaar at +91 7028970289.'
    ].join('\n');
  }

  return [
    heading,
    '',
    ...unique.map((showroom, index) => `${index + 1}. ${showroom.name}\n   Address: ${showroom.address}\n   Phone: ${showroom.phone}`)
  ].join('\n');
}

function tailorFaqAnswer(question: string, answer: string, content: string) {
  const normalized = normalizeQuestionText(question);
  const lowerContent = content.toLowerCase();
  const hinglish = prefersHindiOrHinglish(question);

  if (/\b(making|charges?|charge|0|zero|bhandhan|scheme|membership)\b/.test(normalized) && /0\s*% making charges/i.test(answer)) {
    const asksZeroOrScheme = /\b(0|zero|scheme|membership|bhandhan|join|zaroori|required|sab|all|kis|kisko|free)\b/.test(normalized);
    if (!asksZeroOrScheme && /\b(kya|what|meaning|matlab|charges?|charge)\b/.test(normalized)) {
      return hinglish
        ? 'Making charges jewellery banane/design/labour ki cost hoti hai. Sunaar pe gold jewellery par 0% making charges hai, sab customers ke liye. Final bill gold weight, current gold rate, GST, purity, aur selected design ke hisaab se confirm hota hai.'
        : 'Making charges are the jewellery making, design, and labour cost. At Sunaar, gold jewellery has 0% making charges for every customer. The final bill depends on gold weight, current gold rate, GST, purity, and the selected design.';
    }
    return hinglish
      ? 'Sunaar pe saari gold jewellery par 0% making charges hai. Ye sab customers ke liye hai; koi scheme, membership, ya Bhandhan join karna zaroori nahi. Final bill gold weight, current gold rate, GST, purity, aur selected design ke hisaab se confirm hota hai.'
      : 'Sunaar has 0% making charges on all gold jewellery for every customer. No scheme, membership, or Bhandhan enrollment is required. The final bill still depends on gold weight, current gold rate, GST, purity, and the selected design.';
  }

  if (/\b(diamond|50|discount|off)\b/.test(normalized) && /\bdiamond\b/.test(lowerContent)) {
    if (/\b(certificate|certification|certified|real|original|quality|clarity|carat|karat|cut|colour|color|igi|gia)\b/.test(normalized)) {
      return hinglish
        ? 'Diamond jewellery ki quality, certificate, carat, setting, aur product details item-wise confirm hote hain. Product photo/code ke saath showroom ya WhatsApp par confirm karein: +91 7028970289.'
        : 'Diamond jewellery quality, certificate, carat, setting, and product details are confirmed item-wise. Please confirm with the product photo/code at the showroom or on WhatsApp: +91 7028970289.';
    }
    return hinglish
      ? 'Website par diamond jewellery ke liye Flat 50% Off mention hai, lekin discount ka exact base online clearly publish nahi hai. Diamond-specific current offer, eligibility, aur final pricing showroom ya WhatsApp par confirm karna best rahega.'
      : 'The website mentions Flat 50% Off on diamond jewellery, but the exact discount base is not clearly published online. For diamond-specific current offer terms, eligibility, and final pricing, please confirm with the showroom or on WhatsApp.';
  }

  if (/\b(price|pricing|final|bill|gst|rate|weight)\b/.test(normalized) && /\b(gold|jewellery|jewelry|chain|ring|bracelet|necklace)\b/.test(normalized)) {
    return hinglish
      ? 'Gold jewellery ka final bill gold weight, current gold rate, GST, purity, aur selected design par depend karta hai. Sunaar pe gold jewellery par 0% making charges hai, isliye product ka exact final amount showroom quotation se confirm hota hai.'
      : 'The final bill for gold jewellery depends on gold weight, current gold rate, GST, purity, and the selected design. Sunaar has 0% making charges on gold jewellery, so the exact final amount should be confirmed through a showroom quotation.';
  }

  return answer;
}

function extractShowrooms(content: string) {
  const showrooms: Array<{ name: string; address: string; phone: string }> = [];
  const pattern = /(?:Store location:\s*)?(.+?showroom)\.\s*Address:\s*(.+?)\.\s*Phone(?: number)?:\s*([+0-9 -]+)\./gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content))) {
    showrooms.push({
      name: cleanupShowroomName(match[1]),
      address: match[2].trim(),
      phone: match[3].trim()
    });
  }
  return showrooms;
}

function extractFaqAnswer(content: string) {
  const match = content.match(/\bA:\s*([\s\S]+)$/);
  if (!match) return null;
  return match[1]
    .split(/\n(?:Source:|Q:)/i)[0]
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !isMetadataLine(line))
    .join(' ')
    .trim();
}

function cleanupShowroomName(name: string) {
  return name
    .replace(/^Sunaar\s+/i, '')
    .replace(/\s+address and phone$/i, '')
    .trim();
}

function normalizeQuestionText(text: string) {
  const romanized = romanizeKnownTerms(text.toLowerCase());
  return (romanized.match(/[a-z0-9]+/g) ?? [])
    .map((term) => questionAliases[term] ?? term)
    .join(' ');
}

function romanizeKnownTerms(text: string) {
  return text
    .replace(/दिल्ली|दिल्लि/g, ' delhi ')
    .replace(/चंडीगढ़|चंडीगढ़|चण्डीगढ़|चण्डीगढ़/g, ' chandigarh ')
    .replace(/मणिमाजरा|मनिमाजरा/g, ' manimajra ')
    .replace(/लाजपत/g, ' lajpat ')
    .replace(/राजौरी/g, ' rajouri ')
    .replace(/पीतमपुरा|पितमपुरा/g, ' pitampura ');
}

function hasKnownShowroomLocation(normalized: string) {
  return /\b(delhi|dilli|chandigarh|manimajra|nac|lajpat|rajouri|pitampura|pittampura|mohali|noida|gurgaon|gurugram)\b/.test(normalized);
}

function showroomLocationTerms(text: string) {
  const normalized = normalizeQuestionText(text);
  const groups = [
    { triggers: ['delhi', 'dilli'], matches: ['delhi', 'lajpat', 'rajouri', 'pitampura'] },
    { triggers: ['chandigarh'], matches: ['chandigarh'] },
    { triggers: ['manimajra', 'nac'], matches: ['manimajra'] },
    { triggers: ['lajpat'], matches: ['lajpat'] },
    { triggers: ['rajouri'], matches: ['rajouri'] },
    { triggers: ['pitampura', 'pittampura'], matches: ['pitampura'] },
    { triggers: ['mohali'], matches: ['mohali'] },
    { triggers: ['noida'], matches: ['noida'] },
    { triggers: ['gurgaon', 'gurugram'], matches: ['gurgaon', 'gurugram'] }
  ];
  return [
    ...new Set(
      groups.flatMap((group) => (group.triggers.some((trigger) => normalized.includes(trigger)) ? group.matches : []))
    )
  ];
}

function prefersHindiOrHinglish(text: string) {
  return /[\u0900-\u097F]/.test(text) || /\b(muj|mujhe|kaha|kahan|batao|bhejo|do|hai|h|ka|ki|ke|sab|sare|saare|kon|kaun|chahiye|kitna|kitne|kitni|milega|milegi|padega|padegi)\b/i.test(text);
}

function isMetadataLine(line: string) {
  return /^(Source:|Document category:|Business area:|Access level:|Q:|TOPIC:|ACCESS:|FACT|ANSWER STYLE|BHANDHAN SCHEME|DIAMOND:)/i.test(line);
}

function cleanAnswerLine(line: string) {
  return line
    .replace(/^[-*]\s*/, '')
    .replace(/^A:\s*/i, '')
    .replace(/^ANSWER:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const questionAliases: Record<string, string> = {
  wheere: 'where',
  whare: 'where',
  whre: 'where',
  wer: 'where',
  shoroom: 'showroom',
  showrom: 'showroom',
  showrrom: 'showroom',
  showrroms: 'showrooms',
  shwroom: 'showroom',
  shwrooms: 'showrooms',
  adress: 'address',
  addres: 'address',
  locaton: 'location',
  loction: 'location'
};

const genericQuestionTerms = new Set([
  'sunaar',
  'showroom',
  'showrooms',
  'address',
  'phone',
  'number',
  'batao',
  'kya',
  'hai',
  'ke',
  'ka',
  'ki',
  'the',
  'and',
  'for',
  'customer',
  'customers'
]);
