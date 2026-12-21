// USD for one message, or null when there is no rate to use: an unknown model,
// or a fast message for a model with no fast rates. Never a guessed rate.
// Fast mode scales the cache rates by the same factor as input (the pricing
// page stacks the cache multipliers on top of the fast rate).
export function price(model, u, prices) {
  const r = Object.hasOwn(prices.models, model) ? prices.models[model] : null
  const fast = u.speed === 'fast'
  if (!r || (fast && !r.fast)) return null
  const k = fast ? r.fast.input / r.input : 1
  const cc = u.cache_creation
  const split = typeof cc?.ephemeral_5m_input_tokens === 'number' || typeof cc?.ephemeral_1h_input_tokens === 'number'
  const w5 = split ? cc.ephemeral_5m_input_tokens ?? 0 : u.cache_creation_input_tokens ?? 0
  const w1 = split ? cc.ephemeral_1h_input_tokens ?? 0 : 0
  return (
    (u.input_tokens ?? 0) * (fast ? r.fast.input : r.input) +
    w5 * r.cache_write_5m * k +
    w1 * r.cache_write_1h * k +
    (u.cache_read_input_tokens ?? 0) * r.cache_read * k +
    (u.output_tokens ?? 0) * (fast ? r.fast.output : r.output)
  ) / 1e6
}
