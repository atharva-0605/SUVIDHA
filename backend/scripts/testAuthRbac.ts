/**
 * SUVIDHA — Phase 2.1 Auth, RBAC & Cross-Factory Isolation Verification Script
 *
 * Requires a live PostgreSQL database (DATABASE_URL) with migrations applied
 * and JWT_ACCESS_SECRET configured. Cleans up ALL test records in `finally`.
 */

import dotenv from 'dotenv';
import { spawn, ChildProcess } from 'child_process';
import { prisma } from '../lib/prisma.js';
import { hashToken } from '../utils/auth.js';

dotenv.config();

const PORT = Number(process.env.TEST_AUTH_PORT) || 3009;
const BASE = `http://localhost:${PORT}`;
const RUN_ID = `p21-${Date.now()}`;

const EMAIL_SENIOR_A = `${RUN_ID}-senior-a@test.local`;
const EMAIL_OP_A = `${RUN_ID}-op-a@test.local`;
const EMAIL_OP_EXP = `${RUN_ID}-op-exp@test.local`;
const EMAIL_SENIOR_B = `${RUN_ID}-senior-b@test.local`;
const PASSWORD = `TestPass${RUN_ID.slice(-4)}!`;

function assert(cond: boolean, name: string, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} | ${name}${detail ? ' | ' + detail : ''}`);
  if (!cond) throw new Error(`Assertion failed: ${name} (${detail})`);
}

function parseCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const setCookies = (res.headers as any).getSetCookie?.() || [];
  for (const raw of setCookies) {
    const pair = String(raw).split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return out;
}

function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function waitForHealth(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.status === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server failed to become healthy with PostgreSQL.');
}

async function startServer(): Promise<ChildProcess> {
  const proc = spawn('node', ['backend/dist/server.js'], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth();
  return proc;
}

async function cleanup() {
  const emails = [EMAIL_SENIOR_A, EMAIL_OP_A, EMAIL_OP_EXP, EMAIL_SENIOR_B];
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    include: { memberships: true },
  });
  const factoryIds = Array.from(new Set(users.flatMap((u) => u.memberships.map((m) => m.factoryId))));
  if (factoryIds.length > 0) {
    await prisma.factory.deleteMany({ where: { id: { in: factoryIds } } });
  }
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('BLOCKED: DATABASE_URL is not configured.');
    process.exit(1);
  }
  let proc: ChildProcess | null = null;
  try {
    proc = await startServer();

    // 1. Deny-by-default unauthenticated access
    const unauthFactory = await fetch(`${BASE}/api/factory/profile`);
    const unauthGuides = await fetch(`${BASE}/api/guides`);
    const unauthAi = await fetch(`${BASE}/api/ai/ask`, { method: 'POST' });
    assert(unauthFactory.status === 401 && unauthGuides.status === 401 && unauthAi.status === 401, 'unauthenticated_denied');

    // 2. Register Factory A + initial SENIOR
    const regA = await fetch(`${BASE}/api/auth/register-factory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        factoryName: `Test Factory A ${RUN_ID}`,
        industry: 'Precision Machining & Automotive Tooling',
        location: 'Pune',
        udyamNumber: `UDYAM-MH-12-${String(Date.now()).slice(-7)}`,
        seniorFullName: 'Senior A',
        seniorEmail: EMAIL_SENIOR_A,
        seniorPassword: PASSWORD,
      }),
    });
    const regAData = await regA.json() as any;
    const cookiesA = parseCookies(regA);
    assert(
      regA.status === 201 && regAData.membership?.role === 'SENIOR' && regAData.factory?.udyamVerificationStatus === 'format_only_not_gov_verified',
      'register_factory_a_atomic',
      `status=${regA.status}`
    );
    assert(!('passwordHash' in (regAData.user || {})), 'no_password_hash_leak');

    // 3. Duplicate registration rejected
    const dup = await fetch(`${BASE}/api/auth/register-factory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        factoryName: `Dup ${RUN_ID}`,
        industry: 'Engineering',
        location: 'Pune',
        seniorFullName: 'Dup',
        seniorEmail: EMAIL_SENIOR_A,
        seniorPassword: PASSWORD,
      }),
    });
    assert(dup.status === 409, 'duplicate_registration_rejected', `status=${dup.status}`);

    // 4. Register Factory B + SENIOR B for cross-factory checks
    const regB = await fetch(`${BASE}/api/auth/register-factory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        factoryName: `Test Factory B ${RUN_ID}`,
        industry: 'Aluminium',
        location: 'Rajkot',
        seniorFullName: 'Senior B',
        seniorEmail: EMAIL_SENIOR_B,
        seniorPassword: PASSWORD,
      }),
    });
    const regBData = await regB.json() as any;
    assert(regB.status === 201, 'register_factory_b');

    // 5. Invalid credentials rejected
    const badLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL_SENIOR_A, password: 'WrongPassword123' }),
    });
    assert(badLogin.status === 401, 'invalid_credentials_rejected');

    // 6. Restart backend & confirm persistence via login
    proc.kill();
    await new Promise((r) => setTimeout(r, 800));
    proc = await startServer();

    const loginA = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL_SENIOR_A, password: PASSWORD }),
    });
    const loginAData = await loginA.json() as any;
    const loginCookiesA = parseCookies(loginA);
    assert(loginA.status === 200 && Boolean(loginAData.accessToken) && Boolean(loginCookiesA.suvidha_refresh), 'login_persists_after_restart');

    // 6b. Authenticated profile check (/api/auth/me)
    const meA = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginAData.accessToken}` },
    });
    const meAData = await meA.json() as any;
    assert(
      meA.status === 200 && meAData.user?.email === EMAIL_SENIOR_A && meAData.membership?.role === 'SENIOR' && !('passwordHash' in (meAData.user || {})),
      'senior_authenticated_profile_me'
    );

    // 7. Senior cannot issue SENIOR invitations (only OPERATOR)
    const badInvite = await fetch(`${BASE}/api/auth/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginAData.accessToken}` },
      body: JSON.stringify({ email: EMAIL_OP_A, role: 'SENIOR' }),
    });
    assert(badInvite.status === 400, 'invite_senior_role_rejected');

    // 8. Senior creates valid OPERATOR invitation
    const invRes = await fetch(`${BASE}/api/auth/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginAData.accessToken}` },
      body: JSON.stringify({ email: EMAIL_OP_A, role: 'OPERATOR' }),
    });
    const invData = await invRes.json() as any;
    assert(invRes.status === 201 && Boolean(invData.invitationToken), 'operator_invitation_created');

    // 9. Accept invitation creates OPERATOR even if client sends role: SENIOR
    const acceptRes = await fetch(`${BASE}/api/auth/accept-invitation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invData.invitationToken, fullName: 'Operator A', password: PASSWORD, role: 'SENIOR' }),
    });
    const acceptData = await acceptRes.json() as any;
    assert(acceptRes.status === 201 && acceptData.membership?.role === 'OPERATOR', 'operator_accepts_no_escalation');

    // 9b. Operator login works with newly created credentials
    const loginOp = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL_OP_A, password: PASSWORD }),
    });
    const loginOpData = await loginOp.json() as any;
    assert(loginOp.status === 200 && loginOpData.membership?.role === 'OPERATOR' && Boolean(loginOpData.accessToken), 'operator_login_succeeds');

    // 10. Single-use invitation cannot be reused
    const reuseInv = await fetch(`${BASE}/api/auth/accept-invitation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invData.invitationToken, fullName: 'Reuse', password: PASSWORD }),
    });
    assert(reuseInv.status === 409, 'invitation_single_use');

    // 11. Expired invitation rejected
    const expInvRes = await fetch(`${BASE}/api/auth/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginAData.accessToken}` },
      body: JSON.stringify({ email: EMAIL_OP_EXP, role: 'OPERATOR' }),
    });
    const expInvData = await expInvRes.json() as any;
    await prisma.employeeInvitation.update({
      where: { tokenHash: hashToken(expInvData.invitationToken) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expAccept = await fetch(`${BASE}/api/auth/accept-invitation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: expInvData.invitationToken, fullName: 'Expired Op', password: PASSWORD }),
    });
    assert(expAccept.status === 410, 'expired_invitation_rejected');

    // 12. Operator cannot access Senior endpoints or update factory profile
    const opInv = await fetch(`${BASE}/api/auth/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acceptData.accessToken}` },
      body: JSON.stringify({ email: 'x@test.local', role: 'OPERATOR' }),
    });
    const opUpdateFactory = await fetch(`${BASE}/api/factory/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acceptData.accessToken}` },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    const opEscalate = await fetch(`${BASE}/api/auth/memberships/${acceptData.membership.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acceptData.accessToken}` },
      body: JSON.stringify({ role: 'SENIOR' }),
    });
    assert(opInv.status === 403 && opUpdateFactory.status === 403 && opEscalate.status === 403, 'operator_rbac_enforced');

    // 13. Cross-factory access rejected
    const crossFactory = await fetch(`${BASE}/api/factory/profile?factoryId=${regBData.factory.id}`, {
      headers: { Authorization: `Bearer ${loginAData.accessToken}` },
    });
    const crossMembership = await fetch(`${BASE}/api/auth/memberships/${regBData.membership.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginAData.accessToken}` },
      body: JSON.stringify({ isActive: false }),
    });
    assert(crossFactory.status === 403 && crossMembership.status === 404, 'cross_factory_denied');

    // 14. Legacy non-isolated module endpoints return 503 even when authenticated
    const legacyGuides = await fetch(`${BASE}/api/guides`, {
      headers: { Authorization: `Bearer ${loginAData.accessToken}` },
    });
    assert(legacyGuides.status === 503, 'legacy_module_held_until_p23');

    // 15. Refresh requires CSRF token & rotates refresh token
    const refreshNoCsrf = await fetch(`${BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: cookieHeader(loginCookiesA) },
    });
    assert(refreshNoCsrf.status === 403, 'refresh_csrf_required');

    const refreshOk = await fetch(`${BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader(loginCookiesA),
        'x-csrf-token': loginCookiesA.suvidha_csrf,
      },
    });
    const refreshData = await refreshOk.json() as any;
    const rotatedCookies = parseCookies(refreshOk);
    assert(refreshOk.status === 200 && Boolean(refreshData.accessToken) && rotatedCookies.suvidha_refresh !== loginCookiesA.suvidha_refresh, 'refresh_rotates_token');

    // 16. Logout revokes session
    const logoutRes = await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader(rotatedCookies),
        'x-csrf-token': rotatedCookies.suvidha_csrf,
      },
    });
    assert(logoutRes.status === 200, 'logout_succeeds');

    const refreshAfterLogout = await fetch(`${BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader(rotatedCookies),
        'x-csrf-token': rotatedCookies.suvidha_csrf,
      },
    });
    assert(refreshAfterLogout.status === 401, 'refresh_denied_after_logout');

    // Suppress unused cookiesA lint note
    void cookiesA;
    console.log('\nALL PHASE 2.1 AUTH & RBAC CHECKS PASSED.');
  } finally {
    if (proc) proc.kill();
    await cleanup().catch((e) => console.error('Cleanup error:', e));
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
