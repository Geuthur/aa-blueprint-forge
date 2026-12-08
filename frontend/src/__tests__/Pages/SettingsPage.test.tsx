// React
import { MemoryRouter } from "react-router-dom";

// Third Party
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useUserSettings } from "aa-geuthur-react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// AA bpforge
import * as SettingsCalls from "@/Api/calls/settings";
import { SettingsPage } from "@/Pages/SettingsPage";

// The hook itself is tested in aa-geuthur-react.
vi.mock("aa-geuthur-react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("aa-geuthur-react")>()),
  useUserSettings: vi.fn(),
}));

vi.mock("@/Api/calls/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/Api/calls/settings")>()),
  loadUserOwners: vi.fn(),
  updateOwnerSetting: vi.fn(),
  triggerOwnerUpdate: vi.fn(),
  deleteOwner: vi.fn(),
  triggerUpdateAllUserOwners: vi.fn(),
}));

const mutate = vi.fn();

const mockSettings = (
  data: { disable_notifications: boolean; group_public_catalog?: boolean } | undefined,
  state: { isLoading?: boolean; isError?: boolean; isPending?: boolean; isMutationError?: boolean } = {},
) => {
  vi.mocked(useUserSettings).mockReturnValue({
    data,
    isLoading: state.isLoading ?? false,
    isError: state.isError ?? false,
    updateMutation: { mutate, isPending: state.isPending ?? false, isError: state.isMutationError ?? false },
  } as never);
};

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/bpforge/settings/"]}>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings({ disable_notifications: false });
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue([]);
  });

  it("should load the saved global notification preference", async () => {
    // Test Data
    mockSettings({ disable_notifications: true });

    // Test Action
    renderPage();

    // Expected Result
    expect(
      await screen.findByRole("switch", { name: "Disable all notifications" }),
    ).toBeChecked();
  });

  it("should show the loading state while the settings load", () => {
    mockSettings(undefined, { isLoading: true });

    renderPage();

    expect(screen.getByText("Loading settings…")).toBeInTheDocument();
  });

  it("should show an error when the settings fail to load", () => {
    mockSettings(undefined, { isError: true });

    renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load settings");
  });

  it("should save the global preference when the switch is enabled", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });

    // Test Action
    renderPage();
    const toggle = await screen.findByRole("switch", {
      name: "Disable all notifications",
    });
    await user.click(toggle);

    // Expected Result
    expect(mutate).toHaveBeenCalledWith({ disable_notifications: true });
  });

  it("should save the combined catalog preference when its switch is enabled", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false, group_public_catalog: false });

    // Test Action
    renderPage();
    const toggle = await screen.findByRole("switch", {
      name: "Combine my characters in the catalog",
    });
    await user.click(toggle);

    // Expected Result
    expect(mutate).toHaveBeenCalledWith({ group_public_catalog: true });
  });

  it("should render linked owners and allow toggling public shop status via switch or row", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 1,
        name: "Test Character",
        is_corporation: false,
        character_id: 12345,
        character_name: "Test Character",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: "https://images.evetech.net/characters/12345/portrait",
        is_public: false,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 10,
        bpo_count: 4,
        bpc_count: 6,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [
          {
            section: "blueprints",
            section_name: "Blueprints",
            is_success: true,
            has_token_error: false,
            error_message: null,
            last_run_at: "2026-10-14 18:15",
            last_run_finished_at: "2026-10-14 18:20",
          },
          {
            section: "locations",
            section_name: "Locations",
            is_success: true,
            has_token_error: false,
            error_message: null,
            last_run_at: "2026-10-14 18:15",
            last_run_finished_at: "2026-10-14 18:20",
          },
        ],
      },
      {
        id: 2,
        name: "Test Corporation",
        is_corporation: true,
        character_id: 12345,
        character_name: "Sync Character",
        corporation_id: 67890,
        corporation_name: "Test Corporation",
        corporation_ticker: "CORP",
        alliance_id: null,
        portrait_url: "https://images.evetech.net/corporations/67890/logo",
        is_public: true,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 25,
        bpo_count: 15,
        bpc_count: 10,
        status: "error",
        has_error: true,
        last_sync: "2026-10-14 17:00",
        error_message: "ESI connection timed out",
        sections: [
          {
            section: "blueprints",
            section_name: "Blueprints",
            is_success: false,
            has_token_error: false,
            error_message: "ESI connection timed out",
            last_run_at: "2026-10-14 17:00",
            last_run_finished_at: null,
          },
        ],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.updateOwnerSetting).mockResolvedValue({
      ...mockOwners[0],
      is_public: true,
    });

    // Test Action
    renderPage();

    // Expected Result
    expect(await screen.findByText("Test Character")).toBeInTheDocument();
    expect(screen.getByText("Test Corporation")).toBeInTheDocument();
    expect(screen.getByText("Character")).toBeInTheDocument();
    expect(screen.getByText("Corporation")).toBeInTheDocument();

    // Verify ESI Status badges and sections
    expect(screen.getAllByText("OK").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(screen.getByText("ESI connection timed out")).toBeInTheDocument();
    expect(screen.getAllByText("Blueprints").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Locations")).toBeInTheDocument();

    const charSwitch = screen.getByRole("switch", {
      name: "Toggle public shop for Test Character",
    });
    const corpSwitch = screen.getByRole("switch", {
      name: "Toggle public shop for Test Corporation",
    });

    expect(charSwitch).not.toBeChecked();
    expect(corpSwitch).toBeChecked();

    // Click the switch
    await user.click(charSwitch);

    expect(SettingsCalls.updateOwnerSetting).toHaveBeenCalledWith(
      { ownerId: 1, payload: { is_public: true } },
      expect.any(Object),
    );
  });

  it("should allow toggling public shop by clicking the public row", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 1,
        name: "Test Character",
        is_corporation: false,
        character_id: 12345,
        character_name: "Test Character",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: null,
        is_public: false,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 10,
        bpo_count: 4,
        bpc_count: 6,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.updateOwnerSetting).mockResolvedValue({
      ...mockOwners[0],
      is_public: true,
    });

    // Test Action
    renderPage();
    const publicRow = (await screen.findByText("Public Shop")).closest('[role="button"]')!;
    expect(publicRow).toBeInTheDocument();
    await user.click(publicRow);

    // Expected Result
    expect(SettingsCalls.updateOwnerSetting).toHaveBeenCalledWith(
      { ownerId: 1, payload: { is_public: true } },
      expect.any(Object),
    );
  });

  it("allows switching catalog public type via the ButtonGroup", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 1,
        name: "Test Character",
        is_corporation: false,
        character_id: 12345,
        character_name: "Test Character",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: null,
        is_public: true,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 10,
        bpo_count: 4,
        bpc_count: 6,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.updateOwnerSetting).mockResolvedValue({
      ...mockOwners[0],
      public_type: "bpo",
    });

    // Test Action
    renderPage();
    const bpoBtn = await screen.findByRole("button", { name: "BPO Only" });
    expect(bpoBtn).toBeInTheDocument();
    await user.click(bpoBtn);

    // Expected Result
    expect(SettingsCalls.updateOwnerSetting).toHaveBeenCalledWith(
      { ownerId: 1, payload: { public_type: "bpo" } },
      expect.any(Object),
    );
  });

  it("should trigger update all owners when Update All button is clicked", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 1,
        name: "Test Character",
        is_corporation: false,
        character_id: 12345,
        character_name: "Test Character",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: null,
        is_public: true,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 5,
        bpo_count: 2,
        bpc_count: 3,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.triggerUpdateAllUserOwners).mockResolvedValue({
      success: true,
      message: "Queued updates for 1 owner(s).",
    });

    // Test Action
    renderPage();
    const updateAllBtn = await screen.findByRole("button", { name: /^Update All/i });
    expect(updateAllBtn).toBeInTheDocument();
    await user.click(updateAllBtn);

    // Expected Result
    expect(SettingsCalls.triggerUpdateAllUserOwners).toHaveBeenCalledWith(false);
  });

  it("should trigger single owner update when Update button on card is clicked", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 42,
        name: "Test Pilot 42",
        is_corporation: false,
        character_id: 4242,
        character_name: "Test Pilot 42",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: null,
        is_public: true,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 5,
        bpo_count: 2,
        bpc_count: 3,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.triggerOwnerUpdate).mockResolvedValue({
      success: true,
      message: "Update task queued.",
    });

    // Test Action
    renderPage();
    const updateBtn = await screen.findByRole("button", { name: "Update Owner" });
    expect(updateBtn).toBeInTheDocument();
    await user.click(updateBtn);

    // Expected Result
    expect(SettingsCalls.triggerOwnerUpdate).toHaveBeenCalledWith(42, false);
  });

  it("should open delete modal and call deleteOwner when confirmed", async () => {
    // Test Data
    const user = userEvent.setup();
    mockSettings({ disable_notifications: false });
    const mockOwners = [
      {
        id: 99,
        name: "Delete Me Pilot",
        is_corporation: false,
        character_id: 9999,
        character_name: "Delete Me Pilot",
        corporation_id: 54321,
        corporation_name: "Test Corp",
        corporation_ticker: "TC",
        alliance_id: null,
        portrait_url: null,
        is_public: true,
        public_type: "all",
        selective_bpo_enabled: false,
        notify_order_created_group_ids: [],
        notify_order_status_group_ids: [],
        blueprint_count: 5,
        bpo_count: 2,
        bpc_count: 3,
        status: "ok",
        has_error: false,
        last_sync: "2026-10-14 18:20",
        error_message: null,
        sections: [],
      },
    ];
    vi.mocked(SettingsCalls.loadUserOwners).mockResolvedValue(mockOwners);
    vi.mocked(SettingsCalls.deleteOwner).mockResolvedValue({
      success: true,
      message: "Owner deleted.",
    });

    // Test Action
    renderPage();
    const deleteBtn = await screen.findByRole("button", { name: "Delete Owner" });
    await user.click(deleteBtn);

    const confirmBtn = await screen.findByRole("button", { name: "Confirm Delete" });
    expect(confirmBtn).toBeInTheDocument();
    await user.click(confirmBtn);

    // Expected Result
    expect(SettingsCalls.deleteOwner).toHaveBeenCalledWith(99);
  });
});