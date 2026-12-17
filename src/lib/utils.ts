import { ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import { URL } from 'url';

export const sanitizedString = (name: string) => name.trim().toLowerCase();

export const getConfiguredBaseUrl = (): URL | null => {
  const base = process.env.BASE_URL;
  if (!base) return null;

  try {
    const parsedBase = new URL(base);
    if (!['http:', 'https:'].includes(parsedBase.protocol)) return null;
    return parsedBase;
  } catch {
    return null;
  }
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: unknown }).code === 11000;

export const handleError = (error: unknown, defaultMessage: string): never => {
  if (error instanceof HttpException) {
    throw error;
  }
  if (isDuplicateKeyError(error)) {
    throw new ConflictException('Resource already exists');
  }

  console.error(defaultMessage, error);
  throw new HttpException(defaultMessage, HttpStatus.INTERNAL_SERVER_ERROR);
};

export const isValidUrlForApi = (url: string): boolean => {
  const parsedBase = getConfiguredBaseUrl();
  if (!parsedBase) return false;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.username || parsedUrl.password) return false;
    if (parsedUrl.protocol !== parsedBase.protocol || parsedUrl.host !== parsedBase.host) {
      return false;
    }

    const basePath = parsedBase.pathname.replace(/\/+$/, '');
    return (
      parsedUrl.pathname === basePath || parsedUrl.pathname.startsWith(`${basePath}/`)
    );
  } catch {
    return false;
  }
};
