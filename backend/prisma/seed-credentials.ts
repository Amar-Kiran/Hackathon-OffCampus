/**
 * Authoritative Initial Account Seed Script
 * --------------------------------------------------------------------------
 * Imports all 12 college-provided accounts from
 * `Campus360_Initial_Login_Credentials.docx` into PostgreSQL using bcrypt.
 *
 * Security notes:
 * - Idempotent: running repeatedly updates existing accounts by user ID/email
 *   and NEVER creates duplicates.
 * - Preserves all linked student/teacher/guard profiles and historical records.
 * - Stores ONLY bcrypt hashes in PostgreSQL (never plaintext).
 * - Optional: set CREDENTIALS_JSON_PATH to a private JSON file outside Git to
 *   override/rotate initial accounts without modifying code.
 */
import fs from 'fs';
import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from '../src/utils/crypto';

const prisma = new PrismaClient();

export interface InitialCredentialEntry {
  targetUserId: string; // Maps to existing seeded profile record (preserves foreign keys!)
  fullName: string;
  email: string;
  role: UserRole;
  initialPassword: string;
  phone?: string;
}

const DEFAULT_COLLEGE_ACCOUNTS: InitialCredentialEntry[] = [
  // 6 Student accounts
  { targetUserId: 'usr-stu-1', fullName: 'Amar', email: 'amar-student@gmail.com', role: 'STUDENT', initialPassword: 'amar.student@1', phone: '+91-98000-10001' },
  { targetUserId: 'usr-stu-2', fullName: 'Manoj', email: 'manoj-student@gmail.com', role: 'STUDENT', initialPassword: 'manoj.student@2', phone: '+91-98000-10002' },
  { targetUserId: 'usr-stu-3', fullName: 'Spandana', email: 'spandana-student@gmail.com', role: 'STUDENT', initialPassword: 'spandana.student@3', phone: '+91-98000-10003' },
  { targetUserId: 'usr-stu-4', fullName: 'Kavya', email: 'kavya-student@gmail.com', role: 'STUDENT', initialPassword: 'kavya.student@4', phone: '+91-98000-10004' },
  { targetUserId: 'usr-stu-5', fullName: 'Sameera', email: 'sameera-student@gmail.com', role: 'STUDENT', initialPassword: 'sameera.student@5', phone: '+91-98000-10005' },
  { targetUserId: 'usr-stu-6', fullName: 'Jahnavi', email: 'jahnavi-student@gmail.com', role: 'STUDENT', initialPassword: 'jahnavi.student@6', phone: '+91-98000-10006' },
  // 3 Teacher accounts
  { targetUserId: 'usr-tch-1', fullName: 'Dev', email: 'dev-teacher@gmail.com', role: 'TEACHER', initialPassword: 'dev.teacher@1', phone: '+91-98000-20001' },
  { targetUserId: 'usr-tch-2', fullName: 'Sree', email: 'sree-teacher@gmail.com', role: 'TEACHER', initialPassword: 'sree.teacher@2', phone: '+91-98000-20002' },
  { targetUserId: 'usr-tch-3', fullName: 'Vani', email: 'vani-teacher@gmail.com', role: 'TEACHER', initialPassword: 'vani.teacher@3', phone: '+91-98000-20003' },
  // 1 Admin account
  { targetUserId: 'usr-adm-1', fullName: 'Super Admin', email: 'super-admin@gmail.com', role: 'ADMIN', initialPassword: 'super.admin@123', phone: '+91-98000-30001' },
  // 1 Security Guard account
  { targetUserId: 'usr-grd-1', fullName: 'Security Officer One', email: 'one-security@gmail.com', role: 'SECURITY_GUARD', initialPassword: 'one.security@123', phone: '+91-98000-50001' },
  // 1 Warden account
  { targetUserId: 'usr-wrd-1', fullName: 'Warden One', email: 'one-warden@gmail.com', role: 'WARDEN', initialPassword: 'one.warden@123', phone: '+91-98000-40001' },
];

function loadAccounts(): InitialCredentialEntry[] {
  const customPath = process.env.CREDENTIALS_JSON_PATH;
  if (customPath && fs.existsSync(customPath)) {
    const parsed = JSON.parse(fs.readFileSync(customPath, 'utf8'));
    if (Array.isArray(parsed)) return parsed as InitialCredentialEntry[];
  }
  return DEFAULT_COLLEGE_ACCOUNTS;
}

export async function seedInitialCredentials(client: PrismaClient = prisma) {
  const accounts = loadAccounts();
  console.log(`Seeding ${accounts.length} authoritative Campus360 accounts (bcrypt hashed, no plaintext stored)...`);

  const forceReset = process.env.FORCE_RESET_INITIAL_PASSWORDS === 'true';

  for (const acc of accounts) {
    const email = acc.email.trim().toLowerCase();
    const passwordHash = await hashPassword(acc.initialPassword);

    // Check if an account already exists by targetUserId OR by email
    const existingById = await client.user.findUnique({ where: { id: acc.targetUserId } });
    const existingByEmail = await client.user.findUnique({ where: { email } });

    if (existingByEmail && existingByEmail.id !== acc.targetUserId) {
      // Email already belongs to a separate record: update role/status safely without duplicate
      await client.user.update({
        where: { id: existingByEmail.id },
        data: {
          fullName: acc.fullName,
          role: acc.role,
          isActive: true,
          ...(forceReset || !existingByEmail.passwordHash ? { passwordHash } : {}),
        },
      });
      continue;
    }

    if (existingById) {
      // Update existing mapped record so ALL student/teacher/guard links remain intact
      await client.user.update({
        where: { id: existingById.id },
        data: {
          email,
          fullName: acc.fullName,
          role: acc.role,
          isActive: true,
          phone: acc.phone || existingById.phone,
          ...(forceReset || !existingById.passwordHash || existingById.email !== email
            ? { passwordHash }
            : {}),
        },
      });
    } else {
      await client.user.create({
        data: {
          id: acc.targetUserId,
          email,
          fullName: acc.fullName,
          role: acc.role,
          phone: acc.phone || null,
          passwordHash,
          isActive: true,
          mustChangePassword: false,
        },
      });
    }
  }

  console.log(`Authoritative credentials sync complete (${accounts.length} accounts active).`);
}

// Allow running directly via `npx tsx prisma/seed-credentials.ts`
if (require.main === module) {
  seedInitialCredentials(prisma)
    .catch((err) => {
      console.error('Credential seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
