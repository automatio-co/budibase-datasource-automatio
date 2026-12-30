# Automatio for Budibase

A datasource plugin for [Budibase](https://budibase.com): give an [Automatio](https://automatio.ai) agent a task, search the web, read a page or take a screenshot, from a screen or an automation.

It needs a self-hosted Budibase. Budibase Cloud does not run datasource plugins.

**Budibase 4.6.0 starts plugins without network access, so no datasource plugin that calls a server works there.** Use 4.5.0 until Budibase has fixed it.

## Install

In Budibase open Settings, Plugins, Add plugin, choose Github and enter

```
https://github.com/automatio-co/budibase-datasource-automatio
```

or choose NPM and enter `https://www.npmjs.com/package/budibase-datasource-automatio`. Then add a new data source of the type Automatio.

It asks for an [API key](https://automatio.ai/integrations?tab=api-keys). Tick "Agent runs" for tasks and the web tools for the other queries. An account starts with 1,000 free credits, no card. The key stays on your Budibase server. Give it a credit limit: everyone who can use a query spends credits.

## Queries

| Query | You enter | You get |
|---|---|---|
| Search the web | What to search for, a country code such as `de` (optional) | Rows with `title`, `url`, `description` |
| Read a page | An address | `url`, `title`, `content` |
| Take a screenshot | An address, whole page or not | `screenshotUrl`, `expiresAt` |
| Start a task | The goal: what the agent should do. An own key (optional) | `id`, `status` |
| Get a task | The `id` | `status`, `result`, `creditsSpent` |

A task takes from ten seconds to many minutes, and Budibase stops a query after 15 seconds. So a task is two queries: "Start a task" returns at once, "Get a task" shows how far it is. `status` is `running`, `awaiting_input`, `completed`, `failed` or `cancelled`. `withheld` is `true` when Automatio does not hand the answer to this key.

### Example: a description for every new product

1. An automation starts when a row is created. It runs "Start a task" with the goal `Look up {{ name }} on the web and describe it in 60 words.` and the own key `product-{{ rowId }}`, and saves the `id` in the row. The same key never starts a second task, so a repeated automation costs nothing more.
2. A second automation runs every five minutes. For each row with an `id` and no description it runs "Get a task" and saves `result` once `status` is `completed`.

If a search or a page takes longer than 15 seconds, raise `QUERY_THREAD_TIMEOUT` (milliseconds) on your Budibase server.

## Development

```bash
npm install
npm run check && npm run build && npm test
```

The build is in `dist`. The workflow installs it in a new Budibase and runs every query.

Questions: support@automatio.ai. MIT licence. The text you enter is sent to Automatio, see the [privacy policy](https://automatio.ai/privacy).
