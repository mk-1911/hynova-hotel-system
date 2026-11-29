import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ permissionCodes: [] as string[] }));

const api = vi.hoisted(() => ({
  reservationService: { update: vi.fn().mockResolvedValue({}) },
  roomService: {
    updateType: vi.fn().mockResolvedValue({}),
    deleteType: vi.fn().mockResolvedValue({}),
  },
  financeService: {
    categories: vi
      .fn()
      .mockResolvedValue([{ id: "cat-1", name: "Room revenue", category_type: "Income" }]),
    createCategory: vi.fn().mockResolvedValue({}),
    updateTransaction: vi.fn().mockResolvedValue({}),
    deleteTransaction: vi.fn().mockResolvedValue({}),
  },
  inventoryService: {
    categories: vi.fn().mockResolvedValue([{ id: "inv-1", name: "Linen" }]),
    createCategory: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock("@/lib/session", () => ({
  useSession: () => ({ user: { hotelId: "hotel-1", permissionCodes: state.permissionCodes } }),
}));
vi.mock("@/services/api", () => api);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import {
  CategoriesPanel,
  DeactivateRoomTypeButton,
  EditReservationDialog,
  EditRoomTypeDialog,
  EditTransactionDialog,
} from "@/components/app/manage-dialogs";
import type { Reservation, RoomType, Transaction } from "@/services/types";

const reservation = {
  id: "res-1",
  code: "HX-1001",
  guestId: "guest-1",
  guestName: "Nour Hassan",
  roomNumber: "101",
  roomType: "Deluxe",
  checkIn: "2026-12-01T00:00:00",
  checkOut: "2026-12-04T00:00:00",
  nights: 3,
  adults: 2,
  total: 4200,
  status: "confirmed",
  source: "Direct",
} as unknown as Reservation;

const roomType = {
  id: "rt-1",
  name: "Deluxe",
  description: "Sea view",
  capacity: 2,
  size: 0,
  baseRate: 1400,
  count: 0,
  amenities: [],
} as unknown as RoomType;

const transaction = {
  id: "tx-1",
  date: "2026-11-20",
  description: "Room 101 stay",
  category: "Room revenue",
  categoryId: "cat-1",
  method: "Cash",
  amount: 1400,
  type: "income",
} as unknown as Transaction;

function mount(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("management dialogs", () => {
  beforeEach(() => {
    state.permissionCodes = [];
    vi.clearAllMocks();
  });

  it("saves new stay dates through the reservation endpoint", async () => {
    state.permissionCodes = ["reservations.update"];
    mount(<EditReservationDialog reservation={reservation} />);

    fireEvent.click(screen.getByRole("button", { name: /dates/i }));
    fireEvent.change(await screen.findByLabelText("Check-in"), { target: { value: "2026-12-02" } });
    fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2026-12-06" } });
    fireEvent.click(screen.getByRole("button", { name: /save dates/i }));

    await waitFor(() =>
      expect(api.reservationService.update).toHaveBeenCalledWith("res-1", {
        check_in: "2026-12-02",
        check_out: "2026-12-06",
      }),
    );
  });

  it("hides management controls without the permission code", () => {
    mount(
      <div>
        <EditReservationDialog reservation={reservation} />
        <EditRoomTypeDialog roomType={roomType} />
        <DeactivateRoomTypeButton roomType={roomType} />
      </div>,
    );

    expect(screen.queryByRole("button", { name: /dates/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /edit/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /deactivate/i })).toBeNull();
  });

  it("asks for confirmation before deactivating a room type", async () => {
    state.permissionCodes = ["rooms.manage"];
    mount(<DeactivateRoomTypeButton roomType={roomType} />);

    fireEvent.click(screen.getByRole("button", { name: /deactivate/i }));
    expect(api.roomService.deleteType).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^yes$/i }));
    await waitFor(() => expect(api.roomService.deleteType).toHaveBeenCalledWith("rt-1"));
  });

  it("saves ledger corrections through the finance endpoint", async () => {
    state.permissionCodes = ["accounting.manage"];
    mount(<EditTransactionDialog transaction={transaction} />);

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    fireEvent.change(await screen.findByLabelText("Amount"), { target: { value: "1500" } });
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Room revenue" })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: /save transaction/i }));

    await waitFor(() =>
      expect(api.financeService.updateTransaction).toHaveBeenCalledWith(
        "tx-1",
        expect.objectContaining({ amount: 1500, transaction_type: "Income", category_id: "cat-1" }),
      ),
    );
  });

  it("lists categories and offers creation to accounting managers", async () => {
    state.permissionCodes = ["accounting.manage"];
    mount(<CategoriesPanel scope="finance" />);

    expect(await screen.findByText(/room revenue/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new category/i })).toBeInTheDocument();
  });

  it("shows inventory categories from the inventory endpoint", async () => {
    state.permissionCodes = ["inventory.view"];
    mount(<CategoriesPanel scope="inventory" />);

    expect(await screen.findByText(/linen/i)).toBeInTheDocument();
    expect(api.inventoryService.categories).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /new category/i })).toBeNull();
  });
});
