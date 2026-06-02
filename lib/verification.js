const crypto = require("node:crypto");
const { URL } = require("node:url");

const { getAllRecords, getSources } = require("./database");
const { verifyHeadlineGlobally } = require("./globalSearch"); // <-- NEW: Imported your Global API logic

async function verifySubmission(payload = {}) {
  const text = sanitizeInput(payload.text, 3000);
  const sourceUrl = sanitizeInput(payload.sourceUrl, 500);
  const fileData = typeof payload.fileData === "string" ? payload.fileData.trim() : "";
  const fileName = sanitizeInput(payload.fileName, 200);

  if (!text && !sourceUrl && !fileData) {
    return {
      verdict: "UNVERIFIED",
      confidence: 20,
      reasons: ["Add claim text, an article URL, or a file before running the verification check."],
      matchedRecord: null,
      relatedMatches: [],
      sourceCheck: {
        status: "not_provided",
        message: "No source URL was supplied.",
        liveSupport: 0,
        host: null,
        trustedSource: null
      },
      fileHash: null
    };
  }

  const fileHash = fileData ? hashImagePayload(fileData) : null;
  const queryText = [text, fileName].filter(Boolean).join(" ");
  const queryTokens = tokenize(queryText);
  
  // 1. Inspect the URL first so we can extract the article title if the user didn't type anything
  const sourceCheck = await inspectSourceUrl(sourceUrl, queryTokens);
  
  // 2. If the user didn't type a claim but provided a URL, use the scraped web page title!
  const finalQueryText = queryText.length > 5 ? queryText : sourceCheck.pageTitle;

  // 3. Run global API search concurrently
  const globalSearchResult = await (finalQueryText && finalQueryText.length > 5 
      ? verifyHeadlineGlobally(finalQueryText) 
      : Promise.resolve({ verdict: "UNVERIFIED", sourceCount: 0 }));

  const records = getAllRecords();

  const scoredMatches = records.map((record) => {
    const searchableText = [
      record.headline,
      record.summary,
      record.full_text,
      record.keywords,
      record.notes,
      record.category,
      record.source_name
    ].join(" ");

    const baseTokens = tokenize(searchableText);
    const keywordTokens = tokenize(record.keywords);
    const overlap = matchFraction(queryTokens, baseTokens);
    const keywordScore = matchFraction(queryTokens, keywordTokens);
    const headlineScore = phraseBonus(text, record.headline);
    const domainBonus = sourceCheck.host && domainsMatch(sourceCheck.host, record.source_domain) ? 0.16 : 0;
    const livePageBonus = sourceCheck.liveSupport >= 0.14 && domainBonus > 0 ? 0.12 : 0;
    const imageBonus = fileHash && record.image_hash && fileHash === record.image_hash ? 0.35 : 0;

    return {
      record,
      score: clamp((overlap * 0.52) + (keywordScore * 0.2) + headlineScore + domainBonus + livePageBonus + imageBonus, 0, 0.99),
      domainBonus,
      imageBonus
    };
  }).sort((left, right) => right.score - left.score);

  const bestMatch = scoredMatches[0];
  const relatedMatches = scoredMatches
    .filter((entry, index) => entry.score >= 0.24 || index === 0)
    .slice(0, 3)
    .map((entry) => ({
      ...serializeMatchRecord(entry.record),
      matchScore: Math.round(entry.score * 100)
    }));

  const reasons = [];
  let verdict = "UNVERIFIED";
  let confidence = 36;

  // UPDATED DECISION TREE: Now includes Global Search Logic
  if (bestMatch && bestMatch.score >= 0.58) {
    verdict = bestMatch.record.verdict;
    confidence = clamp(Math.round(58 + (bestMatch.score * 36) + (sourceCheck.trustedSource ? 4 : 0)), 58, 98);
    reasons.push(
      verdict === "FAKE"
        ? "The claim closely matches a debunked item already stored in the fact-check database."
        : "The claim closely matches a verified record stored in the trusted news archive."
    );
  } else if (bestMatch && bestMatch.record.verdict === "FAKE" && bestMatch.score >= 0.42) {
    verdict = "FAKE";
    confidence = clamp(Math.round(48 + (bestMatch.score * 40)), 48, 88);
    reasons.push("The wording is strongly similar to a known fake-news pattern in the database.");
  } else if (globalSearchResult && globalSearchResult.verdict === "VERIFIED") {
    // NEW: If local DB fails, but the internet verifies it!
    verdict = "VERIFIED";
    confidence = clamp(Math.round(70 + (globalSearchResult.sourceCount * 5)), 70, 95);
    reasons.push(`Verified globally: Found in ${globalSearchResult.sourceCount} major external news outlets (e.g., ${globalSearchResult.topSource}).`);
    
    // Auto-learn this verified claim
    const { learnNewRecord } = require("./database");
    learnNewRecord({
        headline: finalQueryText,
        summary: `Verified across ${globalSearchResult.sourceCount} global news sources.`,
        category: "Global News",
        verdict: "VERIFIED",
        sourceName: globalSearchResult.topSource || "Global Internet",
        sourceUrl: globalSearchResult.url || "",
        confidence: confidence
    });
  } else if (sourceCheck.trustedSource && sourceCheck.liveSupport >= 0.14) {
    verdict = "VERIFIED";
    confidence = clamp(Math.round(54 + (sourceCheck.liveSupport * 120)), 54, 86);
    reasons.push("The article URL belongs to a trusted source linked in the database.");
    reasons.push("The fetched webpage contains overlapping terms with the submitted claim.");
  } else {
    reasons.push("No strong record-level match was found in the local database or global network.");
  }

  // ... (Keep the rest of your logging logic exactly the same)
  if (bestMatch && bestMatch.domainBonus > 0) {
    reasons.push(`The supplied source domain matches ${bestMatch.record.source_name}.`);
  }

  if (sourceCheck.status === "untrusted") {
    reasons.push("The supplied source URL is not on the trusted-source list, so the result leans on archive matching only.");
  }

  if (sourceCheck.status === "fetch_failed") {
    reasons.push("Live website verification could not be completed, so the decision fell back to the local database.");
  }

  if (sourceCheck.status === "invalid") {
    reasons.push("The supplied source URL is invalid, so only the database match could be used.");
  }

  if (sourceCheck.status === "blocked") {
    reasons.push("Private or local URLs are blocked from live verification for safety.");
  }

  if (sourceCheck.status === "not_provided") {
    reasons.push("Paste the article URL for a stronger website cross-check.");
  }

  if (fileHash) {
    reasons.push("A file attachment was included in the verification request.");
  }

  if (fileHash && bestMatch && bestMatch.imageBonus > 0) {
    reasons.push("The uploaded file exactly matches a stored evidence file hash.");
  }

  if (text && queryTokens.length < 4) {
    reasons.push("A longer text excerpt usually improves the match quality.");
  }

  return {
    verdict,
    confidence,
    reasons: uniqueStrings(reasons),
    matchedRecord: bestMatch ? serializeMatchRecord(bestMatch.record) : null,
    relatedMatches,
    sourceCheck,
    fileHash,
    globalResults: globalSearchResult, // <-- NEW: Send global data back to the frontend UI
    submitted: {
      text,
      sourceUrl,
      hasFile: Boolean(fileHash)
    }
  };
}

