

async function fetchLiveTopNews() {
    const apiKey = process.env.GNEWS_API_KEY;
    if (!apiKey) return [];
    
    const url = `https://gnews.io/api/v4/top-headlines?category=general&lang=en&apikey=${apiKey}&max=6`;
    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok || data.errors) {
            console.warn("[WARNING] GNews Top Headlines Error:", data.errors || response.statusText);
            return [];
        }

        if (data.articles && data.articles.length > 0) {
            return data.articles.map((article, index) => {
                let domain = "";
                try { domain = new URL(article.source.url || article.url).hostname; } catch(e){}
                
                return {
                    id: "live-" + index,
                    headline: article.title,
                    summary: article.description || "Live global update.",
                    category: "Global News",
                    verdict: "VERIFIED",
                    sourceName: article.source.name,
                    sourceWebsite: article.source.url || article.url,
                    sourceDomain: domain,
                    sourceUrl: article.url,
                    publishedAt: article.publishedAt,
                    trendingScore: 99 - index,
                    trustScore: 95
                };
            });
        }
        return [];
    } catch (error) {
        console.error("Live news fetch failed:", error);
        return [];
    }
}

async function verifyHeadlineGlobally(headline) {
    const apiKey = process.env.GNEWS_API_KEY;
    // We search for the headline. 'expand=content' helps with detailed matching.
       const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(headline)}&lang=en&apikey=${apiKey}`;
    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok || data.errors) {
            console.warn("[WARNING] GNews API Error:", data.errors || response.statusText);
            return { verdict: "ERROR", sourceCount: 0 };
        }

        if (data.articles && data.articles.length > 0) {
            // Logic: If multiple reputable sources report this, it's likely true.
            return {
                verdict: data.totalArticles > 2 ? "VERIFIED" : "UNVERIFIED",
                sourceCount: data.totalArticles,
                topSource: data.articles[0].source.name,
                url: data.articles[0].url,
                evidence: data.articles.map(a => a.title).slice(0, 3) // Return top 3 headlines
            };
        }
        return { verdict: "FAKE/NOT FOUND", sourceCount: 0 };
    } catch (error) {
        console.error("Global search failed:", error);
        return { verdict: "ERROR", sourceCount: 0 };
    }
}

module.exports = { verifyHeadlineGlobally, fetchLiveTopNews };