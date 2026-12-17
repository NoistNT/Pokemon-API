# In-memory caching and rate limiting on a single Render instance

Caching and rate limiting live in process memory (`@nestjs/cache-manager` and `@nestjs/throttler` default stores) because the API runs as one long-lived Render web service. This avoids adding Redis and its credentials for a single-instance deployment, and lets rate limiting track real client IPs by trusting one Render proxy hop. The trade-off is that adding another instance would split both caches and rate-limit counters; horizontal scaling requires a shared store such as Redis.

## Considered Options

- Redis-backed cache and throttler storage now: dropped because it adds infrastructure for a single-instance deployment.
- No caching: dropped because PokeAPI's fair-use policy asks consumers to cache locally, and the Upstream Pokemon list fetches a detail record per Pokemon.
