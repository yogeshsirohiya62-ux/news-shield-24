const TRUSTED_SOURCES = [
  {
    name: "Reuters",
    domain: "reuters.com",
    website: "https://www.reuters.com",
    trustScore: 96
  },
  {
    name: "BBC News",
    domain: "bbc.com",
    website: "https://www.bbc.com/news",
    trustScore: 94
  },
  {
    name: "The Hindu",
    domain: "thehindu.com",
    website: "https://www.thehindu.com",
    trustScore: 92
  },
  {
    name: "PTI",
    domain: "ptinews.com",
    website: "https://www.ptinews.com",
    trustScore: 90
  },
  {
    name: "AP News",
    domain: "apnews.com",
    website: "https://apnews.com",
    trustScore: 93
  },
  {
    name: "Alt News",
    domain: "altnews.in",
    website: "https://www.altnews.in",
    trustScore: 95
  },
  {
    name: "BOOM Live",
    domain: "boomlive.in",
    website: "https://www.boomlive.in",
    trustScore: 93
  },
  {
    name: "Times of India",
    domain: "timesofindia.indiatimes.com",
    website: "https://www.timesofindia.indiatimes.com",
    trustScore: 91
  },
  {
    name: "NDTV",
    domain: "ndtv.com",
    website: "https://www.ndtv.com",
    trustScore: 89
  },
  {
    name: "India Today",
    domain: "indiatoday.in",
    website: "https://www.indiatoday.in",
    trustScore: 88
  },
  {
    name: "PIB Fact Check",
    domain: "pib.gov.in",
    website: "https://pib.gov.in",
    trustScore: 98
  },
  {
    name: "The Quint (WebQoof)",
    domain: "thequint.com",
    website: "https://www.thequint.com/news/webqoof",
    trustScore: 92
  },
  {
    name: "Vishvas News",
    domain: "vishvasnews.com",
    website: "https://www.vishvasnews.com",
    trustScore: 94
  },
  {
    name: "Al Jazeera",
    domain: "aljazeera.com",
    website: "https://www.aljazeera.com",
    trustScore: 91
  },
  {
    name: "The Guardian",
    domain: "theguardian.com",
    website: "https://www.theguardian.com",
    trustScore: 94
  }
];

