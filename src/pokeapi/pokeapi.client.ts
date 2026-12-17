import { Cache } from '@nestjs/cache-manager';
import { BadGatewayException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import axios from 'axios';
import { z } from 'zod';
import { readThroughCache } from '../lib/cache';
import { ConcurrencyLimiter } from '../lib/concurrency';
import { POKEAPI_REQUEST_TIMEOUT_MS } from '../lib/constants';
import { getConfiguredBaseUrl, isValidUrlForApi } from '../lib/utils';
import type { PaginationQuery } from '../lib/validation';
import {
  POKEAPI_CACHE_TTL,
  POKEAPI_CONCURRENCY_LIMIT,
  PokeApiCacheTtl,
  upstreamPokemonCacheKey,
  upstreamPokemonListCacheKey,
} from './pokeapi-cache';
import { mapPokeApiPokemon, UpstreamDataError, UpstreamPokemon } from './pokeapi.mapper';

export interface UpstreamPokemonPage {
  count: number;
  pokemon: UpstreamPokemon[];
}

const pokeApiListSchema = z.object({
  count: z.number().int().nonnegative(),
  next: z.string().nullable(),
  previous: z.string().nullable(),
  results: z.array(z.object({ name: z.string().min(1) })),
});

const pokeApiTypeListSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string().min(1),
        url: z.string().url(),
      }),
    )
    .min(1),
});

const pokeApiTypeDetailSchema = z.object({
  name: z.string().min(1),
});

function parseOrFail<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new BadGatewayException('Malformed PokeAPI response');
  }
  return parsed.data;
}

@Injectable()
export class PokeApiClient {
  private readonly limiter: ConcurrencyLimiter;

  constructor(
    private readonly cache: Cache,
    @Inject(POKEAPI_CACHE_TTL) private readonly cacheTtl: PokeApiCacheTtl,
    @Inject(POKEAPI_CONCURRENCY_LIMIT) concurrencyLimit: number,
  ) {
    this.limiter = new ConcurrencyLimiter(concurrencyLimit);
  }

  private buildUrl(path: string, params?: Record<string, string | number>): string {
    const base = getConfiguredBaseUrl();
    if (!base) {
      throw new BadGatewayException('PokeAPI base URL is not configured or invalid');
    }

    const url = new URL(base.href);
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  private async getJson(url: string): Promise<unknown> {
    if (!isValidUrlForApi(url)) {
      throw new BadGatewayException('Attempted to access an invalid external URL');
    }

    try {
      const response = await axios.get<unknown>(url, {
        timeout: POKEAPI_REQUEST_TIMEOUT_MS,
      });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        throw new NotFoundException('Resource not found in PokeAPI');
      }
      throw new BadGatewayException('PokeAPI request failed');
    }
  }

  async fetchPokemon(idOrName: string): Promise<UpstreamPokemon> {
    const normalized = idOrName.trim().toLowerCase();
    return readThroughCache(
      this.cache,
      upstreamPokemonCacheKey(normalized),
      this.cacheTtl.detail,
      async () => {
        const data = await this.getJson(this.buildUrl(`pokemon/${encodeURIComponent(normalized)}`));
        try {
          return mapPokeApiPokemon(data);
        } catch (error) {
          if (error instanceof UpstreamDataError) {
            throw new BadGatewayException('Malformed PokeAPI response');
          }
          throw error;
        }
      },
    );
  }

  async fetchPokemonList({ limit, offset }: PaginationQuery): Promise<UpstreamPokemonPage> {
    return readThroughCache(
      this.cache,
      upstreamPokemonListCacheKey(limit, offset),
      this.cacheTtl.list,
      async () => {
        const data = await this.getJson(this.buildUrl('pokemon', { limit, offset }));
        const list = parseOrFail(pokeApiListSchema, data);
        const pokemon = await Promise.all(
          list.results.map((result) => this.limiter.run(() => this.fetchPokemon(result.name))),
        );
        return { count: list.count, pokemon };
      },
    );
  }

  async fetchTypes(): Promise<{ name: string; url: string }[]> {
    const listData = await this.getJson(this.buildUrl('type'));
    const list = parseOrFail(pokeApiTypeListSchema, listData);

    return Promise.all(
      list.results.map(async (type) => {
        const detailData = await this.limiter.run(() => this.getJson(type.url));
        const detail = parseOrFail(pokeApiTypeDetailSchema, detailData);
        const name = detail.name.trim().toLowerCase();
        if (!name) throw new BadGatewayException('Malformed PokeAPI response');
        return { name, url: type.url.trim() };
      }),
    );
  }
}
