export declare const mockCompanySearchResults: {
    _mock: boolean;
    total_display_count: number;
    companies: {
        company_id: number;
        company_name: string;
        company_website: string;
        linkedin_profile_url: string;
        headcount: number;
        industry: string;
        headquarters: string;
        founded_year: number;
        valuation_usd: number;
        crunchbase_total_investment_usd: number;
        monthly_visitors: number;
        last_funding_round: string;
        last_funding_date: string;
        employee_growth_yoy: number;
    }[];
};
export declare const mockCompanyEnrichment: {
    _mock: boolean;
    company_id: number;
    company_name: string;
    company_website: string;
    linkedin_profile_url: string;
    headcount: number;
    industry: string;
    sub_industry: string;
    headquarters: string;
    founded_year: number;
    valuation_usd: number;
    crunchbase_total_investment_usd: number;
    monthly_visitors: number;
    last_funding_round: string;
    last_funding_date: string;
    employee_growth_yoy: number;
    annual_revenue_usd: number;
    glassdoor_overall_rating: number;
    glassdoor_culture_rating: number;
    glassdoor_ceo_approval: number;
    open_jobs_count: number;
    technology_stack: string[];
    description: string;
    founders: {
        name: string;
        linkedin_url: string;
    }[];
    department_headcount: {
        engineering: number;
        sales: number;
        marketing: number;
        operations: number;
        product: number;
        hr: number;
    };
};
export declare const mockPeopleSearchResults: {
    _mock: boolean;
    total_display_count: number;
    people: {
        linkedin_url: string;
        name: string;
        current_title: string;
        current_company: string;
        current_company_domain: string;
        location: string;
        seniority: string;
        headline: string;
    }[];
};
export declare const mockPersonEnrichment: {
    _mock: boolean;
    linkedin_url: string;
    name: string;
    first_name: string;
    last_name: string;
    headline: string;
    current_title: string;
    current_company: string;
    current_company_domain: string;
    location: string;
    email: string;
    seniority: string;
    employment_history: ({
        company: string;
        title: string;
        start_date: string;
        end_date: null;
        location: string;
    } | {
        company: string;
        title: string;
        start_date: string;
        end_date: string;
        location: string;
    })[];
    education: {
        institution: string;
        degree: string;
        field: string;
        graduation_year: number;
    }[];
    skills: string[];
};
export declare const mockJobListings: {
    _mock: boolean;
    total_display_count: number;
    jobs: {
        job_id: string;
        title: string;
        company_name: string;
        company_domain: string;
        location: string;
        workplace_type: string;
        seniority: string;
        department: string;
        posted_date: string;
        description_snippet: string;
    }[];
};
export declare const mockWebSearchResults: {
    _mock: boolean;
    results: {
        title: string;
        url: string;
        snippet: string;
        position: number;
    }[];
};
export declare const mockSocialPosts: {
    _mock: boolean;
    posts: {
        post_url: string;
        content: string;
        posted_date: string;
        likes: number;
        comments: number;
        shares: number;
        engagement_rate: number;
    }[];
};
