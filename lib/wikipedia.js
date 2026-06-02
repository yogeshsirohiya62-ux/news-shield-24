// lib/wikipedia.js

/**
 * Searches Wikipedia for context related to a news claim
 * @param {string} query - The news headline or text
 */
async function searchWikipedia(query) {
  try {
    // We use the public Wikipedia API to search for the text
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json`;
    
    // Fetch the data (using Node's built-in fetch)
    const response = await fetch(url);
    const data = await response.json();

    if (data.query && data.query.search.length > 0) {
      // Get the top result's title and a snippet of the text
      const topResult = data.query.search[0];
      // Clean up the weird HTML tags Wikipedia sends back
      const cleanSnippet = topResult.snippet.replace(/<[^>]*>?/gm, ''); 
      
      return { 
        success: true, 
        title: topResult.title,
        snippet: cleanSnippet 
      };
    }
    
    return { success: false, message: "No Wikipedia article found." };
  } catch (error) {
    console.error("Wikipedia API Error:", error);
    return { success: false };
  }
}

module.exports = { searchWikipedia };