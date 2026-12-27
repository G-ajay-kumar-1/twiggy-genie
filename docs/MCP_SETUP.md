# MCP setup

Start the MCP server with `npm run dev -w mcp-server`.

Endpoint:

```text
http://localhost:5001/mcp
```

Headers:

```text
Authorization: Bearer <JWT>
Accept: application/json, text/event-stream
Content-Type: application/json
```

Tools:

- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `view_cart`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`

Use `/api/eval/token` to generate a per-user test bearer token.
