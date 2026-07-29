import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationCenter, useNotifications } from "./NotificationCenter";
import { clearNotifications, createNotification, listNotifications } from "./notifications.repository";

vi.mock("./notifications.repository", () => ({
  clearNotifications: vi.fn(), createNotification: vi.fn(), listNotifications: vi.fn(),
}));

function Trigger() {
  const { notify } = useNotifications();
  return <button type="button" onClick={() => notify("success", "Recipe created", "Iron Plate is ready.")}>Notify</button>;
}

describe("NotificationCenter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listNotifications).mockResolvedValue([]);
    vi.mocked(createNotification).mockResolvedValue({ id: 4, projectId: 1, type: "success", title: "Recipe created", message: "Iron Plate is ready.", createdAt: "2026-07-27 12:00:00" });
    vi.mocked(clearNotifications).mockResolvedValue();
  });

  it("shows immediate toast feedback and stores it in history", async () => {
    const user = userEvent.setup();
    render(<NotificationCenter projectId={1}><Trigger /></NotificationCenter>);
    await user.click(screen.getByRole("button", { name: "Notify" }));
    expect(await screen.findByText("Recipe created")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByRole("complementary", { name: "Notification history" })).toHaveTextContent("Iron Plate is ready.");
    expect(createNotification).toHaveBeenCalledWith(1, "success", "Recipe created", "Iron Plate is ready.");
  });
});
