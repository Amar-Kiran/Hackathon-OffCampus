import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseStorageConfigured } from './env';

export type StorageMode = 'supabase' | 'local-fallback';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

let supabaseClient: SupabaseClient | null = null;
if (isSupabaseStorageConfigured) {
  supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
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
    const { error } = await supabaseClient.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .upload(objectPath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });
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
  const folderPath = path.join(UPLOAD_DIR, safeFolder);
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
