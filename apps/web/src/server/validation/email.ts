import { z } from 'zod';

/** As the database keeps it: lower case, no spaces around. */
export const emailField = z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/);

export const INVALID_EMAIL = 'Confira o e-mail: ele precisa ter o formato nome@exemplo.com.';
