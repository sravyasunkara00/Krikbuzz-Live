import { Router } from 'express';
import * as auth from '../services/authService.js';
import * as account from '../services/accountService.js';
import { prisma } from '../lib/prisma.js';
import { COOKIE, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const registerLimit = rateLimit({ max: 20, windowMs: 15 * 60_000 });
const loginLimit = rateLimit({ max: 20, windowMs: 15 * 60_000 });
const recoveryLimit = rateLimit({ max: 20, windowMs: 15 * 60_000 });
const passwordLimit = rateLimit({ max: 20, windowMs: 15 * 60_000 });
const emailLimit = rateLimit({ max: 20, windowMs: 15 * 60_000 });

const options = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

const ok = (res, data = null) => res.json({ success: true, data });

const signIn = (res, session, status) =>
  res
    .cookie(COOKIE, session.token, {
      ...options(),
      maxAge: auth.SESSION_MS,
    })
    .status(status)
    .json({
      success: true,
      data: { user: session.user },
    });

export const authRouter = Router();

authRouter.post('/register', registerLimit, async (req, res) =>
  signIn(res, await auth.register(req.body), 201)
);

authRouter.post('/login', loginLimit, async (req, res) =>
  signIn(res, await auth.login(req.body), 200)
);

authRouter.get('/me', requireAuth, (req, res) =>
  ok(res, auth.profile(req.user))
);

authRouter.post('/logout', requireAuth, async (req, res) => {
  await prisma.session.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(COOKIE, options());
  ok(res);
});

authRouter.post('/forgot-password', recoveryLimit, async (req, res) => {
  await account.forgotPassword(req.body);
  ok(res, {
    message: 'If that email is registered, a reset link has been sent',
  });
});

authRouter.post('/reset-password', recoveryLimit, async (req, res) => {
  await account.resetPassword(req.body);
  ok(res);
});

// No user ID in any path: you can only ever reach your own profile.
export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get('/', (req, res) =>
  ok(res, auth.profile(req.user))
);

profileRouter.patch('/', async (req, res) =>
  ok(res, await account.updateProfile(req.user.id, req.body))
);

profileRouter.put('/password', passwordLimit, async (req, res) => {
  await account.changePassword(req.user, req.sessionId, req.body);
  ok(res);
});

profileRouter.post('/email', emailLimit, async (req, res) => {
  await account.requestEmail(req.user, req.body);
  ok(res);
});

profileRouter.post('/email/confirm', emailLimit, async (req, res) => {
  ok(res, await account.confirmEmail(req.user.id, req.body));
});