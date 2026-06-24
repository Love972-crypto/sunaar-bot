import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { login } from '../security/auth.js';

const router = Router();

router.post('/login', asyncHandler(login));

export default router;
