import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { clearNotifications, createNotification, listNotifications } from "./notifications.repository";
import type { NotificationModel, NotificationType } from "./notifications.repository";

interface NotificationContextValue {
  notify: (type: NotificationType, title: string, message: string) => void;
}

const NotificationContext = createContext<NotificationContextValue>({ notify: () => undefined });

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext);
}

export function NotificationCenter({ projectId, children }: { projectId: number; children: ReactNode }) {
  const [history, setHistory] = useState<NotificationModel[]>([]);
  const [toasts, setToasts] = useState<NotificationModel[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    void listNotifications(projectId).then(setHistory).catch(() => undefined);
  }, [projectId]);

  function notify(type: NotificationType, title: string, message: string): void {
    void createNotification(projectId, type, title, message).then((notification) => {
      setHistory((current) => [notification, ...current].slice(0, 200));
      setToasts((current) => [...current, notification]);
      window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== notification.id)), 5000);
    }).catch(() => {
      const fallback = { id: -Date.now(), projectId, type, title, message, createdAt: new Date().toISOString() };
      setToasts((current) => [...current, fallback]);
      window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== fallback.id)), 5000);
    });
  }

  async function clearHistory(): Promise<void> {
    await clearNotifications(projectId);
    setHistory([]);
  }

  return <NotificationContext.Provider value={{ notify }}>
    {children}
    <button className="notification-bell" type="button" aria-label="Notifications" aria-expanded={isOpen} onClick={() => setIsOpen((current) => !current)}>
      <span aria-hidden="true">♢</span>{history.length > 0 && <b>{Math.min(history.length, 99)}</b>}
    </button>
    {isOpen && <aside className="notification-panel" aria-label="Notification history">
      <header><div><small>Activity</small><h2>Notifications</h2></div><button type="button" disabled={!history.length} onClick={() => void clearHistory()}>Clear all</button></header>
      <div className="notification-panel__list">{history.length ? history.map((item) => <article className={`notification-entry notification-entry--${item.type}`} key={item.id}><span aria-hidden="true">{iconFor(item.type)}</span><div><strong>{item.title}</strong><p>{item.message}</p><time>{formatDate(item.createdAt)}</time></div></article>) : <p className="notification-panel__empty">No notifications yet.</p>}</div>
    </aside>}
    <div className="toast-region" aria-live="polite" aria-label="Current notifications">{toasts.map((item) => <article className={`toast toast--${item.type}`} key={item.id}><span aria-hidden="true">{iconFor(item.type)}</span><div><strong>{item.title}</strong><p>{item.message}</p></div><button type="button" aria-label={`Dismiss ${item.title}`} onClick={() => setToasts((current) => current.filter((candidate) => candidate.id !== item.id))}>×</button></article>)}</div>
  </NotificationContext.Provider>;
}

function iconFor(type: NotificationType): string {
  return { success: "✓", info: "i", warning: "!", error: "×" }[type];
}

function formatDate(value: string): string {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(normalized));
}
