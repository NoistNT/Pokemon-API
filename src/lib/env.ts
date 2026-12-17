const REQUIRED_ENV_KEYS = [
  'MONGODB_URI',
  'BASE_URL',
  'TOTAL_POKEMONS',
  'SEEDER_API_KEY',
] as const;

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

  const baseUrl = String(config.BASE_URL).trim();
  try {
    const parsedBaseUrl = new URL(baseUrl);
    if (!['http:', 'https:'].includes(parsedBaseUrl.protocol)) {
      throw new Error('BASE_URL must use http or https');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'BASE_URL must use http or https') {
      throw error;
    }
    throw new Error('BASE_URL must be a valid http or https URL');
  }

  const totalPokemonsRaw = String(config.TOTAL_POKEMONS).trim();
  if (!/^[1-9]\d*$/.test(totalPokemonsRaw) || !Number.isSafeInteger(Number(totalPokemonsRaw))) {
    throw new Error('TOTAL_POKEMONS must be a positive integer');
  }

  return {
    ...config,
    MONGODB_URI: mongooseUri,
    BASE_URL: baseUrl,
    TOTAL_POKEMONS: totalPokemonsRaw,
    SEEDER_API_KEY: String(config.SEEDER_API_KEY).trim(),
  };
}
