# Asana MCP

An MCP (Model Context Protocol) server that connects Claude Code to your Asana workspace, letting you query and manage tasks directly from Claude.

## Prerequisites

- Node.js 18+
- An Asana account with a personal access token

## Installation

```bash
git clone https://github.com/mwpreston/asana-mcp.git
cd asana-mcp
npm install
npm run build
```

## Configuration

### 1. Get an Asana Personal Access Token

Go to [https://app.asana.com/0/my-apps](https://app.asana.com/0/my-apps), create a new personal access token, and copy it.

### 2. Add to Claude Code

Add the following to your Claude Code MCP settings (`~/.claude/settings.json` or a project-level `.claude/settings.json`):

```json
{
  "mcpServers": {
    "asana": {
      "command": "node",
      "args": ["/path/to/asana-mcp/dist/index.js"],
      "env": {
        "ASANA_ACCESS_TOKEN": "your_token_here"
      }
    }
  }
}
```

Replace `/path/to/asana-mcp` with the absolute path to this directory.

### 3. Reload MCP

Run `/mcp` in Claude Code to reconnect and pick up the new server.

## Available Tools

| Tool | Description |
|------|-------------|
| `get_my_tasks` | List your incomplete tasks, sorted by due date |
| `get_task` | Get full details for a task by GID |
| `create_task` | Create a new task |
| `update_task` | Update a task's name, notes, due date, or assignee |
| `complete_task` | Mark a task complete or reopen it |
| `delete_task` | Permanently delete a task |
| `list_projects` | List all projects in your workspace |
| `get_project_tasks` | List tasks in a specific project |
| `add_comment` | Add a comment to a task |
| `get_task_comments` | Get all comments on a task |

## Usage Examples

Once connected, you can ask Claude things like:

- "What are my next 5 tasks in Asana?"
- "Create a task called 'Write blog post' due next Friday"
- "Mark task 1234567890 as complete"
- "Add a comment to task 1234567890 saying 'Reviewed and approved'"
- "List all projects in my workspace"
- "Show me all incomplete tasks in project 1234567890"

The workspace is auto-detected from your account — no need to specify it manually.

## Development

To rebuild after making changes:

```bash
npm run build
```

To watch for changes during development:

```bash
npm run dev
```
