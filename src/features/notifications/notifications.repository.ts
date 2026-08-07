import Database from "@tauri-apps/plugin-sql";

const DATABASE_URL = "sqlite:mc-planner.db";
let databasePromise: Promise<Database> | undefined;

export type NotificationType = "success" | "info" | "warning" | "error";

export interface NotificationModel {
  id: number;
  projectId: number;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
}

interface NotificationRow {
  id: number; project_id: number; type: NotificationType;
  title: string; message: string; created_at: string;
}

function getDatabase(): Promise<Database> {
  databasePromise ??= Database.load(DATABASE_URL);
  return databasePromise;
}

export async function listNotifications(projectId: number): Promise<NotificationModel[]> {
  const database = await getDatabase();
  const rows = await database.select<NotificationRow[]>(
    `SELECT id, project_id, type, title, message, created_at
     FROM notifications WHERE project_id = $1
     ORDER BY created_at DESC, id DESC LIMIT 200`,
    [projectId],
  );
  return rows.map(mapNotification);
}

export async function createNotification(projectId: number, type: NotificationType, title: string, message: string): Promise<NotificationModel> {
  const database = await getDatabase();
  const result = await database.execute(
    "INSERT INTO notifications (project_id, type, title, message) VALUES ($1, $2, $3, $4)",
    [projectId, type, title, message],
  );
  const rows = await database.select<NotificationRow[]>(
    "SELECT id, project_id, type, title, message, created_at FROM notifications WHERE id = $1",
    [result.lastInsertId],
  );
  return mapNotification(rows[0]);
}

export async function clearNotifications(projectId: number): Promise<void> {
  const database = await getDatabase();
  await database.execute("DELETE FROM notifications WHERE project_id = $1", [projectId]);
}

function mapNotification(row: NotificationRow): NotificationModel {
  return { id: row.id, projectId: row.project_id, type: row.type, title: row.title, message: row.message, createdAt: row.created_at };
}
