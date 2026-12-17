import { HttpException, HttpStatus } from '@nestjs/common';
import { URL } from 'url';

export const sanitizedString = (name: string) => name.trim().toLowerCase();

export function validateEnvVariables() {
  const { BASE_URL, TOTAL_POKEMONS } = process.env;
  if (!BASE_URL || !TOTAL_POKEMONS) {
    throw new HttpException(
      'Required environment variables are not defined',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  // Validate BASE_URL
  try {
    const parsedUrl = new URL(BASE_URL);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('BASE_URL must use http or https protocol.');
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (error) {
    throw new HttpException(
      'BASE_URL is not a valid URL in environment variables or uses an invalid protocol.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  // Validate TOTAL_POKEMONS
  const totalPokemonsNum = parseInt(TOTAL_POKEMONS, 10);
  if (isNaN(totalPokemonsNum) || totalPokemonsNum <= 0) {
    throw new HttpException('TOTAL_POKEMONS must be a positive integer.', HttpStatus.INTERNAL_SERVER_ERROR);
  }
}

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
