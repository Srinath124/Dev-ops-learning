import express from 'express';
import cors from 'cors';
import todoRoutes from './routes/todos.js';
import 'dotenv/config';

const app = express();

const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.use('/api/todos', todoRoutes);

app.get('/api/health', (req, res) => {
  res.json({ message: 'Server is running' });
});

// Convert malformed JSON request bodies into a JSON error response.
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && Object.prototype.hasOwnProperty.call(err, 'body')) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  next(err);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
