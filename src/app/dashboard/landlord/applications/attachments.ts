// Older applications may store these JSON columns as strings.
function parse(value: unknown) {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
function record(value: unknown) {
  const parsed = parse(value);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}
export function attachments(app: {
  screeningStatus?: unknown;
  guarantorData?: unknown;
  applicantDocuments?: unknown;
}) {
  const documents = parse(app.applicantDocuments);
  return {
    screeningStatus: record(app.screeningStatus),
    guarantorData: record(app.guarantorData),
    applicantDocuments: Array.isArray(documents) ? documents : [],
  };
}
