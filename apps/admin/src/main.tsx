import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Navigate, Route, Routes } from "react-router";
import { QueryCache, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@certiva/ui/api";
import { Button } from "@certiva/ui/button";
import { meKey, useMe } from "./api";
import { AuditPage } from "./AuditPage";
import { LoginPage } from "./LoginPage";
import { TenantPage } from "./TenantPage";
import { TenantsPage } from "./TenantsPage";
import "./index.css";

// A 401 means the session ended: back to sign-in
const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) queryClient.setQueryData(meKey, null);
    },
  }),
  defaultOptions: { queries: { retry: (count, err) => !(err instanceof ApiError) && count < 2 } },
});

const navClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-semibold ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`;

function App() {
  const client = useQueryClient();
  const me = useMe();
  if (me.isPending) return null;
  if (!me.data) return <LoginPage />;

  async function signOut() {
    await api("/auth/logout", { method: "POST" });
    client.clear();
    client.setQueryData(meKey, null);
  }

  return (
    <>
      <header className="flex items-center gap-6 border-b border-border px-8 py-4">
        <span className="font-display text-lg font-bold">
          Certiva <span className="text-primary">admin</span>
        </span>
        <NavLink to="/" end className={navClass}>
          Tenants
        </NavLink>
        <NavLink to="/audit-log" className={navClass}>
          Audit log
        </NavLink>
        <span className="ml-auto text-sm text-muted-foreground">{me.data.email}</span>
        <Button variant="outline" size="sm" onClick={signOut}>
          Sign out
        </Button>
      </header>
      <main className="flex-1 px-8 py-6">
        <Routes>
          <Route index element={<TenantsPage />} />
          <Route path="/tenants/:id" element={<TenantPage />} />
          <Route path="/audit-log" element={<AuditPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);
