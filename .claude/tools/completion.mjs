import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { price } from './claude-price.mjs'

const readJson = path => JSON.parse(readFileSync(path, 'utf8'))
const defaults = readJson(new URL('./completion-rates.json', import.meta.url))
const claudeRates = readJson(new URL('./token-prices.json', import.meta.url))
const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
const finite = value => Number.isFinite(value) && value >= 0
const count = value => Number.isSafeInteger(value) && value >= 0
const maybeCount = value => value === undefined || count(value)
const modelName = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(value) ?
  value : 'unknown'

function claudeEvent(record) {
  const { message } = record
  if (record.type !== 'assistant' || !message?.usage || message.model === '<synthetic>') return
  const u = message.usage
  const { input_tokens: input, output_tokens: output, cache_read_input_tokens: read,
    cache_creation_input_tokens: write, cache_creation: split } = u
  const short = split?.ephemeral_5m_input_tokens
  const long = split?.ephemeral_1h_input_tokens
  if (typeof message.id !== 'string' || !message.id || !count(input) || !count(output) ||
      ![read, write, short, long].every(maybeCount) ||
      (write !== undefined && (short !== undefined || long !== undefined) &&
        (short ?? 0) + (long ?? 0) !== write)) return null
  return { id: ['claude', message.id], model: modelName(message.model), input,
    cacheRead: read ?? 0, cacheWrite: write ?? ((short ?? 0) + (long ?? 0)), output, usage: u }
}

function codexEvent(record, context) {
  const p = record.payload
  if (record.type === 'session_meta') context.session = p?.id || p?.session_id || context.session
  if (record.type === 'turn_context') context.model = p?.model || context.fallbackModel
  if (record.type !== 'event_msg' || p?.type !== 'token_count' || !p.info) return
  const { last_token_usage: last, total_token_usage: total, last_usage_includes_reasoning: includes } = p.info
  const { input_tokens: input, output_tokens: output, cached_input_tokens: cached = 0,
    cache_write_input_tokens: write = 0, reasoning_output_tokens: reasoning = 0 } = last ?? {}
  if (!context.session || ![input, output, cached, write, reasoning].every(count) || cached > input) return null
  // Rate-limit updates can repeat a usage snapshot with a different ordinal.
  const snapshot = count(total?.input_tokens) && count(total?.output_tokens) ?
    [total.input_tokens, total.output_tokens, total.reasoning_output_tokens ?? 0] :
    record.id ?? record.ordinal ?? record.timestamp
  return { id: ['codex', context.session, snapshot], model: modelName(p.model || context.model),
    input: input - cached, cacheRead: cached, cacheWrite: write,
    output: includes === false ? output + reasoning : output, serviceTier: p.service_tier }
}

function * events(source, start, end, gaps, index) {
  let contents
  try { contents = readFileSync(source.file, 'utf8') } catch {
    gaps.add('source ' + index + ' unavailable')
    return
  }
  const context = { session: source.sessionId, model: source.model, fallbackModel: source.model }
  for (const line of contents.split('\n')) {
    if (!line.trim()) continue
    let record
    try { record = JSON.parse(line) } catch {
      gaps.add('source ' + index + ' has malformed records')
      continue
    }
    if (!record || typeof record !== 'object') continue
    const event = source.host === 'claude' ? claudeEvent(record) : codexEvent(record, context)
    if (event === undefined) continue
    const time = Date.parse(record.timestamp)
    if (time < start || time >= end) continue
    if (!event || !Number.isFinite(time)) {
      gaps.add('source ' + index + ' has incomplete usage records')
      continue
    }
    yield event
  }
}

function rateTable(table) {
  if (!validDate(table?.retrieved) || !table.source || typeof table.models !== 'object' || !table.models) {
    throw new Error('expected a dated rate table with a source and models')
  }
  return table
}

