const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const { TRUSTED_SOURCES, NEWS_RECORDS } = require("../seed-data");
const { fetchLiveTopNews } = require("./globalSearch");

const ROOT_DIR = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");
const PRIMARY_DB_PATH = path.join(DATA_DIR, "newswatch.db");
const FALLBACK_DB_PATH = path.join(DATA_DIR, "newswatch-fallback.db");

fs.mkdirSync(DATA_DIR, { recursive: true });

const { db, dbPath: DB_PATH } = openDatabase();

initializeDatabase();

function openDatabase() {
  try {
    const database = new DatabaseSync(PRIMARY_DB_PATH);
    database.exec("CREATE TABLE IF NOT EXISTS __write_probe (id INTEGER); DROP TABLE __write_probe;");
    return {
      db: database,
      dbPath: PRIMARY_DB_PATH
    };
  } catch (primaryError) {
    const database = new DatabaseSync(FALLBACK_DB_PATH);
    database.exec("CREATE TABLE IF NOT EXISTS __write_probe (id INTEGER); DROP TABLE __write_probe;");
    return {
      db: database,
      dbPath: FALLBACK_DB_PATH
    };
  }
}

function initializeDatabase() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      domain TEXT NOT NULL UNIQUE,
      website TEXT NOT NULL,
      trust_score INTEGER NOT NULL DEFAULT 90
    );

    CREATE TABLE IF NOT EXISTS news_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headline TEXT NOT NULL UNIQUE,
      summary TEXT NOT NULL,
      full_text TEXT NOT NULL,
      category TEXT NOT NULL,
      verdict TEXT NOT NULL CHECK (verdict IN ('VERIFIED', 'FAKE')),
      source_id INTEGER NOT NULL,
      source_url TEXT NOT NULL,
      published_at TEXT NOT NULL,
      trending_score INTEGER NOT NULL DEFAULT 0,
      keywords TEXT NOT NULL,
      notes TEXT,
      image_hash TEXT,
      FOREIGN KEY (source_id) REFERENCES sources (id)
    );

    CREATE TABLE IF NOT EXISTS verification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submitted_text TEXT,
      source_url TEXT,
      image_hash TEXT,
      verdict TEXT NOT NULL,
      confidence INTEGER NOT NULL,
      matched_record_id INTEGER,
      checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (matched_record_id) REFERENCES news_records (id)
    );
  `);

  try {
    db.exec("ALTER TABLE verification_logs ADD COLUMN notes TEXT;");
  } catch (error) {
    // Column likely already exists
  }

  seedDatabase();
}

function seedDatabase() {
  const sourceCount = db.prepare("SELECT COUNT(*) AS count FROM sources").get().count;
  const recordCount = db.prepare("SELECT COUNT(*) AS count FROM news_records").get().count;

  if (sourceCount > 0 && recordCount > 0) {
    return;
  }

  db.exec("BEGIN");

  try {
    const insertSource = db.prepare(`
      INSERT OR IGNORE INTO sources (name, domain, website, trust_score)
      VALUES (?, ?, ?, ?)
    `);

    for (const source of TRUSTED_SOURCES) {
      insertSource.run(source.name, source.domain, source.website, source.trustScore);
    }

    const sourceMap = new Map(
      db.prepare("SELECT id, name FROM sources").all().map((row) => [row.name, row.id])
    );

    const insertRecord = db.prepare(`
      INSERT OR IGNORE INTO news_records (
        headline,
        summary,
        full_text,
        category,
        verdict,
        source_id,
        source_url,
        published_at,
        trending_score,
        keywords,
        notes,
        image_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const record of NEWS_RECORDS) {
      insertRecord.run(
        record.headline,
        record.summary,
        record.fullText,
        record.category,
        record.verdict,
        sourceMap.get(record.sourceName),
        record.sourceUrl,
        record.publishedAt,
        record.trendingScore,
        record.keywords,
        record.notes,
        record.imageHash || null
      );
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

async function getDashboardPayload() {
  const selectCards = db.prepare(`
    SELECT
      nr.id,
      nr.headline,
      nr.summary,
      nr.category,
      nr.verdict,
      nr.source_url,
      nr.published_at,
      nr.trending_score,
      s.name AS source_name,
      s.website AS source_website,
      s.domain AS source_domain,
      s.trust_score
    FROM news_records nr
    JOIN sources s ON s.id = nr.source_id
    WHERE nr.verdict = ?
    ORDER BY nr.trending_score DESC, nr.published_at DESC
    LIMIT 6
  `);

  let verified = selectCards.all("VERIFIED").map(serializeCardRecord);
  const fake = selectCards.all("FAKE").map(serializeCardRecord);
  
  // Inject live global news
  const liveNews = await fetchLiveTopNews();
  if (liveNews.length > 0) {
      verified = [...liveNews, ...verified].slice(0, 6);
  }
  const sources = db.prepare(`
    SELECT name, domain, website, trust_score
    FROM sources
    ORDER BY trust_score DESC, name ASC
  `).all();
  const statsRow = db.prepare(`
    SELECT
      SUM(CASE WHEN verdict = 'VERIFIED' THEN 1 ELSE 0 END) AS verified_count,
      SUM(CASE WHEN verdict = 'FAKE' THEN 1 ELSE 0 END) AS fake_count
    FROM news_records
  `).get();
  const logsCount = db.prepare("SELECT COUNT(*) AS count FROM verification_logs").get().count;
  const latestRecord = db.prepare("SELECT MAX(published_at) AS latest FROM news_records").get();

  return {
    headline: "NewsShield Live Desk",
    subheadline: "Database-backed fake news screening with trusted-source cross-checking.",
    verified,
    fake,
    sources,
    sampleQueries: [
      {
        label: "Weather Alert",
        text: verified[0] ? verified[0].headline : "",
        sourceUrl: verified[0] ? verified[0].sourceUrl : ""
      },
      {
        label: "Health Rumor",
        text: fake[0] ? fake[0].headline : "",
        sourceUrl: fake[0] ? fake[0].sourceUrl : ""
      },
      {
        label: "Rail Update",
        text: verified[1] ? verified[1].headline : "",
        sourceUrl: verified[1] ? verified[1].sourceUrl : ""
      }
    ],
    ticker: verified.slice(0, 4).map((item) => item.headline),
    stats: {
      verifiedCount: statsRow.verified_count || 0,
      fakeCount: statsRow.fake_count || 0,
      sourceCount: sources.length,
      checksRun: logsCount
    },
    recentLogs: getRecentLogs(15),
    lastUpdated: latestRecord.latest
  };
}

function getAllRecords() {
  return db.prepare(`
    SELECT
      nr.id,
      nr.headline,
      nr.summary,
      nr.full_text,
      nr.category,
      nr.verdict,
      nr.source_url,
      nr.published_at,
      nr.trending_score,
      nr.keywords,
      nr.notes,
      nr.image_hash,
      s.name AS source_name,
      s.domain AS source_domain,
      s.website AS source_website,
      s.trust_score
    FROM news_records nr
    JOIN sources s ON s.id = nr.source_id
  `).all();
}

function getSources() {
  return db.prepare("SELECT name, domain, website, trust_score FROM sources").all();
}

function getRecentLogs(limit = 10) {
  return db.prepare(`
    SELECT COALESCE(NULLIF(submitted_text, ''), NULLIF(source_url, ''), 'File/Image Check') AS submitted_text, verdict, confidence, checked_at as created_at
    FROM verification_logs
    ORDER BY checked_at DESC
    LIMIT ?
  `).all(limit);
}

function logVerification({ text, sourceUrl, imageHash, verdict, confidence, matchedRecordId, notes }) {
  db.prepare(`
    INSERT INTO verification_logs (
      submitted_text,
      source_url,
      image_hash,
      verdict,
      confidence,
      matched_record_id,
      notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(text, sourceUrl, imageHash || null, verdict, confidence, matchedRecordId || null, notes || null);
}

function learnNewRecord({ headline, summary, category, verdict, sourceName, sourceUrl, confidence }) {
  try {
    db.exec("BEGIN IMMEDIATE");
    let sourceId = null;
    let source = db.prepare("SELECT id FROM sources WHERE name = ?").get(sourceName);
    
    if (source) {
      sourceId = source.id;
    } else {
      const insertSource = db.prepare("INSERT INTO sources (name, domain, website, trust_score) VALUES (?, ?, ?, ?)");
      const res = insertSource.run(sourceName, "auto-learned", sourceUrl || "https://auto-learned.com", confidence);
      sourceId = res.lastInsertRowid;
    }

    const insertRecord = db.prepare(`
      INSERT INTO news_records (
        headline, summary, full_text, category, verdict, source_id, source_url, trending_score, keywords, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    
    insertRecord.run(
      headline,
      summary || "Auto-learned via live web/AI verification.",
      summary || "",
      category || "Global News",
      verdict,
      sourceId,
      sourceUrl || "",
      Math.round(confidence),
      "" // Default empty string for keywords
    );
    db.exec("COMMIT");
    console.log(`[Database] Learned new record: "${headline}"`);
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (rollbackErr) {}
    console.error("[Database] Failed to learn record:", err.message);
  }
}

function serializeCardRecord(row) {
  return {
    id: row.id,
    headline: row.headline,
    summary: row.summary,
    category: row.category,
    verdict: row.verdict,
    sourceName: row.source_name,
    sourceWebsite: row.source_website,
    sourceDomain: row.source_domain,
    sourceUrl: row.source_url,
    publishedAt: row.published_at,
    trendingScore: row.trending_score,
    trustScore: row.trust_score
  };
}

module.exports = {
  db,
  DB_PATH,
  getAllRecords,
  getDashboardPayload,
  getSources,
  initializeDatabase,
  logVerification,
  learnNewRecord,
  getRecentLogs
};
