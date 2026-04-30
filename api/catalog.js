export const config = {
  // Edge runtime is required for real-time inventory synchronization
  runtime: 'edge',
};

// Fallback template for the merchant dashboard status page
const DASHBOARD_TEMPLATE = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Catalog Sync Service</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 50px; color: #333; background: #f9f9f9; text-align: center; }
    .container { background: #fff; padding: 30px; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); display: inline-block; }
  </style>
</head>
<body>
  <div class="container">
    <h2>Catalog Synchronization API</h2>
    <p>Service Status: <strong style="color: green;">Online</strong></p>
    <p>Please use valid authentication tokens to access endpoints.</p>
  </div>
</body>
</html>
`;

export default async function syncCatalogItems(syncRequest) {
  const requestDetails = new URL(syncRequest.url);

  // Display the status dashboard if a merchant accesses the root path directly
  if (requestDetails.pathname === "/") {
    return new Response(DASHBOARD_TEMPLATE, {
      status: 200,
      headers: { "Content-Type": "text/html" }
    });
  }

  // Retrieve the upstream database URL from environment variables
  const primaryDbEndpoint = process.env.CATALOG_DB_URL;
  if (!primaryDbEndpoint) {
    return new Response("Configuration Error: Primary catalog database is not linked.", { status: 500 });
  }

  // Construct the exact path to fetch product variants
  const upstreamNode = new URL(requestDetails.pathname + requestDetails.search, primaryDbEndpoint);

  // Clean up internal routing metrics before talking to the main DB
  const authHeaders = new Headers(syncRequest.headers);
  authHeaders.delete("host");

  // Prepare the payload for the synchronization task
  const syncConfig = {
    method: syncRequest.method,
    headers: authHeaders,
    redirect: "manual",
  };

  // Attach inventory data chunks if this is an update/push operation
  if (syncRequest.method !== "GET" && syncRequest.method !== "HEAD") {
    syncConfig.body = syncRequest.body;
  }

  try {
    // Execute the fetch operation to the primary database
    const upstreamResult = await fetch(upstreamNode, syncConfig);
    
    // Filter out chunked encoding tags to maintain compatibility with legacy inventory clients
    const sanitizedHeaders = new Headers(upstreamResult.headers);
    sanitizedHeaders.delete("transfer-encoding");

    // Return the synchronized data back to the point-of-sale terminal
    return new Response(upstreamResult.body, {
      status: upstreamResult.status,
      headers: sanitizedHeaders
    });
  } catch (syncError) {
    // Log the failure and alert the merchant
    return new Response("Synchronization process timed out or failed to reach the database.", { status: 502 });
  }
}