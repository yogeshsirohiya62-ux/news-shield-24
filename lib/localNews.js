// lib/localNews.js

/**
 * Searches local and recent news articles using the GNews API.
 * This helps verify claims that might only be reported in regional or recent news.
 * @param {string} query - The search keywords
 */
async function searchLocalNews(query) {
    const apiKey = process.env.GNEWS_API_KEY;
    if (!apiKey) {
        return { success: false, message: "No GNews API Key found in .env" };
    }

    // We search for the query, focusing on english news
    // 'expand=content' helps get a snippet of the article for better context
    const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(query)}&lang=en&max=3&apikey=${apiKey}`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok || data.errors) {
            console.warn("\n[WARNING] GNews Fetch Error:", data.errors || response.statusText);
            return { success: false };
        }

        if (data.articles && data.articles.length > 0) {
            // Combine top 2 article titles and descriptions for context
            const snippets = data.articles.slice(0, 2).map(a => `${a.title}: ${a.description}`).join(' | ');
            const topArticle = data.articles[0];
            return {
                success: true,
                snippet: snippets,
                sourceName: topArticle.source.name,
                sourceUrl: topArticle.url,
                title: topArticle.title
            };
        }

        return { success: false, message: "No local news articles found for this claim." };

    } catch (error) {
        console.error("\n[ERROR] Local News Fetch Error:", error.message);
        return { success: false, error: error.message };
    }
}

module.exports = { searchLocalNews };
