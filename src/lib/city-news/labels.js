/**
 * City news labels shared by the server engine and the client drawer (no dependencies, so the
 * drawer bundle does not pull in the classifier or the provider code).
 */
export const TOPICS = ['markets', 'central-banks', 'economy', 'companies', 'regulation'];
export const TOPIC_LABELS = {
  markets: 'Markets',
  'central-banks': 'Central banks',
  economy: 'Economy',
  companies: 'Companies',
  regulation: 'Regulation',
};
export const RELATIONSHIP_LABELS = {
  city: 'City-specific',
  company: 'Related company',
  regional: 'Regional market',
};