function eventPrice(event, host, table) {
  const { model, input, cacheRead, cacheWrite, output, usage, serviceTier } = event
  if (!Object.hasOwn(table.models, model)) return null
  const rate = table.models[model]
  if (!rate) return null
  if (host === 'claude') {
    // The existing Haiku table covers short prompts only.
    if (table === claudeRates && model === 'claude-haiku-5-5' &&
        input + cacheRead + cacheWrite > 100000) return null
    const usd = price(model, usage, table)
    return finite(usd) ? usd : null
  }
  if (cacheWrite || (serviceTier && serviceTier !== 'default' && serviceTier !== 'standard')) return null
  const tier = input + cacheRead > (rate.longAbove ?? Infinity) ? rate.long : rate
  if (!tier || ![tier.input, tier.cached, tier.output].every(finite)) return null
  return (input * tier.input + cacheRead * tier.cached + output * tier.output) / 1e6
}

export function completionReport(input) {
  const start = Date.parse(input.start)
  const end = Date.parse(input.end)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || !Array.isArray(input.sources)) {
    throw new Error('expected a report window and a list of input sources')
  }
  const tables = {
    claude: rateTable(input.rates?.claude ?? claudeRates),
    codex: rateTable(input.rates?.codex ?? defaults.codex)
  }
  const fx = input.fx === undefined ? defaults.fx : input.fx
  const conversion = validDate(fx?.date) && typeof fx.source === 'string' && fx.source &&
    finite(fx.usdPerEur) && fx.usdPerEur > 0 ?
    { date: fx.date, source: fx.source, usdPerEur: fx.usdPerEur } : null
  const models = new Map()
  const seen = new Set()
  const gaps = new Set()
  const unpriced = new Set()
  let cost = 0
  let priced = 0
  for (const [index, source] of input.sources.entries()) {
    const host = source?.host
    if (host !== 'claude' && host !== 'codex') throw new Error('expected claude or codex as source host')
    for (const event of events(source, start, end, gaps, index + 1)) {
      const key = JSON.stringify(event.id)
      if (seen.has(key)) continue
      seen.add(key)
      const modelKey = host + ':' + event.model
      if (!models.has(modelKey)) models.set(modelKey, {
        host, model: event.model, events: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0
      })
      const row = models.get(modelKey)
      for (const field of ['input', 'cacheRead', 'cacheWrite', 'output']) row[field] += event[field]
      row.events++
      const usd = eventPrice(event, host, tables[host])
      if (usd === null) unpriced.add(event.model)
      else {
        cost += usd
        priced++
      }
    }
  }
  if (input.coverage !== 'complete') gaps.add('complete source coverage was not confirmed')
  const coverage = seen.size === 0 ? 'unavailable' : gaps.size ? 'partial' : 'complete'
  const { minutes, basis } = input.humanEstimate ?? {}
  const elapsedMs = end - start
  return {
    elapsedMs, coverage, gaps: [...gaps], events: seen.size, models: [...models.values()],
    estimate: {
      label: 'API-equivalent estimate',
      status: priced === 0 ? 'unavailable' : coverage === 'partial' || unpriced.size ? 'partial' : 'complete',
      usd: priced ? cost : null,
      eur: priced && conversion ? cost / conversion.usdPerEur : null,
      unpricedModels: [...unpriced],
      rates: Object.fromEntries(Object.entries(tables).map(([host, { source, retrieved }]) =>
        [host, { source, retrieved }])),
      fx: conversion
    },
    humanEffort: finite(minutes) && typeof basis === 'string' && basis.trim() ?
      { minutes, basis, savedMinutes: minutes - elapsedMs / 60000 } : null
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('usage: completion.mjs <input.json>')
    console.log(JSON.stringify(completionReport(readJson(resolve(process.argv[2]))), null, 2))
  } catch (error) {
    console.error('completion: ' + (error instanceof SyntaxError ? 'invalid input JSON' : error.message))
    process.exitCode = 1
  }
}
