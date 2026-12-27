import express from 'express';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());
app.use(express.static('public'));

const items = ['notes.md', 'config.json'];

app.get('/api/status', (req, res) => {
  res.json({ app: 'NepSync', count: items.length, items });
});

app.post('/api/items', (req, res) => {
  const name = req.body?.name?.trim();
  if (!name) {
    return res.status(400).json({ error: 'Item name is required.' });
  }
  items.push(name);
  res.status(201).json({ items });
});

app.listen(PORT, () => {
  console.log(`NepSync running at http://localhost:${PORT}`);
});
