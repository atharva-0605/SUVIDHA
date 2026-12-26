/**
 * SUVIDHA — Input Validation Schemas (Zod)
 */

import { z } from 'zod';

export const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/\d/, 'Password must include at least one number.');

export const registerFactorySchema = z.object({
  factoryName: z.string().trim().min(2).max(160),
  industry: z.string().trim().min(2).max(120),
  location: z.string().trim().min(2).max(160),
  state: z.string().trim().min(2).max(80).optional(),
  employeeCount: z.number().int().min(1).max(100000).optional(),
  turnoverBand: z.string().trim().max(80).optional(),
  exportsToEu: z.boolean().optional(),
  monthlyKwh: z.number().min(0).max(1e9).optional(),
  udyamNumber: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || UDYAM_REGEX.test(v), {
      message: 'UDYAM number must match format UDYAM-XX-00-0000000 (format validation only, not government verification).',
    })
    .optional(),
  seniorFullName: z.string().trim().min(2).max(120),
  seniorEmail: z.string().trim().toLowerCase().email().max(160),
  seniorPassword: passwordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(1).max(128),
  factoryId: z.string().trim().min(1).optional(),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  // Operator onboarding only — prevents unauthorized self-escalation or ad-hoc Senior issuance
  role: z.literal('OPERATOR').default('OPERATOR'),
  expiresInHours: z.number().int().min(1).max(168).optional(),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(32).max(256),
  fullName: z.string().trim().min(2).max(120),
  password: passwordSchema,
});

export const updateFactoryProfileSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  industry: z.string().trim().min(2).max(120).optional(),
  location: z.string().trim().min(2).max(160).optional(),
  state: z.string().trim().min(2).max(80).nullable().optional(),
  employeeCount: z.number().int().min(0).max(100000).nullable().optional(),
  turnoverBand: z.string().trim().max(80).nullable().optional(),
  exportsToEu: z.boolean().optional(),
  monthlyKwh: z.number().min(0).max(1e9).nullable().optional(),
  udyamNumber: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || UDYAM_REGEX.test(v), {
      message: 'UDYAM number must match format UDYAM-XX-00-0000000 (format validation only, not government verification).',
    })
    .nullable()
    .optional(),
});

export const updateMembershipSchema = z.object({
  role: z.enum(['SENIOR', 'OPERATOR']).optional(),
  isActive: z.boolean().optional(),
});

export function isValidUdyamFormat(value?: string | null): boolean {
  if (!value) return false;
  return UDYAM_REGEX.test(value.trim().toUpperCase());
}
