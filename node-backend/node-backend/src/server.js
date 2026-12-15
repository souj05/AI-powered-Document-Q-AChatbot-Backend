import express from 'express';
import multer from 'multer';
import { config } from './config.js';
import { loadAndChunkPdf } from './pdf.js';
import { indexChunks } from './pinecone.js';
import { answerQuestion } from './rag.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {            // simple CORS (tighten origin for production)
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-api-key, x-namespace',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const nsOf = (req) => req.get('x-namespace') || req.body?.namespace || config.namespace;

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Upload a PDF (multipart field "file") -> chunk, embed, index
app.post('/upload', upload.single('file'), async (req, res) => {
  if (config.uploadApiKey && req.get('x-api-key') !== config.uploadApiKey) {
    return res.status(401).json({ error: 'Invalid or missing x-api-key.' });
  }
  if (!req.file || !/\.pdf$/i.test(req.file.originalname)) {
    return res.status(400).json({ error: 'Upload a PDF in the "file" field.' });
  }
  try {
    const chunks = await loadAndChunkPdf(req.file.buffer);
    if (!chunks.length) {
      return res.status(422).json({ error: 'No extractable text found (scanned PDF?).' });
    }
    chunks.forEach((c) => (c.source = req.file.originalname));
    const count = await indexChunks(chunks, nsOf(req));
    res.json({ status: 'indexed', chunks: count });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Ask a question: { "question": "...", "k": 4, "namespace": "optional" }
app.post('/ask', async (req, res) => {
  const { question, k } = req.body ?? {};
  if (!question || typeof question !== 'string') {
    return res.status(400).json({ error: '"question" (string) is required.' });
  }
  try {
    res.json(await answerQuestion(question, { k: k || config.topK, namespace: nsOf(req) }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(config.port, () => console.log(`Node RAG API listening on http://localhost:${config.port}`));
