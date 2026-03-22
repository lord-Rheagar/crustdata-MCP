# crustdata-mcp-server

A native [Model Context Protocol](https://modelcontextprotocol.io/) server for [Crustdata's](https://crustdata.com/) real-time B2B data API. Turns Claude Desktop, Cursor, and other MCP clients into B2B research analysts with natural language access to company enrichment, people search, job listings, web search, and social activity data.

## Quick Start

### Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "crustdata": {
      "command": "npx",
      "args": ["-y", "crustdata-mcp-server"],
      "env": {
        "CRUSTDATA_API_TOKEN": "your-token-here"
      }
    }
  }
}
```

Config file location:
- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

Restart Claude Desktop after saving.

### Mock Mode

Omit the `env` block (or don't set `CRUSTDATA_API_TOKEN`) and the server automatically runs with realistic mock data — no API key needed to try it out.

```json
{
  "mcpServers": {
    "crustdata": {
      "command": "npx",
      "args": ["-y", "crustdata-mcp-server"]
    }
  }
}
```

## Tools

| Tool | Description |
|------|-------------|
| `search_companies` | Find companies by industry, headcount, location, funding, revenue |
| `enrich_company` | Deep-dive into one company by domain, name, or ID |
| `search_people` | Find professionals by title, company, seniority, location, skills |
| `enrich_person` | Deep-dive into one person by LinkedIn URL or email |
| `search_jobs` | Search job listings by title, company, location, seniority |
| `web_search` | Search the web for news, articles, and mentions |
| `get_social_posts` | Get LinkedIn posts and engagement metrics for a person |

## Example Workflow

```
You: Find me Series B SaaS companies in NYC with over 200 employees

Claude: [calls search_companies] Found 3 companies...

You: Enrich the top result and find their VP of Engineering

Claude: [calls enrich_company + search_people] Here's TechNova AI...
        James Park is VP of Engineering...

You: What has James been posting about recently?

Claude: [calls get_social_posts] His recent posts focus on...
```

In one conversation: company discovery → enrichment → decision-maker identification → personalized talking points for outreach.

## Features

- **7 tools** covering Crustdata's full API surface (company, people, jobs, web search, social)
- **Auto-detect mock mode** — runs with realistic sample data when no API token is set
- **Input normalization** — handles messy LLM-generated URLs and domains (strips protocols, query params, trailing slashes)
- **Structured error messages** — clear, actionable errors for auth failures, rate limits, timeouts
- **Zero config** — install with `npx`, no build step needed

## Requirements

- Node.js 18 or higher

## Development

```bash
git clone https://github.com/YOUR_USERNAME/crustdata-mcp-server.git
cd crustdata-mcp-server
npm install
npm run build
```

Test locally with Claude Desktop by pointing to the built file:

```json
{
  "mcpServers": {
    "crustdata": {
      "command": "node",
      "args": ["/absolute/path/to/crustdata-mcp-server/build/index.js"]
    }
  }
}
```

## License

MIT