// ... Keep all your helper functions (inspectSourceUrl, serializeMatchRecord, etc.) exactly as they are below this line ...
async function inspectSourceUrl(sourceUrl, queryTokens) {
  if (!sourceUrl) {
    return {
      status: "not_provided",
      message: "No source URL supplied.",
      liveSupport: 0,
      host: null,
      trustedSource: null
    };
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(sourceUrl);
  } catch (error) {
    return {
      status: "invalid",
      message: "The source URL is not a valid HTTP or HTTPS address.",
      liveSupport: 0,
      host: null,
      trustedSource: null
    };
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    return {
      status: "invalid",
      message: "Only HTTP and HTTPS URLs can be checked.",
      liveSupport: 0,
      host: null,
      trustedSource: null
    };
  }

  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");

  if (isBlockedHostname(host)) {
    return {
      status: "blocked",
      message: "Local and private network URLs are blocked from verification.",
      liveSupport: 0,
      host,
      trustedSource: null
    };
  }

  const trustedSource = getSources().find((source) => domainsMatch(host, source.domain)) || null;
  let liveSupport = 0;
  let message = trustedSource
    ? `Trusted source recognized: ${trustedSource.name}.`
    : "Source domain is not on the trusted-source list.";
  let pageChecked = false;
  let pageTitle = "";

  try {
    const response = await fetch(parsedUrl.toString(), {
      headers: {
        "user-agent": "NewsShield/1.0"
      },
      signal: AbortSignal.timeout(4000)
    });
    const contentType = response.headers.get("content-type") || "";

    if (response.ok && contentType.includes("text/html")) {
      const html = await response.text();
      
      // Extract the title from the HTML to use as the claim if the user didn't type one
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch) {
          pageTitle = titleMatch[1].trim().replace(/\s+/g, ' ');
      }

      if (queryTokens.length > 0) {
          const visibleText = stripHtml(html);
          liveSupport = matchFraction(queryTokens, tokenize(visibleText));
      }
      
      pageChecked = true;
      message = trustedSource
        ? `${trustedSource.name} page checked live.`
        : "The page was fetched live, but the domain is not in the trusted-source database.";
    }
  } catch (error) {
    return {
      status: "fetch_failed",
      message: "The website could not be checked live right now.",
      liveSupport: 0,
      host,
      trustedSource,
      pageChecked: false,
      pageTitle: ""
    };
  }

  return {
    status: trustedSource ? "trusted" : "untrusted",
    message,
    liveSupport: Number(liveSupport.toFixed(2)),
    host,
    trustedSource,
    pageChecked,
    pageTitle
  };
}

