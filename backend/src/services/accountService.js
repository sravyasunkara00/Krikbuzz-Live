// Password reset, password change and profile edits. Always for the given user ID only.
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { checkPassword, hashPassword, profile, readEmail, readName, readPassword, readUsername } from './authService.js';
import { appUrl, sendMail } from './mailService.js';

const digest = (token) => createHash('sha256').update(token).digest('hex');

async function issue(userId, type, email, minutes) {
  const token = randomBytes(32).toString('hex');
  await prisma.authToken.deleteMany({ where: { userId, type } });
  await prisma.authToken.create({ data: { tokenHash: digest(token), userId, type, email, expiresAt: new Date(Date.now() + minutes * 60_000) } });
  return token;
}

// Works once: only the request that deletes the row may continue.
async function consume(token, type) {
  if (typeof token !== 'string') throw new HttpError(400, 'This link is invalid or has expired');
  const tokenHash = digest(token);
  const row = await prisma.authToken.findUnique({ where: { tokenHash } });
  const valid = row && row.type === type && row.expiresAt > new Date();
  if (!valid || !(await prisma.authToken.deleteMany({ where: { tokenHash } })).count) throw new HttpError(400, 'This link is invalid or has expired');
  return row;
}

export async function forgotPassword(body) {
  const email = readEmail(body?.email);
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) await sendMail({ to: email, subject: 'Reset your password', link: `${appUrl()}/#/reset-password/${await issue(user.id, 'RESET', null, 30)}` });
}

export async function resetPassword(body) {
  const password = readPassword(body?.password);
  if (body.confirmPassword !== password) throw new HttpError(400, 'Passwords do not match');
  const { userId } = await consume(body.token, 'RESET');
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password) } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
}

export async function changePassword(user, sessionId, body) {
  const password = readPassword(body?.newPassword);
  if (body.confirmPassword !== password) throw new HttpError(400, 'Passwords do not match');
  if (typeof body.currentPassword !== 'string' || !(await checkPassword(body.currentPassword, user.passwordHash))) throw new HttpError(400, 'Current password is wrong');
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } }),
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: sessionId } } }),
  ]);
}

export async function updateProfile(userId, body) {
  const { name, username, avatar } = body ?? {};
  const data = {};
  if (name !== undefined) data.name = readName(name);
  if (username !== undefined) data.username = readUsername(username);
  if (avatar !== undefined) {
    if (avatar !== null && !(typeof avatar === 'string' && avatar.length <= 90_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar))) {
      throw new HttpError(400, 'Picture must be a PNG, JPEG or WebP under 65 KB');
    }
    data.avatar = avatar;
  }
  try {
    return profile(await prisma.user.update({ where: { id: userId }, data }));
  } catch (error) {
    if (error.code === 'P2002') throw new HttpError(409, 'Username is already taken');
    throw error;
  }
}

// The new address is saved only after its link is opened.
export async function requestEmail(user, body) {
  const email = readEmail(body?.email);
  if (typeof body.password !== 'string' || !(await checkPassword(body.password, user.passwordHash))) throw new HttpError(400, 'Current password is wrong');
  const token = await issue(user.id, 'EMAIL', email, 60);
  await sendMail({ to: email, subject: 'Confirm your email', link: `${appUrl()}/#/confirm-email/${token}` });
}

export async function confirmEmail(userId, body) {
  if (typeof body?.token !== 'string') {
    throw new HttpError(400, 'This link is invalid or has expired');
  }

  const tokenHash = digest(body.token);
  const now = new Date();

  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.authToken.findUnique({
        where: { tokenHash },
      });

      if (!row || row.type !== 'EMAIL' || row.expiresAt <= now) {
        throw new HttpError(400, 'This link is invalid or has expired');
      }

      // Check ownership BEFORE consuming the token.
      if (row.userId !== userId) {
        throw new HttpError(403, 'This link belongs to another account');
      }

      const consumed = await tx.authToken.deleteMany({
        where: {
          tokenHash,
          userId,
          type: 'EMAIL',
          expiresAt: { gt: now },
        },
      });

      if (consumed.count !== 1) {
        throw new HttpError(400, 'This link is invalid or has expired');
      }

      const updated = await tx.user.update({
        where: { id: userId },
        data: { email: row.email },
      });

      return profile(updated);
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new HttpError(409, 'That email cannot be used');
    }
    throw error;
  }
}
