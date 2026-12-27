from mcp.server.fastmcp import FastMCP

# Create the MCP server
mcp = FastMCP(
    "Twiggy Genie",
    streamable_http_path="/"
)

# Create the Streamable HTTP application
mcp_app = mcp.streamable_http_app()

import app.mcp.tools