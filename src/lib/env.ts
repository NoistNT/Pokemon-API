const REQUIRED_ENV_KEYS = [
  'MONGODB_URI',
  'BASE_URL',
  'CORS_ORIGIN',
  'TOTAL_POKEMONS',
  'SEEDER_API_KEY',
] as const;

function validateHttpUrl(key: string, value: unknown): string {
  const trimmed = String(value).trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${key} must be a valid http or https URL`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${key} must use http or https`);
  }
  return trimmed;
}

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const missing = REQUIRED_ENV_KEYS.filter((key) => {
    const value = config[key];
    return typeof value !== 'string' || value.trim().length === 0;
  });

  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  const mongooseUri = String(config.MONGODB_URI).trim();
  if (!/^mongodb(\+srv)?:\/\//.test(mongooseUri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  }

  const baseUrl = validateHttpUrl('BASE_URL', config.BASE_URL);
  const corsOrigin = new URL(validateHttpUrl('CORS_ORIGIN', config.CORS_ORIGIN)).origin;

  const totalPokemonsRaw = String(config.TOTAL_POKEMONS).trim();
  if (!/^[1-9]\d*$/.test(totalPokemonsRaw) || !Number.isSafeInteger(Number(totalPokemonsRaw))) {
    throw new Error('TOTAL_POKEMONS must be a positive integer');
  }

  return {
    ...config,
    MONGODB_URI: mongooseUri,
    BASE_URL: baseUrl,
    CORS_ORIGIN: corsOrigin,
    TOTAL_POKEMONS: totalPokemonsRaw,
    SEEDER_API_KEY: String(config.SEEDER_API_KEY).trim(),
  };
}
