import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const ASANA_BASE = "https://app.asana.com/api/1.0";

function getToken(): string {
  const token = process.env.ASANA_ACCESS_TOKEN;
  if (!token) {
    throw new McpError(
      ErrorCode.InvalidRequest,
      "ASANA_ACCESS_TOKEN environment variable is not set. " +
        "Create a personal access token at https://app.asana.com/0/my-apps"
    );
  }
  return token;
}

async function asana<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const token = getToken();
  const res = await fetch(`${ASANA_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify({ data: body }) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    let message: string;
    try {
      const json = JSON.parse(text);
      message = json.errors?.[0]?.message ?? text;
    } catch {
      message = text;
    }
    throw new McpError(
      ErrorCode.InternalError,
      `Asana API error ${res.status}: ${message}`
    );
  }

  const json = (await res.json()) as { data: T };
  return json.data;
}

// Cache workspace GID to avoid repeated lookups
let cachedWorkspaceGid: string | null = null;

async function getWorkspaceGid(): Promise<string> {
  if (cachedWorkspaceGid) return cachedWorkspaceGid;
  const workspaces = await asana<Array<{ gid: string; name: string }>>(
    "GET",
    "/workspaces"
  );
  if (!workspaces.length) {
    throw new McpError(ErrorCode.InternalError, "No Asana workspaces found");
  }
  cachedWorkspaceGid = workspaces[0].gid;
  return cachedWorkspaceGid;
}

const TASK_FIELDS =
  "gid,name,completed,due_on,due_at,notes,projects.name,assignee.name,workspace.gid,permalink_url,tags.name,custom_fields";

const server = new Server(
  { name: "asana", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "get_my_tasks",
      description:
        "Get incomplete tasks assigned to me, sorted by due date. Returns up to 50 tasks by default.",
      inputSchema: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Max tasks to return (default 10, max 100)",
          },
          workspace_gid: {
            type: "string",
            description: "Workspace GID (auto-detected if omitted)",
          },
        },
      },
    },
    {
      name: "get_task",
      description: "Get full details of a specific task by its GID.",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
        },
        required: ["task_gid"],
      },
    },
    {
      name: "create_task",
      description: "Create a new task in Asana.",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Task name (required)" },
          notes: { type: "string", description: "Task description/notes" },
          due_on: {
            type: "string",
            description: "Due date in YYYY-MM-DD format",
          },
          assignee: {
            type: "string",
            description: 'Assignee (use "me" for yourself, or a user GID)',
          },
          project_gid: { type: "string", description: "Project GID to add the task to" },
          workspace_gid: {
            type: "string",
            description: "Workspace GID (auto-detected if omitted)",
          },
        },
        required: ["name"],
      },
    },
    {
      name: "update_task",
      description:
        "Update fields on an existing task (name, notes, due date, assignee).",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
          name: { type: "string", description: "New task name" },
          notes: { type: "string", description: "New notes/description" },
          due_on: {
            type: "string",
            description: "New due date in YYYY-MM-DD format",
          },
          assignee: {
            type: "string",
            description: 'New assignee ("me" or user GID)',
          },
        },
        required: ["task_gid"],
      },
    },
    {
      name: "complete_task",
      description: "Mark a task as complete (or incomplete).",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
          completed: {
            type: "boolean",
            description: "true to complete, false to reopen (default true)",
          },
        },
        required: ["task_gid"],
      },
    },
    {
      name: "delete_task",
      description: "Permanently delete a task. This cannot be undone.",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
        },
        required: ["task_gid"],
      },
    },
    {
      name: "list_projects",
      description: "List all projects in the workspace.",
      inputSchema: {
        type: "object",
        properties: {
          workspace_gid: {
            type: "string",
            description: "Workspace GID (auto-detected if omitted)",
          },
          archived: {
            type: "boolean",
            description: "Include archived projects (default false)",
          },
        },
      },
    },
    {
      name: "get_project_tasks",
      description: "Get incomplete tasks in a specific project.",
      inputSchema: {
        type: "object",
        properties: {
          project_gid: {
            type: "string",
            description: "The project GID",
          },
          completed: {
            type: "boolean",
            description: "Include completed tasks (default false)",
          },
        },
        required: ["project_gid"],
      },
    },
    {
      name: "add_comment",
      description: "Add a comment to a task.",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
          text: { type: "string", description: "Comment text" },
        },
        required: ["task_gid", "text"],
      },
    },
    {
      name: "get_task_comments",
      description: "Get comments (stories) on a task.",
      inputSchema: {
        type: "object",
        properties: {
          task_gid: { type: "string", description: "The task GID" },
        },
        required: ["task_gid"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const args = (req.params.arguments ?? {}) as Record<string, unknown>;

  try {
    switch (req.params.name) {
      case "get_my_tasks": {
        const limit = Math.min(Number(args.limit ?? 10), 100);
        const workspaceGid =
          (args.workspace_gid as string) ?? (await getWorkspaceGid());
        const params = new URLSearchParams({
          assignee: "me",
          workspace: workspaceGid,
          completed_since: "now",
          opt_fields: TASK_FIELDS,
          limit: String(limit),
          sort_by: "due_date",
          sort_ascending: "true",
        });
        const tasks = await asana<unknown[]>("GET", `/tasks?${params}`);
        return { content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }] };
      }

      case "get_task": {
        const task = await asana<unknown>(
          "GET",
          `/tasks/${args.task_gid}?opt_fields=${TASK_FIELDS}`
        );
        return { content: [{ type: "text", text: JSON.stringify(task, null, 2) }] };
      }

      case "create_task": {
        const workspaceGid =
          (args.workspace_gid as string) ?? (await getWorkspaceGid());
        const body: Record<string, unknown> = {
          name: args.name,
          workspace: workspaceGid,
        };
        if (args.notes) body.notes = args.notes;
        if (args.due_on) body.due_on = args.due_on;
        if (args.assignee) body.assignee = args.assignee;
        if (args.project_gid) body.projects = [args.project_gid];

        const task = await asana<unknown>("POST", "/tasks", body);
        return { content: [{ type: "text", text: JSON.stringify(task, null, 2) }] };
      }

      case "update_task": {
        const body: Record<string, unknown> = {};
        if (args.name !== undefined) body.name = args.name;
        if (args.notes !== undefined) body.notes = args.notes;
        if (args.due_on !== undefined) body.due_on = args.due_on;
        if (args.assignee !== undefined) body.assignee = args.assignee;

        const task = await asana<unknown>(
          "PUT",
          `/tasks/${args.task_gid}`,
          body
        );
        return { content: [{ type: "text", text: JSON.stringify(task, null, 2) }] };
      }

      case "complete_task": {
        const completed = args.completed !== false;
        const task = await asana<unknown>(
          "PUT",
          `/tasks/${args.task_gid}`,
          { completed }
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(task, null, 2),
            },
          ],
        };
      }

      case "delete_task": {
        await asana<unknown>("DELETE", `/tasks/${args.task_gid}`);
        return {
          content: [
            { type: "text", text: `Task ${args.task_gid} deleted successfully.` },
          ],
        };
      }

      case "list_projects": {
        const workspaceGid =
          (args.workspace_gid as string) ?? (await getWorkspaceGid());
        const archived = args.archived === true ? "true" : "false";
        const params = new URLSearchParams({
          workspace: workspaceGid,
          archived,
          opt_fields: "gid,name,color,permalink_url,current_status_update.title",
        });
        const projects = await asana<unknown[]>("GET", `/projects?${params}`);
        return { content: [{ type: "text", text: JSON.stringify(projects, null, 2) }] };
      }

      case "get_project_tasks": {
        const completed = args.completed === true;
        const params = new URLSearchParams({
          opt_fields: TASK_FIELDS,
          completed_since: completed ? "" : "now",
        });
        if (completed) params.delete("completed_since");
        const tasks = await asana<unknown[]>(
          "GET",
          `/projects/${args.project_gid}/tasks?${params}`
        );
        return { content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }] };
      }

      case "add_comment": {
        const story = await asana<unknown>(
          "POST",
          `/tasks/${args.task_gid}/stories`,
          { text: args.text }
        );
        return { content: [{ type: "text", text: JSON.stringify(story, null, 2) }] };
      }

      case "get_task_comments": {
        const params = new URLSearchParams({
          opt_fields: "gid,type,created_at,created_by.name,text",
        });
        const stories = await asana<Array<{ type: string }>>(
          "GET",
          `/tasks/${args.task_gid}/stories?${params}`
        );
        // Filter to comment stories only (exclude system events)
        const comments = stories.filter((s) => s.type === "comment");
        return { content: [{ type: "text", text: JSON.stringify(comments, null, 2) }] };
      }

      default:
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Unknown tool: ${req.params.name}`
        );
    }
  } catch (err) {
    if (err instanceof McpError) throw err;
    throw new McpError(
      ErrorCode.InternalError,
      err instanceof Error ? err.message : String(err)
    );
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
