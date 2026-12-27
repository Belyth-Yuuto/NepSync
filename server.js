import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3001;
const TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const UPLOADS_DIR = path.join(__dirname, 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// In-memory store: id -> { filename, originalName, mimeType, expiresAt }
const videos = new Map();

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
};

function deleteVideo(id) {
  const entry = videos.get(id);
  if (!entry) return;
  videos.delete(id);
  fs.unlink(path.join(UPLOADS_DIR, entry.filename), () => {});
}

function getActiveVideo(id) {
  const entry = videos.get(id);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    deleteVideo(id);
    return null;
  }
  return entry;
}

// Sweep expired videos every 15 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of videos) {
    if (now >= entry.expiresAt) deleteVideo(id);
  }
}, 15 * 60 * 1000).unref();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const id = crypto.randomBytes(8).toString('base64url');
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 * 1024 * 1024 }, // 50 GB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (MIME_TYPES[ext] && file.mimetype === MIME_TYPES[ext]) {
      return cb(null, true);
    }
    cb(new Error('Only MP4, WebM, and OGG videos are supported.'));
  },
});

app.use(express.static(path.join(__dirname, 'public')));

app.post('/upload', (req, res) => {
  upload.single('video')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(413).json({ error: `Upload error: ${err.message}` });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No video file received.' });
    }

    const { name: id, ext } = path.parse(req.file.filename);
    const expiresAt = Date.now() + TTL_MS;

    videos.set(id, {
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimeType: MIME_TYPES[ext.toLowerCase()],
      expiresAt,
    });

    res.status(201).json({
      id,
      url: `/w/${id}`,
      videoUrl: `/video/${id}`,
      expiresAt,
    });
  });
});

// Temporary shareable webpage
app.get('/w/:id', (req, res) => {
  if (!getActiveVideo(req.params.id)) {
    return res
      .status(404)
      .send('This video link does not exist or has expired. <a href="/">Upload a new video</a>');
  }
  res.sendFile(path.join(__dirname, 'views', 'watch.html'));
});

// Metadata for watch.html
app.get('/api/videos/:id', (req, res) => {
  const entry = getActiveVideo(req.params.id);
  if (!entry) return res.status(404).json({ error: 'Link not found or expired.' });

  res.json({
    id: req.params.id,
    originalName: entry.originalName,
    videoUrl: `/video/${req.params.id}`,
    expiresAt: entry.expiresAt,
  });
});

// Video stream (res.sendFile handles HTTP Range / 206 seeking automatically)
app.get('/video/:id', (req, res) => {
  const entry = getActiveVideo(req.params.id);
  if (!entry) return res.sendStatus(404);

  res.type(entry.mimeType);
  res.sendFile(
    entry.filename,
    {
      root: UPLOADS_DIR,
      headers: { 'X-Content-Type-Options': 'nosniff' },
    },
    (err) => {
      if (err && !res.headersSent) res.sendStatus(404);
    },
  );
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`NepSync running at http://localhost:${PORT}`);
});