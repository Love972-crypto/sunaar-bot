import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { login, logout, requireAuth, session } from '../security/auth.js';

const router = Router();

router.post('/login', asyncHandler(login));
router.post('/logout', logout);
router.get('/session', requireAuth, session);

export default router;
