import { clsx, type ClassValue } from 'clsx';

/** Class name joiner. No tailwind-merge: the token scale makes conflicting utilities a bug, not a merge case. */
export function cn(...values: ClassValue[]): string {
  return clsx(values);
}
