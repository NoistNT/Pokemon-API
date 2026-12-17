import { HttpException, HttpStatus } from '@nestjs/common';
import { URL } from 'url';

export const sanitizedString = (name: string) => name.trim().toLowerCase();

export const createHttpException = (message: string, status: HttpStatus): HttpException => {
  return new HttpException(message, status);
};

export const handleError = (error: unknown, defaultMessage: string): never => {
  if (error instanceof HttpException) {
    throw error;
  }

  console.error(defaultMessage, error);
  throw createHttpException(defaultMessage, HttpStatus.INTERNAL_SERVER_ERROR);
};

export const isValidUrlForApi = (url: string): boolean => {
  const base = process.env.BASE_URL;
  if (!base) return false;

  try {
    const parsedBase = new URL(base);
    const parsedUrl = new URL(url);
    if (!['http:', 'https:'].includes(parsedBase.protocol)) return false;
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
