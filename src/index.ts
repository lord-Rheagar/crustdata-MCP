#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CrustdataClient, CrustdataError } from "./client.js";

// --- Input normalization helpers ---

function normalizeDomain(input: string): string {
  let domain = input.trim();
  domain = domain.replace(/^https?:\/\//, "");
  domain = domain.replace(/^www\./, "");
  domain = domain.replace(/\/+$/, "");
  return domain;
}

function normalizeLinkedInUrl(input: string): string {
  let url = input.trim();
  // Ensure it has a protocol
  if (!url.startsWith("http")) {
    url = `https://${url}`;
  }
  // Strip query params
  const qIndex = url.indexOf("?");
  if (qIndex !== -1) url = url.substring(0, qIndex);
  // Strip trailing slash
  url = url.replace(/\/+$/, "");
  // Ensure www prefix for consistency with Crustdata API
  url = url.replace("://linkedin.com", "://www.linkedin.com");
  return url;
}

// --- Filter builders ---

function buildCompanyFilters(params: {
  industry?: string;
  headcount_range?: string;
  location?: string;
  funding_status?: string;
  revenue_min?: number;
  revenue_max?: number;
}): Record<string, unknown>[] {
  const filters: Record<string, unknown>[] = [];

  if (params.industry) {
    filters.push({
      filter_type: "INDUSTRY",
      type: "in",
      value: [params.industry],
    });
  }
  if (params.headcount_range) {
    filters.push({
      filter_type: "COMPANY_HEADCOUNT",
      type: "in",
      value: [params.headcount_range],
    });
  }
  if (params.location) {
    filters.push({
      filter_type: "REGION",
      type: "in",
      value: [params.location],
    });
  }
  if (params.funding_status) {
    filters.push({
      filter_type: "ACCOUNT_ACTIVITIES",
      type: "in",
      value: [params.funding_status],
    });
  }
  if (params.revenue_min !== undefined || params.revenue_max !== undefined) {
    filters.push({
      filter_type: "ANNUAL_REVENUE",
      type: "between",
      value: {
        min: params.revenue_min ?? 0,
        max: params.revenue_max ?? 999999,
      },
      sub_filter: "USD",
    });
  }
  return filters;
}

function buildPeopleFilters(params: {
  current_title?: string;
  current_company?: string;
  seniority?: string;
  location?: string;
  skills?: string;
}): Record<string, unknown>[] {
  const filters: Record<string, unknown>[] = [];

  if (params.current_title) {
    filters.push({
      filter_type: "CURRENT_TITLE",
      type: "in",
      value: [params.current_title],
    });
  }
  if (params.current_company) {
    filters.push({
      filter_type: "CURRENT_COMPANY",
      type: "in",
      value: [params.current_company],
    });
  }
  if (params.seniority) {
    filters.push({
      filter_type: "SENIORITY_LEVEL",
      type: "in",
      value: [params.seniority],
    });
  }
  if (params.location) {
    filters.push({
      filter_type: "LOCATION",
      type: "in",
      value: [params.location],
    });
  }
  if (params.skills) {
    filters.push({
      filter_type: "SKILLS",
      type: "in",
      value: [params.skills],
    });
  }
  return filters;
}

// --- Response formatters ---

function formatCompanyList(data: Record<string, unknown>): string {
  const companies = data.companies as Record<string, unknown>[] | undefined;
  if (!companies?.length) return "No companies found matching your criteria.";

  const total = data.total_display_count ?? companies.length;
  const lines = companies.map((c, i) => {
    const parts = [
      `${i + 1}. **${c.company_name}** (${c.company_website})`,
      `   Industry: ${c.industry ?? "N/A"}`,
      `   HQ: ${c.headquarters ?? "N/A"}`,
      `   Headcount: ${c.headcount ?? "N/A"}`,
      `   Funding: ${c.last_funding_round ?? "N/A"} — $${formatNumber(c.crunchbase_total_investment_usd as number | undefined)} raised`,
      `   YoY Growth: ${c.employee_growth_yoy ? `${Math.round((c.employee_growth_yoy as number) * 100)}%` : "N/A"}`,
    ];
    return parts.join("\n");
  });

  const header =
    data._mock === true
      ? `**[MOCK DATA]** Showing ${companies.length} of ${total} companies:\n`
      : `Showing ${companies.length} of ${total} companies:\n`;

  return header + "\n" + lines.join("\n\n");
}

function formatCompanyDetail(data: Record<string, unknown>): string {
  const mock = data._mock === true ? "**[MOCK DATA]**\n\n" : "";
  const sections = [
    `# ${data.company_name}`,
    `**Website:** ${data.company_website}`,
    `**Industry:** ${data.industry ?? "N/A"} ${data.sub_industry ? `> ${data.sub_industry}` : ""}`,
    `**HQ:** ${data.headquarters ?? "N/A"}`,
    `**Founded:** ${data.founded_year ?? "N/A"}`,
    `**Headcount:** ${data.headcount ?? "N/A"}`,
    `**YoY Employee Growth:** ${data.employee_growth_yoy ? `${Math.round((data.employee_growth_yoy as number) * 100)}%` : "N/A"}`,
    `**Valuation:** $${formatNumber(data.valuation_usd as number | undefined)}`,
    `**Total Funding:** $${formatNumber(data.crunchbase_total_investment_usd as number | undefined)}`,
    `**Last Round:** ${data.last_funding_round ?? "N/A"} (${data.last_funding_date ?? "N/A"})`,
    `**Est. Revenue:** $${formatNumber(data.annual_revenue_usd as number | undefined)}`,
    `**Monthly Visitors:** ${formatNumber(data.monthly_visitors as number | undefined)}`,
    `**Open Jobs:** ${data.open_jobs_count ?? "N/A"}`,
  ];

  if (data.description) {
    sections.push(`\n**About:** ${data.description}`);
  }

  const deptHeadcount = data.department_headcount as
    | Record<string, number>
    | undefined;
  if (deptHeadcount) {
    const deptLines = Object.entries(deptHeadcount)
      .map(([dept, count]) => `  - ${dept}: ${count}`)
      .join("\n");
    sections.push(`\n**Department Breakdown:**\n${deptLines}`);
  }

  if (data.technology_stack) {
    sections.push(
      `\n**Tech Stack:** ${(data.technology_stack as string[]).join(", ")}`,
    );
  }

  const founders = data.founders as
    | { name: string; linkedin_url: string }[]
    | undefined;
  if (founders?.length) {
    const fLines = founders
      .map((f) => `  - ${f.name} (${f.linkedin_url})`)
      .join("\n");
    sections.push(`\n**Founders:**\n${fLines}`);
  }

  if (data.glassdoor_overall_rating) {
    sections.push(
      `\n**Glassdoor:** ${data.glassdoor_overall_rating}/5 overall, CEO Approval: ${data.glassdoor_ceo_approval ? `${Math.round((data.glassdoor_ceo_approval as number) * 100)}%` : "N/A"}`,
    );
  }

  return mock + sections.join("\n");
}

function formatPeopleList(data: Record<string, unknown>): string {
  const people = data.people as Record<string, unknown>[] | undefined;
  if (!people?.length) return "No people found matching your criteria.";

  const total = data.total_display_count ?? people.length;
  const lines = people.map((p, i) => {
    const parts = [
      `${i + 1}. **${p.name}** — ${p.current_title}`,
      `   Company: ${p.current_company}`,
      `   Location: ${p.location ?? "N/A"}`,
      `   LinkedIn: ${p.linkedin_url}`,
    ];
    if (p.headline) parts.push(`   "${p.headline}"`);
    return parts.join("\n");
  });

  const header =
    data._mock === true
      ? `**[MOCK DATA]** Showing ${people.length} of ${total} people:\n`
      : `Showing ${people.length} of ${total} people:\n`;

  return header + "\n" + lines.join("\n\n");
}

function formatPersonDetail(data: Record<string, unknown>): string {
  const mock = data._mock === true ? "**[MOCK DATA]**\n\n" : "";
  const sections = [
    `# ${data.name}`,
    `**Title:** ${data.current_title} at ${data.current_company}`,
    `**Location:** ${data.location ?? "N/A"}`,
    `**LinkedIn:** ${data.linkedin_url}`,
    `**Email:** ${data.email ?? "N/A"}`,
    `**Headline:** ${data.headline ?? "N/A"}`,
  ];

  const history = data.employment_history as
    | { company: string; title: string; start_date: string; end_date: string | null }[]
    | undefined;
  if (history?.length) {
    const hLines = history
      .map(
        (h) =>
          `  - **${h.title}** at ${h.company} (${h.start_date} — ${h.end_date ?? "Present"})`,
      )
      .join("\n");
    sections.push(`\n**Experience:**\n${hLines}`);
  }

  const education = data.education as
    | { institution: string; degree: string; field: string; graduation_year: number }[]
    | undefined;
  if (education?.length) {
    const eLines = education
      .map((e) => `  - ${e.degree} ${e.field}, ${e.institution} (${e.graduation_year})`)
      .join("\n");
    sections.push(`\n**Education:**\n${eLines}`);
  }

  if (data.skills) {
    sections.push(`\n**Skills:** ${(data.skills as string[]).join(", ")}`);
  }

  return mock + sections.join("\n");
}

function formatJobListings(data: Record<string, unknown>): string {
  const jobs = data.jobs as Record<string, unknown>[] | undefined;
  if (!jobs?.length) return "No job listings found matching your criteria.";

  const total = data.total_display_count ?? jobs.length;
  const lines = jobs.map((j, i) => {
    const parts = [
      `${i + 1}. **${j.title}** at ${j.company_name}`,
      `   Location: ${j.location ?? "N/A"} (${j.workplace_type ?? "N/A"})`,
      `   Seniority: ${j.seniority ?? "N/A"} | Department: ${j.department ?? "N/A"}`,
      `   Posted: ${j.posted_date ?? "N/A"}`,
    ];
    if (j.description_snippet) parts.push(`   "${j.description_snippet}"`);
    return parts.join("\n");
  });

  const header =
    data._mock === true
      ? `**[MOCK DATA]** Showing ${jobs.length} of ${total} job listings:\n`
      : `Showing ${jobs.length} of ${total} job listings:\n`;

  return header + "\n" + lines.join("\n\n");
}

function formatWebSearchResults(data: Record<string, unknown>): string {
  const results = data.results as Record<string, unknown>[] | undefined;
  if (!results?.length) return "No web search results found.";

  const lines = results.map((r, i) => {
    const parts = [
      `${i + 1}. **${r.title}**`,
      `   ${r.url}`,
      `   ${r.snippet ?? ""}`,
    ];
    return parts.join("\n");
  });

  const header =
    data._mock === true
      ? `**[MOCK DATA]** Web search results:\n`
      : `Web search results:\n`;

  return header + "\n" + lines.join("\n\n");
}

function formatSocialPosts(data: Record<string, unknown>): string {
  const posts = data.posts as Record<string, unknown>[] | undefined;
  if (!posts?.length) return "No social posts found for this person.";

  const lines = posts.map((p, i) => {
    const parts = [
      `${i + 1}. (${p.posted_date})`,
      `   "${p.content}"`,
      `   Likes: ${p.likes} | Comments: ${p.comments} | Shares: ${p.shares}`,
    ];
    return parts.join("\n");
  });

  const header =
    data._mock === true
      ? `**[MOCK DATA]** Recent LinkedIn posts:\n`
      : `Recent LinkedIn posts:\n`;

  return header + "\n" + lines.join("\n\n");
}

function formatNumber(n: number | undefined | null): string {
  if (n == null) return "N/A";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// --- Tool result helpers ---

function success(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function error(message: string) {
  return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true as const };
}

// --- Main ---

const client = new CrustdataClient();

const server = new McpServer({
  name: "crustdata",
  version: "1.0.0",
});

// Tool 1: search_companies
server.tool(
  "search_companies",
  "Search for companies using filters like industry, location, headcount range, funding status, and revenue. Returns a paginated list of matching companies with key metrics. Use this when looking for multiple companies matching criteria — for details on ONE specific company, use enrich_company instead.",
  {
    industry: z.string().optional().describe("Industry to filter by, e.g. 'Software Development', 'Data Infrastructure', 'Cloud Computing'"),
    headcount_range: z.string().optional().describe("Employee count range. Valid: '1-10', '11-50', '51-200', '201-500', '501-1,000', '1,001-5,000', '5,001-10,000', '10,001+'"),
    location: z.string().optional().describe("HQ location, e.g. 'New York, NY', 'San Francisco, CA'"),
    funding_status: z.string().optional().describe("Funding activity filter, e.g. 'Funding events in past 12 months'"),
    revenue_min: z.number().optional().describe("Minimum annual revenue in millions USD"),
    revenue_max: z.number().optional().describe("Maximum annual revenue in millions USD"),
    page: z.number().optional().describe("Page number for pagination (default: 1, 25 results per page)"),
  },
  async (params) => {
    try {
      const filters = buildCompanyFilters(params);
      const data = await client.searchCompanies(filters, params.page ?? 1);
      return success(formatCompanyList(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 2: enrich_company
server.tool(
  "enrich_company",
  "Get detailed information about a specific company by its domain, name, or Crustdata ID. Returns comprehensive firmographic data including headcount, funding, revenue, tech stack, department breakdown, Glassdoor ratings, and more. Use this for deep-diving into ONE company — for searching multiple companies, use search_companies instead.",
  {
    domain: z.string().optional().describe("Company website domain, e.g. 'stripe.com', 'openai.com'"),
    name: z.string().optional().describe("Company name, e.g. 'Stripe', 'OpenAI'"),
    id: z.string().optional().describe("Crustdata company ID"),
    fields: z.array(z.string()).optional().describe("Specific fields to return (omit for all available fields)"),
  },
  async (params) => {
    if (!params.domain && !params.name && !params.id) {
      return error("Provide at least one of: domain, name, or id.");
    }
    try {
      const normalized = {
        ...params,
        domain: params.domain ? normalizeDomain(params.domain) : undefined,
      };
      const data = await client.enrichCompany(normalized);
      return success(formatCompanyDetail(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 3: search_people
server.tool(
  "search_people",
  "Search for professionals using filters like job title, company, seniority level, location, and skills. Returns a paginated list of matching people with their current roles. Use this to find people matching criteria — for details on ONE specific person, use enrich_person instead.",
  {
    current_title: z.string().optional().describe("Job title to search, e.g. 'VP of Engineering', 'CTO', 'Head of Sales'"),
    current_company: z.string().optional().describe("Company name to filter by"),
    seniority: z.string().optional().describe("Seniority level: 'entry-level', 'mid-level', 'senior-level', 'executive'"),
    location: z.string().optional().describe("Location to filter by, e.g. 'New York, NY'"),
    skills: z.string().optional().describe("Skills to filter by, e.g. 'Python', 'Machine Learning'"),
    page: z.number().optional().describe("Page number for pagination (default: 1, 25 results per page)"),
  },
  async (params) => {
    try {
      const filters = buildPeopleFilters(params);
      const data = await client.searchPeople(filters, params.page ?? 1);
      return success(formatPeopleList(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 4: enrich_person
server.tool(
  "enrich_person",
  "Get detailed information about a specific person by their LinkedIn profile URL or email. Returns comprehensive data including employment history, education, skills, and contact info. Use this for deep-diving into ONE person — for searching multiple people, use search_people instead.",
  {
    linkedin_url: z.string().optional().describe("LinkedIn profile URL, e.g. 'https://www.linkedin.com/in/satya-nadella'"),
    email: z.string().optional().describe("Business email address"),
    fields: z.array(z.string()).optional().describe("Specific fields to return (omit for all available fields)"),
  },
  async (params) => {
    if (!params.linkedin_url && !params.email) {
      return error("Provide at least one of: linkedin_url or email.");
    }
    try {
      const normalized = {
        ...params,
        linkedin_url: params.linkedin_url
          ? normalizeLinkedInUrl(params.linkedin_url)
          : undefined,
      };
      const data = await client.enrichPerson(normalized);
      return success(formatPersonDetail(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 5: search_jobs
server.tool(
  "search_jobs",
  "Search for current job listings by title, company, location, or seniority. Returns open positions with details about the role and hiring company. Useful for identifying hiring signals and talent needs.",
  {
    title: z.string().optional().describe("Job title to search, e.g. 'Software Engineer', 'Product Manager'"),
    company_domain: z.string().optional().describe("Company domain to filter by, e.g. 'stripe.com'"),
    location: z.string().optional().describe("Job location, e.g. 'New York, NY', 'Remote'"),
    seniority: z.string().optional().describe("Seniority level: 'Entry', 'Mid-Senior', 'Senior', 'Director', 'VP', 'Executive'"),
  },
  async (params) => {
    try {
      const normalized = {
        ...params,
        company_domain: params.company_domain
          ? normalizeDomain(params.company_domain)
          : undefined,
      };
      const data = await client.searchJobs(normalized);
      return success(formatJobListings(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 6: web_search
server.tool(
  "web_search",
  "Search the web for recent information about companies, people, or B2B topics using Crustdata's web search API. Supports filtering by source type and geolocation. Use this when you need recent news, articles, or web mentions.",
  {
    query: z.string().describe("Search query, e.g. 'TechNova AI funding round', 'AI sales tools 2026'"),
    sources: z.array(z.string()).optional().describe("Source types to search: 'web' (default), 'news', 'scholar-articles', 'scholar-author'"),
    geolocation: z.string().optional().describe("ISO country code for location-specific results, e.g. 'us', 'gb'"),
    num_pages: z.number().optional().describe("Number of result pages (default: 1, up to 15 pages of 10 results each)"),
  },
  async (params) => {
    try {
      const data = await client.webSearch(params);
      return success(formatWebSearchResults(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// Tool 7: get_social_posts
server.tool(
  "get_social_posts",
  "Get recent LinkedIn posts and engagement metrics for a specific person. Returns post content, likes, comments, shares, and engagement rates. Useful for understanding someone's interests, expertise, and recent activity before reaching out.",
  {
    linkedin_url: z.string().describe("LinkedIn profile URL of the person"),
    page: z.number().optional().describe("Page number for pagination (default: 1, 20 posts per page)"),
  },
  async (params) => {
    try {
      const normalized = {
        linkedin_url: normalizeLinkedInUrl(params.linkedin_url),
        page: params.page,
      };
      const data = await client.getSocialPosts(normalized);
      return success(formatSocialPosts(data as Record<string, unknown>));
    } catch (e) {
      return error(e instanceof CrustdataError ? e.message : String(e));
    }
  },
);

// --- Start server ---

async function main() {
  const nodeVersion = parseInt(process.version.slice(1), 10);
  if (nodeVersion < 18) {
    console.error(
      `[crustdata] Requires Node.js 18 or higher. You have: ${process.version}`,
    );
    process.exit(1);
  }

  const transport = new StdioServerTransport();
  console.error(`[crustdata] Starting Crustdata MCP server v1.0.0`);
  console.error(`[crustdata] Mode: ${client.isMock ? "mock (no API token)" : "live"}`);
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[crustdata] Fatal error:", err);
  process.exit(1);
});
