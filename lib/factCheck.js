

async function searchGoogleFactCheck(query) {
  try {
    // The Fact Check API is part of Google Cloud, so the existing GKG key will work for it!
    const apiKey = process.env.GKG_API_KEY || process.env.GEMINI_API_KEY; 
    if (!apiKey) return { success: false };

    const url = `https://factchecktools.googleapis.com/v1alpha1/claims:search?query=${encodeURIComponent(query)}&key=${apiKey}&languageCode=en`;
    
    const response = await fetch(url);
    const data = await response.json();

    if (data.claims && data.claims.length > 0) {
      // Get the most relevant fact check article
      const claim = data.claims[0];
      const review = claim.claimReview[0];
      
      const resultText = `
Claim: ${claim.text}
Fact-checker: ${review.publisher.name}
Verdict: ${review.textualRating}
`;
      return { 
        success: true, 
        text: resultText.trim(),
        sourceName: review.publisher.name,
        sourceUrl: review.url
      };
    }
    return { success: false };
  } catch (error) {
    return { success: false };
  }
}

module.exports = { searchGoogleFactCheck };