function serializeMatchRecord(row) {
  return {
    id: row.id,
    headline: row.headline,
    summary: row.summary,
    category: row.category,
    verdict: row.verdict,
    sourceName: row.source_name,
    sourceDomain: row.source_domain,
    sourceWebsite: row.source_website,
    sourceUrl: row.source_url,
    publishedAt: row.published_at,
    trendingScore: row.trending_score,
    notes: row.notes
  };
}

function sanitizeInput(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function normalizeText(text) {
  return (text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text) {
  const normalized = normalizeText(text);
  if (!normalized) {
    return [];
  }

  const stopWords = new Set([
    "the", "and", "is", "in", "to", "of", "it", "that", "this", "for", "on",
    "with", "as", "by", "an", "be", "was", "are", "or", "from", "at", "have",
    "but", "not", "has", "they", "its", "you", "will", "would", "about", "what",
    "who", "when", "where", "why", "how", "did", "does", "do", "can", "could"
  ]);

  return [...new Set(normalized
    .split(" ")
    .filter((token) => token.length > 2 && !stopWords.has(token)))];
}

function matchFraction(queryTokens, targetTokens) {
  if (!queryTokens.length || !targetTokens.length) {
    return 0;
  }

  const targetSet = new Set(targetTokens);
  const overlapCount = queryTokens.filter((token) => targetSet.has(token)).length;
  return overlapCount / Math.max(queryTokens.length, 4);
}

function phraseBonus(left, right) {
  const a = normalizeText(left);
  const b = normalizeText(right);

  if (!a || !b) {
    return 0;
  }

  if (a === b) {
    return 0.3;
  }

  if (a.includes(b) || b.includes(a)) {
    return 0.18;
  }

  return 0;
}

function domainsMatch(host, sourceDomain) {
  if (!host || !sourceDomain) {
    return false;
  }

  return host === sourceDomain || host.endsWith(`.${sourceDomain}`);
}

function hashImagePayload(imageData) {
  const dataMatch = imageData.match(/^data:.+;base64,(.+)$/);
  const base64Payload = dataMatch ? dataMatch[1] : imageData;
  const buffer = Buffer.from(base64Payload, "base64");
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function uniqueStrings(array) {
  return [...new Set(array)];
}

function stripHtml(html) {
  return (html || "").replace(/<[^>]*>?/gm, " ").replace(/\s+/g, " ").trim();
}

function isBlockedHostname(host) {
  if (!host) return true;
  const h = host.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.startsWith("192.168.") || h.startsWith("10.");
}

module.exports = {
  verifySubmission
};