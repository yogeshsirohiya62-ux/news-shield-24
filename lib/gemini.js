const { GoogleGenerativeAI } = require("@google/generative-ai");

const MODEL_NAMES = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
const DEFAULT_MAX_RETRIES = 3;

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

function buildParts(promptText, inlineData) {
  const parts = [{ text: promptText }];

  if (typeof inlineData === "string" && inlineData.startsWith("data:")) {
    const mimeType = inlineData.substring(5, inlineData.indexOf(";"));
    const b64Data = inlineData.split(",")[1];

    if (mimeType && b64Data) {
      parts.push({
        inlineData: {
          data: b64Data,
          mimeType
        }
      });
    }
  }

  return parts;
}

function parseVerdict(textResponse) {
  const upperResponse = String(textResponse || "").toUpperCase();

  if (upperResponse.includes("MISLEADING")) {
    return "MISLEADING";
  }

  if (upperResponse.includes("FALSE") || upperResponse.includes("FAKE")) {
    return "FALSE";
  }

  if (upperResponse.includes("TRUE") || upperResponse.includes("REAL")) {
    return "TRUE";
  }

  return "UNKNOWN";
}

async function generateTextWithAI(promptText, options = {}) {
  if (!genAI) {
    return {
      success: false,
      error: "GEMINI_API_KEY is not configured."
    };
  }

  const maxRetries = Number(options.maxRetries) > 0 ? Number(options.maxRetries) : DEFAULT_MAX_RETRIES;
  const parts = buildParts(promptText, options.inlineData || null);
  let delay = 2000;

  for (const modelName of MODEL_NAMES) {
    const model = genAI.getGenerativeModel({ model: modelName });

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      try {
        const result = await model.generateContent(parts);
        const text = result.response.text();

        return {
          success: true,
          text,
          model: modelName
        };
      } catch (error) {
        const errorMessage = error && error.message ? error.message : "Unknown Gemini error";
        const isBusyError = errorMessage.includes("503") || error.status === 503;

        if (isBusyError && attempt < maxRetries) {
          console.warn(`[Gemini] ${modelName} busy. Retrying in ${delay / 1000}s...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
          continue;
        }

        console.error(`[Gemini] ${modelName} failed:`, errorMessage);
        break;
      }
    }

    delay = 2000;
    console.log("[Gemini] Switching to fallback model...");
  }

  return {
    success: false,
    error: "All AI models failed after retries."
  };
}

async function verifyWithAI(promptText, base64Image = null, maxRetries = DEFAULT_MAX_RETRIES) {
  const result = await generateTextWithAI(promptText, {
    inlineData: base64Image,
    maxRetries
  });

  if (!result.success) {
    return result;
  }

  return {
    success: true,
    explanation: result.text,
    verdict: parseVerdict(result.text),
    confidence: 85,
    model: result.model
  };
}

module.exports = {
  generateTextWithAI,
  verifyWithAI
};
