import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseStorageConfigured } from './env';

export type StorageMode = 'supabase' | 'local-fallback';

// Resolve upload directory lazily so read-only serverless filesystems (/var/task on Vercel)
// never crash on module import.
function getLocalUploadDir(): string {
  return process.env.VERCEL
    ? path.resolve('/tmp', 'campus360-uploads')
    : path.resolve(process.cwd(), 'uploads');
}

let supabaseClient: SupabaseClient | null = null;
let bucketReady = false;
if (isSupabaseStorageConfigured) {
  supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

async function ensureSupabaseBucket(): Promise<void> {
  if (!supabaseClient || bucketReady) return;
  const bucketName = env.SUPABASE_STORAGE_BUCKET;
  const { data: buckets, error: listErr } = await supabaseClient.storage.listBuckets();
  if (!listErr && buckets?.some((b) => b.name === bucketName)) {
    bucketReady = true;
    return;
  }
  const { error: createErr } = await supabaseClient.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
    ],
  });
  if (createErr && !createErr.message.toLowerCase().includes('already exists')) {
    throw new Error(`Supabase Storage bucket initialization failed: ${createErr.message}`);
  }
  bucketReady = true;
}

export function getStorageMode(): StorageMode {
  return supabaseClient ? 'supabase' : 'local-fallback';
}

export interface StoredFile {
  fileName: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  storage: StorageMode;
}

export async function uploadFile(
  file: Express.Multer.File,
  folder = 'general'
): Promise<StoredFile> {
  const safeExt = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  const objectPath = `${safeFolder}/${uniqueName}`;

  if (supabaseClient) {
    await ensureSupabaseBucket();
    let { error } = await supabaseClient.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .upload(objectPath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });
    if (error && error.message.toLowerCase().includes('bucket not found')) {
      bucketReady = false;
      await ensureSupabaseBucket();
      ({ error } = await supabaseClient.storage
        .from(env.SUPABASE_STORAGE_BUCKET)
        .upload(objectPath, file.buffer, {
          contentType: file.mimetype,
          upsert: false,
        }));
    }
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    const { data } = supabaseClient.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .getPublicUrl(objectPath);

    return {
      fileName: file.originalname,
      fileUrl: data.publicUrl,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storage: 'supabase',
    };
  }

  // Local fallback for development before Supabase Storage is configured
  const uploadDir = getLocalUploadDir();
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const folderPath = path.join(uploadDir, safeFolder);
  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
  }
  const fullPath = path.join(folderPath, uniqueName);
  fs.writeFileSync(fullPath, file.buffer);

  return {
    fileName: file.originalname,
    fileUrl: `/uploads/${safeFolder}/${uniqueName}`,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    storage: 'local-fallback',
  };
}
