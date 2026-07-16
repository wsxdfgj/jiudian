import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { adminRouter } from './routes/admin';
import { publicRouter } from './routes/public';

dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'jiudian-api' });
});

app.use('/api/admin', adminRouter);
app.use('/api', publicRouter);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(500).json({ error: { message: '服务器内部错误' } });
});

app.listen(port, () => {
  console.log(`jiudian API listening on http://localhost:${port}`);
});
