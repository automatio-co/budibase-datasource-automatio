import schema from "../schema.json"
import { AutomatioClient } from "./client"

/** Budibase fills every field of a query with text, also the empty ones. */
type Fields = Record<string, unknown>
const text = (value: unknown) => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "")

function needed(fields: Fields, name: string, label: string): string {
  const value = text(fields[name])
  if (!value) throw new Error(`${label} is empty.`)
  return value
}

/** One method per query in schema.json. Budibase calls them by name. */
class AutomatioDatasource {
  private readonly client: AutomatioClient

  constructor(config: { apiKey?: string }) {
    this.client = new AutomatioClient(config.apiKey?.trim() ?? "")
  }

  async testConnection(): Promise<{ connected: boolean; error?: string }> {
    try {
      await this.client.checkKey()
      return { connected: true }
    } catch (error) {
      return { connected: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  search(fields: Fields) {
    return this.client.search(needed(fields, "query", "Search for"), text(fields.country) || undefined)
  }

  readPage(fields: Fields) {
    return this.client.readPage(needed(fields, "url", "Address of the page"))
  }

  screenshot(fields: Fields) {
    const whole = fields.fullPage === true || text(fields.fullPage) === "true"
    return this.client.screenshot(needed(fields, "url", "Address of the page"), whole)
  }

  startTask(fields: Fields) {
    const goal = needed(fields, "goal", "What the agent should do")
    return this.client.startTask(goal, text(fields.idempotencyKey) || `budibase-${crypto.randomUUID()}`)
  }

  getTask(fields: Fields) {
    return this.client.getTask(needed(fields, "id", "Id of the task"))
  }
}

export { AutomatioDatasource as integration, schema }
