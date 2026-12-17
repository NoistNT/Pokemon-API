import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import axios from 'axios';
import { z } from 'zod';
import { DEFAULT_POKEMON_LIMIT, POKEAPI_REQUEST_TIMEOUT_MS } from '../lib/constants';
import { isValidUrlForApi } from '../lib/utils';
import { mapPokeApiPokemon, UpstreamDataError, UpstreamPokemon } from './pokeapi.mapper';

const pokeApiListSchema = z.object({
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

@Injectable()
export class PokeApiClient {
  private buildUrl(path: string, params?: Record<string, string | number>): string {
    const base = process.env.BASE_URL;
    if (!base) {
      throw new BadGatewayException('PokeAPI base URL is not configured');
    }

    const url = new URL(base);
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
      if (error instanceof BadGatewayException) throw error;
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          throw new NotFoundException('Resource not found in PokeAPI');
        }
        throw new BadGatewayException('PokeAPI request failed');
      }
      throw new BadGatewayException('PokeAPI request failed');
    }
  }

  async fetchPokemon(idOrName: string | number): Promise<UpstreamPokemon> {
    const normalized = String(idOrName).trim().toLowerCase();
    const data = await this.getJson(
      this.buildUrl(`pokemon/${encodeURIComponent(normalized)}`),
    );

    try {
      return mapPokeApiPokemon(data);
    } catch (error) {
      if (error instanceof UpstreamDataError) {
        throw new BadGatewayException('Malformed PokeAPI response');
      }
      throw error;
    }
  }

  async fetchPokemonList(limit: number = DEFAULT_POKEMON_LIMIT): Promise<UpstreamPokemon[]> {
    const data = await this.getJson(this.buildUrl('pokemon', { limit }));
    const parsed = pokeApiListSchema.safeParse(data);
    if (!parsed.success) {
      throw new BadGatewayException('Malformed PokeAPI response');
    }

    return Promise.all(parsed.data.results.map((result) => this.fetchPokemon(result.name)));
  }

  async fetchTypes(): Promise<{ name: string; url: string }[]> {
    const listData = await this.getJson(this.buildUrl('type'));
    const parsedList = pokeApiTypeListSchema.safeParse(listData);
    if (!parsedList.success) {
      throw new BadGatewayException('Malformed PokeAPI response');
    }

    return Promise.all(
      parsedList.data.results.map(async (type) => {
        const detailData = await this.getJson(type.url);
        const parsedDetail = pokeApiTypeDetailSchema.safeParse(detailData);
        if (!parsedDetail.success) {
          throw new BadGatewayException('Malformed PokeAPI response');
        }

        const name = parsedDetail.data.name.trim().toLowerCase();
        if (!name) throw new BadGatewayException('Malformed PokeAPI response');
        return { name, url: type.url.trim() };
      }),
    );
  }
}
