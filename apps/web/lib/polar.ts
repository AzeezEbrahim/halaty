/**
 * Polar SDK singleton
 *
 * Used for server-side Polar API calls (e.g., checkout, subscriptions).
 */

import { Polar } from '@polar-sh/sdk';
import { POLAR_SERVER } from './constants/polar';

let polarInstance: Polar | null = null;

export function getPolar(): Polar {
  if (!polarInstance) {
    const accessToken = process.env.POLAR_ACCESS_TOKEN;
    if (!accessToken) {
      throw new Error('Missing POLAR_ACCESS_TOKEN environment variable');
    }
    polarInstance = new Polar({ accessToken, server: POLAR_SERVER });
  }
  return polarInstance;
}
