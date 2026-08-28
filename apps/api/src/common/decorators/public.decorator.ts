import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Exempts a controller or handler from the global AuthGuard (used by /auth/* and /health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
