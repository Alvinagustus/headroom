"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

interface WorkspaceContextValue {
  submitIntent: (intent: string, opts?: { preserveContext?: boolean }) => void;
  openEditDrawer: () => void;
  bannerMounted: boolean;
  setBannerMounted: (mounted: boolean) => void;
  isMobile: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  submitIntent,
  openEditDrawer,
  children,
}: {
  submitIntent: (intent: string, opts?: { preserveContext?: boolean }) => void;
  openEditDrawer: () => void;
  children: React.ReactNode;
}) {
  const [bannerMounted, setBannerMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        submitIntent,
        openEditDrawer,
        bannerMounted,
        setBannerMounted,
        isMobile,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    return {
      submitIntent: () => {},
      openEditDrawer: () => {},
      bannerMounted: false,
      setBannerMounted: () => {},
      isMobile: false,
    };
  }
  return ctx;
}