const NEWS_RECORDS = [
  {
    headline: "Weather department issues orange alert for heavy coastal rainfall this weekend",
    summary: "Officials have advised fishing communities to stay alert and district teams are on standby.",
    fullText: "A trusted weather bulletin warns of intense rainfall in coastal districts through the weekend, with emergency response teams and local administration preparing advisories for residents.",
    category: "Weather",
    verdict: "VERIFIED",
    sourceName: "Reuters",
    sourceUrl: "https://www.reuters.com/world/",
    publishedAt: "2026-03-30T07:15:00.000Z",
    trendingScore: 98,
    keywords: "weather, orange alert, rainfall, coastal districts, weekend advisory, heavy rain",
    notes: "Stored as a verified public-safety bulletin from a trusted source."
  },
  {
    headline: "Railways announces 18 special festival trains on the eastern corridor",
    summary: "The extra services are aimed at easing passenger congestion during peak travel days.",
    fullText: "The rail network has scheduled eighteen additional festival trains across major eastern corridor stations, with reservation counters extended and crowd-management teams deployed.",
    category: "Transport",
    verdict: "VERIFIED",
    sourceName: "The Hindu",
    sourceUrl: "https://www.thehindu.com/news/national/",
    publishedAt: "2026-03-29T10:00:00.000Z",
    trendingScore: 94,
    keywords: "railways, festival trains, eastern corridor, special trains, reservations, travel rush",
    notes: "Used as a verified transport update in the demo archive."
  },
  {
    headline: "District hospitals begin free measles vaccination camps for children",
    summary: "Public health teams will visit schools and community centers over the next ten days.",
    fullText: "District hospitals and outreach workers have begun a free measles vaccination drive, focusing on school-age children and underserved neighborhoods.",
    category: "Public Health",
    verdict: "VERIFIED",
    sourceName: "BBC News",
    sourceUrl: "https://www.bbc.com/news/health",
    publishedAt: "2026-03-28T09:30:00.000Z",
    trendingScore: 90,
    keywords: "measles vaccination, free camp, district hospitals, children, school outreach, public health",
    notes: "Stored as a verified health-service report."
  },
  {
    headline: "Electric bus fleet expands to three new intercity routes",
    summary: "The expansion includes fast-charging depots and new commuter schedules.",
    fullText: "Transport officials have rolled out electric buses on three additional intercity routes as part of a clean mobility push, adding charging depots and revised commuter timetables.",
    category: "Infrastructure",
    verdict: "VERIFIED",
    sourceName: "PTI",
    sourceUrl: "https://www.ptinews.com",
    publishedAt: "2026-03-27T12:45:00.000Z",
    trendingScore: 87,
    keywords: "electric buses, intercity routes, charging depots, transport expansion, commuters",
    notes: "Verified infrastructure announcement linked to a trusted outlet."
  },
  {
    headline: "Scholarship portal opens for first-generation college students",
    summary: "Applications remain open through the end of April with document help desks available.",
    fullText: "The education department has opened a digital scholarship portal for first-generation college students, with online applications, fee support, and district-level guidance centers.",
    category: "Education",
    verdict: "VERIFIED",
    sourceName: "AP News",
    sourceUrl: "https://apnews.com/hub/education",
    publishedAt: "2026-03-26T08:20:00.000Z",
    trendingScore: 82,
    keywords: "scholarship portal, first-generation students, education department, application deadline, fee support",
    notes: "Verified education-service update."
  },
  {
    headline: "Solar pump pilot launched in drought-prone farming blocks",
    summary: "The project aims to cut diesel costs and stabilize irrigation for small farmers.",
    fullText: "A solar irrigation pilot has been launched across drought-prone farming blocks to reduce dependence on diesel pumps and improve water access for small landholders.",
    category: "Agriculture",
    verdict: "VERIFIED",
    sourceName: "Reuters",
    sourceUrl: "https://www.reuters.com/sustainability/",
    publishedAt: "2026-03-25T06:50:00.000Z",
    trendingScore: 79,
    keywords: "solar pumps, irrigation pilot, drought-prone blocks, farmers, diesel costs, agriculture",
    notes: "Verified sustainability report in the database."
  },
  {
    headline: "Viral message claiming salt water cures dengue is false",
    summary: "Fact-checkers found no medical evidence for the remedy shared widely on social media.",
    fullText: "A viral post promoting salt water as a cure for dengue has been flagged as false by fact-checkers, who note that the message lacks medical evidence and could delay real treatment.",
    category: "Health Misinformation",
    verdict: "FAKE",
    sourceName: "BOOM Live",
    sourceUrl: "https://www.boomlive.in",
    publishedAt: "2026-03-30T05:40:00.000Z",
    trendingScore: 97,
    keywords: "salt water cures dengue, fake remedy, viral message, false health claim, no medical evidence",
    notes: "Debunked by a trusted fact-check partner."
  },
  {
    headline: "No nationwide ban on cash withdrawals, the circular is fabricated",
    summary: "The document shared on messaging apps does not come from any bank or regulator.",
    fullText: "An alleged circular claiming a sudden nationwide ban on cash withdrawals is fabricated. The formatting and cited authority do not match any genuine banking or regulatory notice.",
    category: "Financial Misinformation",
    verdict: "FAKE",
    sourceName: "Alt News",
    sourceUrl: "https://www.altnews.in",
    publishedAt: "2026-03-29T11:55:00.000Z",
    trendingScore: 93,
    keywords: "cash withdrawal ban, fake circular, bank rumor, fabricated notice, viral document",
    notes: "Debunked fake circular tracked in the archive."
  },
  {
    headline: "Doctored video does not show bridge collapse in Kolkata",
    summary: "The clip predates the viral claim and was taken from another country.",
    fullText: "A viral video shared as evidence of a recent bridge collapse in Kolkata is doctored and miscaptioned. Reverse verification shows the footage is older and unrelated to the city named in the post.",
    category: "Visual Misinformation",
    verdict: "FAKE",
    sourceName: "Reuters",
    sourceUrl: "https://www.reuters.com/fact-check/",
    publishedAt: "2026-03-28T14:10:00.000Z",
    trendingScore: 89,
    keywords: "bridge collapse kolkata, doctored video, old footage, reverse verification, false visual claim",
    notes: "Tracked as a debunked visual misinformation case."
  },
  {
    headline: "School closure notice shared on messaging apps is fake",
    summary: "Education officials said the unsigned notice was not issued by any department office.",
    fullText: "The school closure notice circulating on messaging apps is fake. Officials confirmed that classes continue as scheduled and the document lacks valid signatures and notification references.",
    category: "Education Misinformation",
    verdict: "FAKE",
    sourceName: "BOOM Live",
    sourceUrl: "https://www.boomlive.in/fact-check",
    publishedAt: "2026-03-27T07:25:00.000Z",
    trendingScore: 86,
    keywords: "school closure notice, fake order, messaging apps, unsigned circular, education department rumor",
    notes: "Debunked false administrative notice."
  },
  {
    headline: "Unknown link promising free LPG cylinders is fraudulent",
    summary: "The claim is part of a scam that harvests personal information and forwards spam links.",
    fullText: "Posts promising free LPG cylinders through an unknown registration link are fraudulent. Users are urged not to share OTPs, Aadhaar numbers, or banking details on the page.",
    category: "Scam Alert",
    verdict: "FAKE",
    sourceName: "Alt News",
    sourceUrl: "https://www.altnews.in/tag/fake-news/",
    publishedAt: "2026-03-26T16:35:00.000Z",
    trendingScore: 84,
    keywords: "free lpg cylinders, scam link, fraudulent offer, personal data theft, otp warning",
    notes: "Fraudulent-offer case linked to a trusted fact-check source."
  },
  {
    headline: "Claim that voting machines were replaced overnight uses an old photo",
    summary: "The viral image was taken years earlier and is unrelated to the current election cycle.",
    fullText: "A claim that voting machines were secretly replaced overnight relies on an old photograph reused out of context. Fact-checkers found the image predates the current election period.",
    category: "Election Misinformation",
    verdict: "FAKE",
    sourceName: "AP News",
    sourceUrl: "https://apnews.com/hub/ap-fact-check",
    publishedAt: "2026-03-25T13:05:00.000Z",
    trendingScore: 80,
    keywords: "voting machines replaced overnight, old photo, reused image, election misinformation, fact check",
    notes: "Debunked election rumor in the dataset."
  }
];

module.exports = {
  TRUSTED_SOURCES,
  NEWS_RECORDS
};
