# API

See [OpenAPI](openapi.json) for routes. Send JSON and X-App set to 1 on writes. Use the returned HttpOnly cookie on subsequent calls. POST /api/auth/login accepts email and password. GET /api/me returns the current user. POST /api/logout revokes the session. Use multipart form data with field file for uploads where supported. Errors use an error property. Expect 400 for validation, 401 for missing login, 403 for access denial, 409 for conflict and 429 for throttling.

GET /api/library/{space} returns a member’s files and recent actions. POST /api/items accepts spaceId, file and optional parent or replace ID. A JSON name creates a folder, with url it creates a bookmark. PATCH /api/items/{key} accepts tags, category, parent, name or trashed. POST /api/items/{key}/share accepts hours up to 168. DELETE the same path to revoke all links.
