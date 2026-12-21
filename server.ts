import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Read Firebase project config for ID token audience/issuer verification
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    firebaseProjectId = parsed.projectId || firebaseProjectId;
  } catch (err) {
    console.error('Failed to parse firebase-applet-config.json:', err);
  }
}

const ADMIN_EMAIL = 'galanibnu123@gmail.com';

// Photo storage directories on disk
const UPLOADS_ROOT = path.resolve(__dirname, 'uploads');
const CATEGORY_FOLDERS = {
  absensi: 'absensi',
  progress: 'laporan-progress',
  hasil: 'laporan-hasil',
} as const;

type UploadCategory = keyof typeof CATEGORY_FOLDERS;

for (const folder of Object.values(CATEGORY_FOLDERS)) {
  fs.mkdirSync(path.join(UPLOADS_ROOT, folder), { recursive: true });
}

// Cache Google public x509 certs for Firebase ID token RS256 verification
let cachedCerts: { keys: Record<string, string>; expiresAt: number } = {
  keys: {},
  expiresAt: 0,
};

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.keys).length > 0) {
    return cachedCerts.keys;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Google signing certificates');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const keys = (await res.json()) as Record<string, string>;
  cachedCerts = {
    keys,
    expiresAt: now + maxAgeSec * 1000 - 60_000,
  };
  return keys;
}

interface VerifiedTokenPayload {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<VerifiedTokenPayload | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf-8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) {
      return null;
    }
    if (!payload.sub || typeof payload.sub !== 'string' || !/^[a-zA-Z0-9_\-]{1,128}$/.test(payload.sub)) {
      return null;
    }
    if (firebaseProjectId) {
      if (payload.aud !== firebaseProjectId) {
        return null;
      }
      if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
        return null;
      }
    }

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) {
      return null;
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const signature = decodeBase64Url(parts[2]);
    const valid = verifier.verify(cert, signature);
    if (!valid) {
      return null;
    }

    return {
      uid: payload.sub,
      email: payload.email || '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function isValidSafeFileName(name: string): boolean {
  return /^[a-zA-Z0-9_\-.]{1,180}$/.test(name) && !name.includes('..');
}

function sanitizeLabel(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'foto';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'mushola-kcic-padalarang' });
  });

  // Upload photo file to structured folder on disk
  app.post('/api/uploads', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser || !authUser.emailVerified) {
      res.status(401).json({ error: 'Sesi login tidak valid atau email belum terverifikasi.' });
      return;
    }

    const { category, label, mimeType, dataUrl } = req.body as {
      category?: string;
      label?: string;
      mimeType?: string;
      dataUrl?: string;
    };

    if (!category || !(category in CATEGORY_FOLDERS)) {
      res.status(400).json({ error: 'Kategori folder tidak valid.' });
      return;
    }

    const typedCategory = category as UploadCategory;
    if (!mimeType || !(mimeType in MIME_TO_EXT)) {
      res.status(400).json({ error: 'Format gambar harus JPG, PNG, atau WebP.' });
      return;
    }

    if (typeof dataUrl !== 'string' || !dataUrl.startsWith(`data:${mimeType};base64,`)) {
      res.status(400).json({ error: 'Data gambar tidak valid.' });
      return;
    }

    const base64Part = dataUrl.slice(`data:${mimeType};base64,`.length);
    const buffer = Buffer.from(base64Part, 'base64');

    const MAX_BYTES = 8 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      res.status(400).json({ error: 'Ukuran file foto harus antara 1 byte dan 8 MB.' });
      return;
    }

    if (!hasValidImageMagicBytes(buffer, mimeType)) {
      res.status(400).json({ error: 'Isi file tidak cocok dengan format gambar yang diizinkan.' });
      return;
    }

    const ext = MIME_TO_EXT[mimeType];
    const safeLabel = sanitizeLabel(label || typedCategory);
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const shortId = crypto.randomBytes(5).toString('hex');
    const fileName = `${authUser.uid}_${dateStamp}_${safeLabel}_${shortId}.${ext}`;
    const folder = CATEGORY_FOLDERS[typedCategory];
    const targetDir = path.resolve(UPLOADS_ROOT, folder);
    const targetPath = path.resolve(targetDir, fileName);

    if (!targetPath.startsWith(targetDir + path.sep)) {
      res.status(400).json({ error: 'Path penyimpanan tidak valid.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);

    res.status(201).json({
      fileName,
      folderName: folder,
      storagePath: `uploads/${folder}/${fileName}`,
      url: `/api/uploads/${typedCategory}/${fileName}`,
      mimeType,
      sizeBytes: buffer.length,
    });
  });

  // Serve stored photo file (with safe path containment + download option)
  app.get('/api/uploads/:category/:fileName', (req, res) => {
    const { category, fileName } = req.params;
    if (!(category in CATEGORY_FOLDERS) || !isValidSafeFileName(fileName)) {
      res.status(400).json({ error: 'Parameter file tidak valid.' });
      return;
    }

    const folder = CATEGORY_FOLDERS[category as UploadCategory];
    const targetDir = path.resolve(UPLOADS_ROOT, folder);
    const targetPath = path.resolve(targetDir, fileName);

    if (!targetPath.startsWith(targetDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File foto tidak ditemukan.' });
      return;
    }

    const ext = path.extname(fileName).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400');

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    }

    fs.createReadStream(targetPath).pipe(res);
  });

  // Delete stored photo file (owner or verified admin only)
  app.delete('/api/uploads/:category/:fileName', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser || !authUser.emailVerified) {
      res.status(401).json({ error: 'Tidak memiliki izin menghapus file.' });
      return;
    }

    const { category, fileName } = req.params;
    if (!(category in CATEGORY_FOLDERS) || !isValidSafeFileName(fileName)) {
      res.status(400).json({ error: 'Parameter file tidak valid.' });
      return;
    }

    const isOwnerFile = fileName.startsWith(`${authUser.uid}_`);
    const isAdminUser = authUser.email === ADMIN_EMAIL && authUser.emailVerified;
    if (!isOwnerFile && !isAdminUser) {
      res.status(403).json({ error: 'Anda hanya dapat menghapus file milik Anda sendiri.' });
      return;
    }

    const folder = CATEGORY_FOLDERS[category as UploadCategory];
    const targetDir = path.resolve(UPLOADS_ROOT, folder);
    const targetPath = path.resolve(targetDir, fileName);

    if (!targetPath.startsWith(targetDir + path.sep)) {
      res.status(400).json({ error: 'Path file tidak valid.' });
      return;
    }

    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }

    res.json({ deleted: true, fileName });
  });

  // Mount Vite middlewares in dev, serve dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mushola KCIC Padalarang server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
