# Architecture

The React frontend communicates with the Express commerce API. Prisma is the PostgreSQL data access layer. Socket.IO publishes order status transitions.

The MCP server exposes a Streamable HTTP `/mcp` endpoint and registers all eight commerce tools. MCP callers authenticate with the same JWT bearer token used by REST.

Cart and order validation are performed server-side for every REST and MCP operation. Dietary, allergen, budget, open-restaurant, and confirmation replay guards are not delegated to an LLM.
