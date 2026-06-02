// lib/dbpedia.js

/**
 * Searches DBpedia for structured facts related to the claim.
 * MUST be an 'async' function because we use 'await' inside.
 */
async function searchDBpedia(text) {
    // Basic formatting to turn the search text into a DBpedia resource format
    const formattedQuery = encodeURIComponent(text.trim().replace(/\s+/g, '_'));
    
    // A standard SPARQL query to get the English abstract/summary of a topic
    const query = `
        PREFIX dbo: <http://dbpedia.org/ontology/>
        SELECT ?abstract WHERE {
          dbr:${formattedQuery} dbo:abstract ?abstract .
          FILTER (lang(?abstract) = 'en')
        } LIMIT 1
    `;
    
    const url = `https://dbpedia.org/sparql?query=${encodeURIComponent(query)}`;

    try {
        // The 'await' keyword here requires the parent function to be 'async'
        const response = await fetch(url, {
            headers: { 'Accept': 'application/sparql-results+json' }
        });

        // Resilience Check: Verify it is actually JSON before parsing
        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
            console.warn("\n[WARNING] DBpedia returned HTML (Service likely overloaded).");
            return { success: false, error: "Invalid content type from DBpedia" };
        }

        const data = await response.json();
        
        // Check if we actually got bindings back
        if (data.results && data.results.bindings.length > 0) {
            return { 
                success: true, 
                abstract: data.results.bindings[0].abstract.value 
            };
        }

        return { success: false, error: "No DBpedia data found for this claim." };

    } catch (error) {
        console.error("\n[ERROR] DBpedia Fetch Error:", error.message);
        return { success: false, error: error.message };
    }
}

// Export the function so server.js can use it
module.exports = {
    searchDBpedia
};