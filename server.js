const path = require("node:path");
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

// --- Custom Library Imports ---
const { DB_PATH, getDashboardPayload, logVerification, learnNewRecord } = require("./lib/database");
const { verifySubmission } = require("./lib/verification");
const { verifyWithAI, generateTextWithAI } = require("./lib/gemini");
const { searchWikipedia } = require("./lib/wikipedia");
const { searchDBpedia } = require("./lib/dbpedia");
const { searchKnowledgeGraph } = require("./lib/gkg");
const { searchGoogleFactCheck } = require("./lib/factCheck");
const { searchLocalNews } = require("./lib/localNews");

// --- Configuration ---
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const app = express();

// --- Middleware ---
app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

// Rate Limiting for API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per `window`
  message: { error: "Too many requests from this IP, please try again after 15 minutes" },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/", apiLimiter);

// --- API Routes ---

app.get("/api/dashboard", async (req, res) => {
  try {
    const payload = await getDashboardPayload();
    res.json(payload);
  } catch (error) {
    console.error("Dashboard Error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/verify", async (req, res) => {
  try {
    const body = req.body || {};
    
    // Step A: Run standard local verification (SQLite check)
    let verification = await verifySubmission(body);

    // Normalize the verdict string to handle different formats safely
    const currentVerdict = (verification.verdict || "").toUpperCase();

    // Step B: Trigger Fallbacks if local check is missing, confidence is low, or it's an explicit question
    if (body.isQuestion || currentVerdict === "UNKNOWN" || currentVerdict === "UNVERIFIED" || verification.confidence < 0.5 || verification.confidence < 50) {
      console.log("Triggering Web/AI analysis (Inconclusive or QA mode)...");
      
      // Sanitize body text to prevent URI-Too-Long and Token Exhaustion
      const sanitizedText = sanitizeInput(body.text, 3000);

      // Create a keyword-focused search query for traditional APIs by removing common stop words
      const stopWords = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were', 'will', 'with', 'this', 'have', 'had', 'what', 'when', 'where', 'who', 'why', 'how']);
      const searchQuery = sanitizedText.split(/\s+/).filter(word => !stopWords.has(word.toLowerCase())).join(' ');

      const results = await Promise.allSettled([
        searchWikipedia(searchQuery),
        searchDBpedia(searchQuery),
        searchKnowledgeGraph(searchQuery),
        searchGoogleFactCheck(sanitizedText), // Fact Check API handles full natural language better
        searchLocalNews(searchQuery)
      ]);

      const wikiResult = results[0].status === 'fulfilled' ? results[0].value : { success: false };
      const dbpediaResult = results[1].status === 'fulfilled' ? results[1].value : { success: false };
      const gkgResult = results[2].status === 'fulfilled' ? results[2].value : { success: false };
      const factCheckResult = results[3].status === 'fulfilled' ? results[3].value : { success: false };
      const localNewsResult = results[4].status === 'fulfilled' ? results[4].value : { success: false };

      // Compile facts into context string
      let contextText = "";
      
      if (wikiResult.success) {
        console.log(" -> Found Wikipedia context");
        contextText += `\n[Wikipedia]: ${wikiResult.snippet}`;
      } else console.log(" -> Wikipedia search failed or timed out.");

      if (dbpediaResult.success) {
        console.log(" -> Found DBpedia context");
        contextText += `\n[DBpedia Structured Data]: ${dbpediaResult.abstract}`;
      } else console.log(" -> DBpedia search failed.");

      if (gkgResult.success) {
        console.log(" -> Found Google Knowledge Graph context");
        contextText += `\n[Google Knowledge Graph]: ${gkgResult.description}`;
      } else console.log(" -> Google Knowledge Graph search failed.");

      let verifiedSource = null;

      if (factCheckResult.success) {
        console.log(" -> Found Official Google Fact-Check!");
        contextText += `\n[Official Fact-Check Database]: ${factCheckResult.text}`;
        verifiedSource = {
            name: factCheckResult.sourceName,
            url: factCheckResult.sourceUrl,
            label: "Official Fact-Check"
        };
      } else console.log(" -> No official fact-check article found.");

      if (localNewsResult.success) {
        console.log(" -> Found Local/Recent News context");
        contextText += `\n[Local/Recent News Articles]: ${localNewsResult.snippet}`;
        if (!verifiedSource) {
            verifiedSource = {
                name: localNewsResult.sourceName,
                url: localNewsResult.sourceUrl,
                title: localNewsResult.title,
                label: "Local News Report"
            };
        }
      } else console.log(" -> No local news articles found.");

      console.log("Sending compiled web data to Gemini AI...");
      
      const aiPromptText = `
        You are a master investigative journalist and lead fact-checker for a major news organization.
        Your job is to definitively verify or debunk the following claim.

        Claim to verify: "${sanitizedText}"
        
        TODAY'S DATE: ${new Date().toISOString().split('T')[0]}
        
        EVIDENCE CONTEXT: 
        ${contextText ? contextText : "No external context found. Use internal general knowledge."}
        
        INSTRUCTIONS:
        1. Read the claim and cross-reference it with the EVIDENCE CONTEXT provided. If the context is completely unrelated to the claim, IGNORE IT and use your own internal knowledge to evaluate the claim.
        2. If a file is provided, act as a Deepfake/Manipulation Detector.
        3. If there is an [Official Fact-Check Database] verdict, you MUST align your final decision with it.
        4. Synthesize data to determine if the claim is historically or factually accurate.
        5. Provide a clear, professional, objective explanation of WHY this is true, fake, or misleading (2-3 sentences).
        6. If the user's claim is a general question (e.g. "Who is the president?"), set verdict to "ANSWER" and provide the factual answer.
        7. If a claim is completely unsupported by both evidence and your internal knowledge, mark it as UNKNOWN rather than MISLEADING. Mark as MISLEADING only if the claim twists actual facts.
      `;

      const aiResult = await verifyWithAI(aiPromptText, body.fileData);
      
      if (aiResult.success) {
        // Cap confidence if ONLY local news was found
        const onlyLocalNews = localNewsResult.success && !wikiResult.success && !dbpediaResult.success && !gkgResult.success && !factCheckResult.success;
        if (onlyLocalNews && aiResult.confidence > 60) {
            console.log("Capping confidence score to 60% because only local news was used as evidence.");
            aiResult.confidence = 60;
            if (aiResult.explanation) {
                aiResult.explanation += " (Note: Confidence is capped at 60% as verification relies solely on local news sources.)";
            }
        }

        verification.verdict = (aiResult.verdict || "UNKNOWN").toUpperCase(); 
        
        if (verifiedSource) {
            verification.verifiedSource = verifiedSource;
        }

        if (verification.verdict === "TRUE" && aiResult.confidence > 75) {
            verification.statusLabel = "Verified News";
        } else if (verification.verdict === "FALSE" && aiResult.confidence > 75) {
            verification.statusLabel = "Confirmed Fake";
        } else if (verification.verdict === "MISLEADING") {
            verification.statusLabel = "Misleading Content";
        } else {
            verification.statusLabel = "Mixed/Inconclusive";
        }

        verification.aiDetails = aiResult.explanation; 
        verification.confidence = aiResult.confidence;
        
        if (["TRUE", "FALSE", "FAKE", "VERIFIED"].includes(verification.verdict)) {
            const mappedVerdict = (verification.verdict === "TRUE" || verification.verdict === "VERIFIED") ? "VERIFIED" : "FAKE";
            learnNewRecord({
                headline: sanitizedText || "AI Fact-Checked Claim",
                summary: aiResult.explanation,
                category: "AI Analytics",
                verdict: mappedVerdict,
                sourceName: "Gemini AI Analytics",
                sourceUrl: body.sourceUrl || "",
                confidence: aiResult.confidence || 85
            });
        }
      } else {
        console.log("Gemini fallback failed completely.");
        verification.verdict = "UNKNOWN";
        verification.statusLabel = "Service Unavailable";
        verification.aiDetails = "The AI verification service is temporarily unavailable or overloaded. Please try again later.";
        verification.confidence = 0;
      }
    }

    // Step C: Log the result
    logVerification({
      text: sanitizeInput(body.text, 2500),
      sourceUrl: sanitizeInput(body.sourceUrl, 500),
      imageHash: verification.fileHash,
      verdict: verification.verdict,
      confidence: verification.confidence,
      matchedRecordId: verification.matchedRecord ? verification.matchedRecord.id : null,
      notes: verification.aiDetails || "" 
    });

    res.json(verification);
  } catch (error) {
    console.error("Verification Error:", error);
    res.status(500).json({ error: "Internal server error", details: error.message });
  }
});

app.post("/api/followup", async (req, res) => {
  try {
    const { question, context } = req.body;
    if (!question || !context) {
      return res.status(400).json({ error: "Missing question or context" });
    }

    const aiPromptText = `
      You are an investigative journalist answering a follow-up question about a news claim verification.
      
      NEWS VERIFICATION CONTEXT:
      ${sanitizeInput(context, 4000)}
      
      USER'S FOLLOW-UP QUESTION:
      ${sanitizeInput(question, 1000)}
      
      INSTRUCTIONS:
      1. Answer the user's question concisely based ONLY on the provided news verification context.
      2. If the context does not contain the answer, you may use your general knowledge, but clearly state that this detail was not in the original context.
      3. If the question is completely unrelated to the news context, answer it using general knowledge but politely note that it's unrelated.
    `;

    const result = await generateTextWithAI(aiPromptText);
    
    if (result.success) {
      res.json({ answer: result.text });
    } else {
      res.status(500).json({ error: "AI failed to generate a response" });
    }
  } catch (error) {
    console.error("Follow-up Error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Fallback for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// --- Static File Serving ---
app.use(express.static(PUBLIC_DIR));

// Fallback for SPA/static assets
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// --- Helper Function ---
function sanitizeInput(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

// --- Server Execution ---
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`NewsShield 24 server running on http://localhost:${PORT}`);
    console.log(`SQLite database: ${DB_PATH}`);
  });
}

module.exports = app;