import { env } from '@/config/env';

import { apiAuthService } from './api-auth-service';
import type { AuthService } from './auth-contract';
import { mockAuthService } from './mock-auth-service';

export const isApiAuthEnabled = env.apiUrl !== '';

export const authService: AuthService = isApiAuthEnabled ? apiAuthService : mockAuthService;
