import { create } from 'zustand';

interface UiStoreState {
  /** Off-canvas sidebar open/closed — only meaningful below the `lg` breakpoint; the sidebar is always visible on lg+ regardless of this flag. */
  sidebarOpen: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
}

/**
 * Shared mobile-sidebar toggle state. Sidebar/AdminSidebar and
 * TopBar/AdminTopBar are siblings under their respective (server-component)
 * layout.tsx, so a hamburger button in the top bar needs some way to reach
 * the sidebar it doesn't render — a tiny store is simpler here than lifting
 * state through the server layout.
 */
export const useUiStore = create<UiStoreState>((set) => ({
  sidebarOpen: false,
  openSidebar: () => set({ sidebarOpen: true }),
  closeSidebar: () => set({ sidebarOpen: false }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
