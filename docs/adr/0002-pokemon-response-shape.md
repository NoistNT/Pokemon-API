# One Pokemon response shape

Every Pokemon endpoint, whether returning a **Local Pokemon** or an **Upstream Pokemon**, returns the same DTO: `id` (local MongoDB `_id` or null), `pokeapiId` (PokeAPI ID or null), `name`, `image`, base stats, `height`, `weight`, populated `types` entries (`id` or null, and `name`), and `userCreated` (`true` for **Local Pokemon**, `false` for **Upstream Pokemon**). This ends the divergence between database documents, raw PokeAPI objects, and Mongoose query leakage. The PokeWiki frontend is updated to consume this shape; no backward-compatibility layer is kept.
