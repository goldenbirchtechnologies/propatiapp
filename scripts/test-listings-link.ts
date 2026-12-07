export {};

// Authenticated integration smoke check. Supply explicit IDs; never borrow a
// random production listing or bypass the route's authorization.
async function main() {
  const { APP_URL, TEST_ORG_ID, TEST_LISTING_ID, TEST_AUTH_TOKEN } = process.env;
  if (!APP_URL || !TEST_ORG_ID || !TEST_LISTING_ID || !TEST_AUTH_TOKEN) {
    throw new Error('Set APP_URL, TEST_ORG_ID, TEST_LISTING_ID and TEST_AUTH_TOKEN to test linking.');
  }
  const response = await fetch(new URL('/api/orgs/' + encodeURIComponent(TEST_ORG_ID) + '/listings', APP_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TEST_AUTH_TOKEN },
    body: JSON.stringify({ listingId: TEST_LISTING_ID }),
  });
  console.log('Listing link status:', response.status);
  if (!response.ok) throw new Error('Listing link request failed.');
}
main().catch((error) => { console.error(error instanceof Error ? error.message : 'Listing link check failed'); process.exitCode = 1; });
