import {
  mockCompanySearchResults,
  mockCompanyEnrichment,
  mockPeopleSearchResults,
  mockPersonEnrichment,
  mockJobListings,
  mockWebSearchResults,
  mockSocialPosts,
} from "./mock-data.js";

const BASE_URL = "https://api.crustdata.com";
const DEFAULT_TIMEOUT_MS = 30_000;
const SOCIAL_POSTS_TIMEOUT_MS = 90_000;

function log(message: string): void {
  // stderr only — console.log would break STDIO JSON-RPC
  console.error(`[crustdata] ${message}`);
}

export class CrustdataClient {
  readonly isMock: boolean;
  private token: string | null;

  constructor() {
    const token = process.env.CRUSTDATA_API_TOKEN ?? null;
    this.token = token;
    this.isMock = !token;

    if (this.isMock) {
      log("No CRUSTDATA_API_TOKEN found — running in mock mode");
    } else {
      log("API token loaded — running in live mode");
    }
  }

  // --- Public API methods ---

  async searchCompanies(
    filters: Record<string, unknown>[],
    page: number = 1,
  ): Promise<unknown> {
    if (this.isMock) return mockCompanySearchResults;
    return this.post("/screener/company/search", { filters, page });
  }

  async enrichCompany(params: {
    domain?: string;
    name?: string;
    id?: string;
    fields?: string[];
  }): Promise<unknown> {
    if (this.isMock) return mockCompanyEnrichment;
    const query = new URLSearchParams();
    if (params.domain) query.set("company_domain", params.domain);
    if (params.name) query.set("company_name", params.name);
    if (params.id) query.set("company_id", params.id);
    if (params.fields?.length) query.set("fields", params.fields.join(","));
    return this.get(`/screener/company?${query.toString()}`);
  }

  async searchPeople(
    filters: Record<string, unknown>[],
    page: number = 1,
  ): Promise<unknown> {
    if (this.isMock) return mockPeopleSearchResults;
    return this.post("/screener/person/search", { filters, page });
  }

  async enrichPerson(params: {
    linkedin_url?: string;
    email?: string;
    fields?: string[];
  }): Promise<unknown> {
    if (this.isMock) return mockPersonEnrichment;
    const query = new URLSearchParams();
    if (params.linkedin_url)
      query.set("linkedin_profile_url", params.linkedin_url);
    if (params.email) query.set("email", params.email);
    if (params.fields?.length) query.set("fields", params.fields.join(","));
    return this.get(`/screener/person/enrich?${query.toString()}`);
  }

  async searchJobs(params: {
    title?: string;
    company_domain?: string;
    location?: string;
    seniority?: string;
  }): Promise<unknown> {
    if (this.isMock) return mockJobListings;
    const query = new URLSearchParams();
    if (params.title) query.set("job_title", params.title);
    if (params.company_domain)
      query.set("company_domain", params.company_domain);
    if (params.location) query.set("location", params.location);
    if (params.seniority) query.set("seniority", params.seniority);
    return this.get(`/screener/jobs?${query.toString()}`);
  }

  async webSearch(params: {
    query: string;
    sources?: string[];
    geolocation?: string;
    num_pages?: number;
  }): Promise<unknown> {
    if (this.isMock) return mockWebSearchResults;
    return this.post("/screener/web-search", {
      query: params.query,
      sources: params.sources ?? ["web"],
      geolocation: params.geolocation,
      numPages: params.num_pages ?? 1,
    });
  }

  async getSocialPosts(params: {
    linkedin_url: string;
    page?: number;
  }): Promise<unknown> {
    if (this.isMock) return mockSocialPosts;
    const query = new URLSearchParams();
    query.set("person_linkedin_url", params.linkedin_url);
    if (params.page) query.set("page", String(params.page));
    return this.get(
      `/screener/social_posts?${query.toString()}`,
      SOCIAL_POSTS_TIMEOUT_MS,
    );
  }

  // --- Private HTTP methods ---

  private async get(
    path: string,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<unknown> {
    return this.request("GET", path, undefined, timeoutMs);
  }

  private async post(
    path: string,
    body: unknown,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<unknown> {
    return this.request("POST", path, body, timeoutMs);
  }

  private async request(
    method: string,
    path: string,
    body: unknown | undefined,
    timeoutMs: number,
  ): Promise<unknown> {
    const url = `${BASE_URL}${path}`;
    log(`${method} ${path} (timeout: ${timeoutMs}ms)`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Authorization: `Token ${this.token}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      log(`${method} ${path} -> ${response.status}`);

      if (response.status === 401 || response.status === 403) {
        throw new CrustdataError(
          `Authentication failed (${response.status}). Check your CRUSTDATA_API_TOKEN environment variable.`,
          "AUTH_ERROR",
        );
      }

      if (response.status === 429) {
        const retryAfter = response.headers.get("retry-after") ?? "60";
        throw new CrustdataError(
          `Rate limited by Crustdata API. Retry after ${retryAfter} seconds.`,
          "RATE_LIMIT",
        );
      }

      if (response.status >= 500) {
        throw new CrustdataError(
          `Crustdata API returned server error (${response.status}). Try again later.`,
          "SERVER_ERROR",
        );
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new CrustdataError(
          `Crustdata API error (${response.status}): ${text || "Unknown error"}`,
          "API_ERROR",
        );
      }

      const text = await response.text();
      if (!text || text.trim().length === 0) {
        return { message: "No data returned" };
      }

      try {
        return JSON.parse(text);
      } catch {
        throw new CrustdataError(
          "Unexpected response format from Crustdata API.",
          "PARSE_ERROR",
        );
      }
    } catch (error: unknown) {
      if (error instanceof CrustdataError) throw error;

      if (error instanceof DOMException && error.name === "AbortError") {
        throw new CrustdataError(
          `Request timed out after ${timeoutMs / 1000}s. Try again.`,
          "TIMEOUT",
        );
      }

      if (error instanceof TypeError) {
        throw new CrustdataError(
          "Cannot reach api.crustdata.com. Check your network connection.",
          "NETWORK_ERROR",
        );
      }

      throw new CrustdataError(
        `Unexpected error: ${error instanceof Error ? error.message : String(error)}`,
        "UNKNOWN_ERROR",
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export class CrustdataError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "CrustdataError";
    this.code = code;
  }
}
