export declare class CrustdataClient {
    readonly isMock: boolean;
    private token;
    constructor();
    searchCompanies(filters: Record<string, unknown>[], page?: number): Promise<unknown>;
    enrichCompany(params: {
        domain?: string;
        name?: string;
        id?: string;
        fields?: string[];
    }): Promise<unknown>;
    searchPeople(filters: Record<string, unknown>[], page?: number): Promise<unknown>;
    enrichPerson(params: {
        linkedin_url?: string;
        email?: string;
        fields?: string[];
    }): Promise<unknown>;
    searchJobs(params: {
        title?: string;
        company_domain?: string;
        location?: string;
        seniority?: string;
    }): Promise<unknown>;
    webSearch(params: {
        query: string;
        sources?: string[];
        geolocation?: string;
        num_pages?: number;
    }): Promise<unknown>;
    getSocialPosts(params: {
        linkedin_url: string;
        page?: number;
    }): Promise<unknown>;
    private get;
    private post;
    private request;
}
export declare class CrustdataError extends Error {
    code: string;
    constructor(message: string, code: string);
}
