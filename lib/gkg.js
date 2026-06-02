// lib/gkg.js

async function searchKnowledgeGraph(query) {
  try {
    const apiKey = process.env.GKG_API_KEY;
    
    // If you haven't added the key to .env yet, it safely skips this step
    if (!apiKey) {
      return { success: false, message: "No GKG API Key found in .env" };
    }

    const url = `https://kgsearch.googleapis.com/v1/entities:search?query=${encodeURIComponent(query)}&key=${apiKey}&limit=1`;
    
    const response = await fetch(url);
    const data = await response.json();

    if (data.itemListElement && data.itemListElement.length > 0) {
      const entity = data.itemListElement[0].result;
      // We try to get the detailed article body, or fallback to the short description
      const description = entity.detailedDescription?.articleBody || entity.description;
      
      if (description) {
        return { success: true, description: description };
      }
    }
    
    return { success: false, message: "No Google Knowledge Graph match found." };
  } catch (error) {
    console.error("GKG API Error:", error.message);
    return { success: false };
  }
}

module.exports = { searchKnowledgeGraph };