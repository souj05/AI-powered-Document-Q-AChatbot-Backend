import Groq from 'groq-sdk';
import { config } from './config.js';
import { search } from './pinecone.js';

let groq;
const llm = () => {
  if (!config.groqKey) throw new Error('GROQ_API_KEY is not set');
  return (groq ??= new Groq({ apiKey: config.groqKey }));
};

const SYSTEM = `Answer the question using ONLY the numbered context passages below.
If the answer isn't in the context, say you don't have enough information.
Cite the passages you used like [1] or [2][3].`;

/** Full RAG call: retrieve relevant chunks, then generate a grounded answer. */
export async function answerQuestion(question, { k = config.topK, namespace } = {}) {
  const hits = (await search(question, k, namespace)).filter((h) => h.score >= config.minScore);
  if (!hits.length) {
    return { answer: "I don't have enough information in the document to answer that.", sources: [] };
  }

  const context = hits.map((h, i) => `[${i + 1}] (page ${h.page})\n${h.text}`).join('\n\n');
  const res = await llm().chat.completions.create({
    model: config.llmModel,
    temperature: 0,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `Context:\n${context}\n\nQuestion: ${question}` },
    ],
  });

  return {
    answer: res.choices[0].message.content,
    sources: hits.map((h, i) => ({
      ref: i + 1,
      page: h.page,
      score: Number(h.score.toFixed(3)),
      text: h.text,
    })),
  };
}
