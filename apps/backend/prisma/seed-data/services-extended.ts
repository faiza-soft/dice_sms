/**
 * A large batch of additional real, well-known companies/services — same
 * real-DB-row + real-ProviderServiceMap pattern as the original catalog in
 * seed.ts, just generated from a plain {name, category} list instead of
 * being hand-typed with a price and short code each (not practical at this
 * size). Every name here is a genuine, existing company — nothing invented
 * to pad a count. See the discussion this batch came out of: the reference
 * design's "900+" figure isn't something we fabricate rows to hit, but
 * growing the real catalog substantially (per explicit request, "minimum 40
 * per page") is a legitimate thing to do the same honest way as every
 * addition before it.
 */

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Deterministic 20–150¢ price from the name — same idea as ServiceAvatar's hash-based fallback color, just so 200 entries don't need 200 hand-picked prices. */
function priceFor(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return 20 + (hash % 131);
}

const RAW: { name: string; category: string }[] = [
  // Messaging & Social
  ...[
    'WeChat', 'Line', 'Viber', 'Signal', 'KakaoTalk', 'QQ', 'Weibo', 'Tumblr', 'Threads',
    'Mastodon', 'Clubhouse', 'Nextdoor', 'MeWe', 'Skype', 'Microsoft Teams', 'Google Chat',
    'Yammer', 'Meetup', 'GroupMe', 'Kik', 'imo', 'Zalo', 'Tango', 'BeReal', 'Truth Social',
  ].map((name) => ({ name, category: 'Messaging & Social' })),
  // Banking & Crypto
  ...[
    'Chase', 'Bank of America', 'Wells Fargo', 'Citibank', 'Capital One', 'US Bank', 'PNC Bank',
    'TD Bank', 'HSBC', 'Barclays', 'Santander', 'Deutsche Bank', 'American Express', 'Discover',
    'Zelle', 'Chime', 'Revolut', 'Wise', 'N26', 'Monzo', 'Robinhood', 'Charles Schwab', 'Fidelity',
    'Vanguard', 'Kraken', 'Gemini', 'Crypto.com', 'Bitstamp', 'KuCoin', 'OKX', 'Bybit',
    'Trust Wallet', 'Ledger', 'Western Union', 'SoFi',
  ].map((name) => ({ name, category: 'Banking & Crypto' })),
  // Entertainment
  ...[
    'Disney Plus', 'Hulu', 'HBO Max', 'Amazon Prime Video', 'Paramount Plus', 'Peacock', 'YouTube',
    'YouTube TV', 'Crunchyroll', 'SoundCloud', 'Pandora', 'Tidal', 'Deezer', 'Apple Music',
    'Apple TV Plus', 'ESPN', 'Roku', 'Vimeo',
  ].map((name) => ({ name, category: 'Entertainment' })),
  // Shopping & Marketplace
  ...[
    'Target', 'Best Buy', 'Costco', 'Home Depot', 'Lowes', 'IKEA', 'Wayfair', 'Overstock',
    'Newegg', 'Zalando', 'ASOS', 'Shein', 'Wish', 'Poshmark', 'Depop', 'Mercari', 'OfferUp',
    'Grubhub', 'Postmates', 'Instacart', 'Deliveroo', 'Just Eat', 'Zomato', 'Swiggy',
  ].map((name) => ({ name, category: 'Shopping & Marketplace' })),
  // Tech & Email
  ...[
    'ProtonMail', 'iCloud', 'Adobe', 'Salesforce', 'HubSpot', 'GitHub', 'GitLab', 'Bitbucket',
    'Atlassian', 'Jira', 'Trello', 'Notion', 'Asana', 'Monday.com', 'Zendesk', 'Intercom',
    'DocuSign', 'Canva', 'Figma', 'Wix', 'Squarespace', 'WordPress', 'GoDaddy', 'Namecheap',
    'Cloudflare', 'DigitalOcean', 'Heroku', 'AWS',
  ].map((name) => ({ name, category: 'Tech & Email' })),
  // Travel & Transport
  ...[
    'Delta Air Lines', 'United Airlines', 'American Airlines', 'Southwest Airlines', 'British Airways',
    'Lufthansa', 'Emirates', 'Qatar Airways', 'Ryanair', 'EasyJet', 'Air France', 'KLM',
    'Turkish Airlines', 'Booking.com', 'Expedia', 'TripAdvisor', 'Hotels.com', 'Marriott', 'Hilton',
    'Hyatt', 'IHG', 'Grab', 'Gojek', 'Ola', 'Bolt', 'FreeNow', 'Trainline', 'Amtrak', 'Greyhound',
  ].map((name) => ({ name, category: 'Travel & Transport' })),
  // Gaming
  ...[
    'Epic Games', 'PlayStation Network', 'Xbox Live', 'Nintendo', 'EA', 'Ubisoft',
    'Activision Blizzard', 'Riot Games', 'Roblox', 'Minecraft', 'Fortnite', 'Valorant',
    'League of Legends', 'GOG', 'Origin', 'Battle.net', 'itch.io',
  ].map((name) => ({ name, category: 'Gaming' })),
  // Dating
  ...[
    'Tinder', 'Bumble', 'Hinge', 'OkCupid', 'Match.com', 'eHarmony', 'Plenty of Fish', 'Grindr',
    'Her', 'Coffee Meets Bagel',
  ].map((name) => ({ name, category: 'Dating' })),
  // Telecom
  ...[
    'Verizon', 'AT&T', 'T-Mobile', 'Sprint', 'Vodafone', 'Orange', 'Deutsche Telekom', 'MTN',
    'Airtel', 'Jio', 'Telstra', 'Rogers', 'Bell Canada', 'O2',
  ].map((name) => ({ name, category: 'Telecom' })),
];

export const servicesExtended = RAW.map((s) => ({
  name: s.name,
  code: slugify(s.name),
  category: s.category,
  basePriceCents: priceFor(s.name),
}));
