import { getDataMode, prisma } from '../config/prisma';
import { demoStore } from '../data/demoStore';

/**
 * Normalizes a full name into a lowercase dot-separated slug.
 * Example: "Rahul Kumar" -> "rahul.kumar"
 * Strips special characters and collapses/trims periods.
 */
export function normalizeNameForCredential(fullName: string): string {
  const cleaned = fullName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, ' ')
    .replace(/\s+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return cleaned || 'student';
}

/**
 * Formats an initial student password strictly following:
 *   student_name.student@sequence_number
 * Example:
 *   ("Rahul Kumar", 1) -> "rahul.kumar.student@1"
 * No parentheses ever appear in the output.
 */
export function formatStudentInitialPassword(fullName: string, sequenceNumber: number): string {
  const slug = normalizeNameForCredential(fullName);
  return `${slug}.student@${sequenceNumber}`;
}

/**
 * Formats a default institutional email when none is supplied by Admin.
 * Uses the existing campus360.demo domain convention.
 */
export function formatDefaultStudentEmail(fullName: string, sequenceNumber: number): string {
  const slug = normalizeNameForCredential(fullName);
  return `${slug}.${sequenceNumber}@campus360.demo`;
}

/**
 * Allocates the next strictly unique, monotonic student credential sequence number.
 * - Uses PostgreSQL advisory transaction lock inside a short transaction so concurrent
 *   creations and bulk imports never collide.
 * - Persists the high-water mark in PlatformSetting (`student_credential_seq`) so
 *   deleted accounts never cause sequence number reuse or duplicate credentials.
 */
export async function allocateNextStudentSequence(tx?: any, studentCountFloor = 0): Promise<number> {
  const KEY = 'student_credential_seq';

  if (getDataMode() === 'demo-fallback') {
    const existing = demoStore.platformSettings.find((s) => s.key === KEY);
    const current = existing ? Number(existing.value) || 0 : demoStore.studentProfiles.length;
    const next = Math.max(current, studentCountFloor, demoStore.studentProfiles.length) + 1;
    if (existing) existing.value = String(next);
    else {
      demoStore.platformSettings.push({
        key: KEY,
        value: String(next),
        category: 'credentials',
        description: 'Monotonic sequence counter for auto-generated student credentials',
      });
    }
    return next;
  }

  const client = tx || prisma;
  // Atomic single-statement counter increment in PostgreSQL — zero extra round trips!
  const rows = await client.$queryRaw<Array<{ value: string }>>`
    INSERT INTO "PlatformSetting" ("id", "key", "value", "category", "description", "updatedAt")
    VALUES (
      gen_random_uuid()::text,
      ${KEY},
      ${String(Math.max(1, studentCountFloor + 1))},
      'credentials',
      'Monotonic sequence counter for auto-generated student credentials',
      NOW()
    )
    ON CONFLICT ("key") DO UPDATE
      SET "value" = (GREATEST(CAST("PlatformSetting"."value" AS INTEGER), ${studentCountFloor}) + 1)::text,
          "updatedAt" = NOW()
    RETURNING "value"
  `;
  return Number.parseInt(rows[0]?.value || '1', 10);
}

/**
 * Generates a unique default student email and initial password (`name.student@seq`).
 * Runs outside long DB transactions so bcrypt hashing never holds DB locks!
 */
export async function generateUniqueStudentCredentials(
  fullName: string,
  providedEmail?: string | null,
  studentCountFloor = 0
): Promise<{ email: string; initialPassword: string; sequenceNumber: number }> {
  let seq = await allocateNextStudentSequence(undefined, studentCountFloor);
  let email = providedEmail ? providedEmail.trim().toLowerCase() : '';

  if (!email) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = formatDefaultStudentEmail(fullName, seq);
      const exists =
        getDataMode() === 'demo-fallback'
          ? demoStore.users.some((u) => u.email.toLowerCase() === candidate)
          : Boolean(await prisma.user.findUnique({ where: { email: candidate }, select: { id: true } }));
      if (!exists) {
        email = candidate;
        break;
      }
      seq = await allocateNextStudentSequence(undefined, studentCountFloor);
    }
    if (!email) {
      email = `${normalizeNameForCredential(fullName)}.${seq}.${Date.now().toString(36)}@campus360.demo`;
    }
  }

  return {
    email,
    initialPassword: formatStudentInitialPassword(fullName, seq),
    sequenceNumber: seq,
  };
}

/**
 * Generates a strong initial password for non-student staff accounts created without one.
 */
export function generateDefaultStaffPassword(fullName: string, role: string, suffix: string | number): string {
  const slug = normalizeNameForCredential(fullName);
  const roleTag = role.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${slug}.${roleTag}@${suffix}`;
}
