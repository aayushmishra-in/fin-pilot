import { Activity, ArrowLeftRight, CalendarDays, ClipboardCheck, LayoutDashboard, LogOut, Menu, MessageCircle, ReceiptText, Settings2, Tags, UsersRound, WalletCards, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useNavigate, useParams } from "react-router-dom";

import { Badge } from "../../components/ui/badge";
import { BrandLockup } from "../../components/brand/brand-lockup";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { ErrorMessage, LoadingState } from "../../components/ui/feedback";
import { Select } from "../../components/ui/select";
import { useAuth } from "../../app/auth-context";
import { useCurrentUser } from "../auth/hooks";
import { CompanyProvider, useRole } from "./company-context";
import { CurrencyBanner } from "./currency-banner";
import type { CompanyMembership } from "./api";
import { useCompanies } from "./hooks";

const workspaceLinks = [
  { path: "dashboard", label: "Overview", icon: LayoutDashboard },
  { path: "transactions", label: "Transactions", icon: ArrowLeftRight },
  { path: "budgets", label: "Budgets", icon: WalletCards },
  { path: "categories", label: "Categories", icon: Tags },
  { path: "review", label: "Review queue", icon: ClipboardCheck },
  { path: "chat", label: "Ask FinPilot", icon: MessageCircle },
  { path: "anomalies", label: "Spending anomalies", icon: Activity },
  { path: "digests", label: "Weekly digests", icon: CalendarDays },
  { path: "invoices", label: "Invoices", icon: ReceiptText },
  { path: "settings", label: "Company settings", icon: Settings2 },
];
const membersLink = { path: "members", label: "Members", icon: UsersRound };

function CompanyNavigation({ companyId, className, onNavigate }: {
  companyId: string;
  className: string;
  onNavigate?: () => void;
}) {
  const { canManageMembers } = useRole();
  const links = canManageMembers ? [...workspaceLinks, membersLink] : workspaceLinks;

  return (
    <nav aria-label="Company navigation" className={className}>
      {links.map(({ path, label, icon: Icon }) => (
        <NavLink
          className={({ isActive }) =>
            `flex min-h-11 items-center gap-3 rounded-sm px-3.5 py-1 text-sm font-semibold transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-dark-accent ${
              isActive
                ? "bg-dark-surface text-dark-text"
                : "text-dark-text-muted hover:bg-dark-surface hover:text-dark-text"
            }`
          }
          key={path}
          onClick={onNavigate}
          to={`/c/${companyId}/${path}`}
        >
          {({ isActive }) => (
            <>
              <span aria-hidden="true" className={`size-[7px] shrink-0 rounded-pill ${isActive ? "bg-dark-accent" : "bg-transparent"}`} />
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function CompanyWorkspace({
  company,
  email,
}: {
  company: CompanyMembership;
  email: string;
}) {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { role, roleLabel, roleDescription } = useRole();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  return (
    <div className="min-h-screen bg-background">
      <aside
        aria-label="Workspace sidebar"
        className="fixed inset-y-0 left-0 z-20 hidden w-58 flex-col overflow-y-auto overscroll-y-contain border-r border-dark-border bg-dark-bg px-4 py-5 text-dark-text scheme-dark *:shrink-0 lg:flex"
        tabIndex={0}
      >
        <Link className="flex items-center px-2 text-dark-text" to={`/c/${company.company_id}/dashboard`}>
          <BrandLockup dark wordmarkClassName="text-lg" />
        </Link>

        <div className="mt-9 px-2">
          <p className="fp-label fp-label--dark-muted">
            Workspace
          </p>
          <p className="mt-2 truncate text-sm font-semibold text-dark-text" title={company.name}>
            {company.name}
          </p>
        </div>

        <CompanyNavigation className="mt-5 space-y-1" companyId={company.company_id} />

        <div className="mt-auto rounded-lg bg-dark-surface p-4">
          <p className="text-xs font-semibold text-dark-text">Your access</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge className="border border-dark-border bg-dark-bg text-dark-accent" variant={role === "viewer" ? "neutral" : "info"}>{roleLabel}</Badge>
          </div>
          <p className="mt-2 text-xs leading-5 text-dark-text-muted">{roleDescription}</p>
        </div>
      </aside>

      <div className="lg:pl-58">
        <header
          className="sticky top-0 z-10 border-b border-line bg-card px-4 py-3 sm:px-7 lg:px-9"
          onKeyDown={(event) => {
            if (menuOpen && event.key === "Escape") {
              event.preventDefault();
              closeMenu();
            }
          }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-40 flex-1 items-center gap-3 sm:min-w-0 lg:max-w-xl">
              <BrandLockup className="text-pine lg:hidden" wordmarkClassName="text-sm" />
              <label className="sr-only" htmlFor="company-switcher">
                Switch company
              </label>
              <Select
                className="min-w-0 max-w-full border-transparent bg-surface-raised font-semibold sm:max-w-sm"
                id="company-switcher"
                onChange={(event) => {
                  setMenuOpen(false);
                  navigate(`/c/${event.currentTarget.value}/dashboard`);
                }}
                value={company.company_id}
              >
                <option value={company.company_id}>{company.name}</option>
                <CompanyOptions activeCompanyId={company.company_id} />
              </Select>
            </div>

            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <Badge className="lg:hidden" variant={role === "viewer" ? "neutral" : "info"}>
                {roleLabel}
              </Badge>
              <span className="hidden max-w-48 truncate text-sm text-muted sm:block">{email}</span>
              <Button
                aria-label="Sign out"
                onClick={signOut}
                size="icon"
                title="Sign out"
                variant="quiet"
              >
                <LogOut aria-hidden="true" className="size-4" />
              </Button>
              <Button
                aria-controls={menuId}
                aria-expanded={menuOpen}
                aria-label="Workspace menu"
                className="lg:hidden"
                onClick={() => setMenuOpen((open) => !open)}
                ref={menuButton}
                size="icon"
                title="Workspace menu"
                type="button"
                variant="quiet"
              >
                {menuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
              </Button>
            </div>
          </div>
          <div className="lg:hidden" hidden={!menuOpen} id={menuId}>
            <CompanyNavigation
              className="mt-3 grid max-h-[55dvh] gap-1 overflow-y-auto overscroll-y-contain rounded-lg bg-dark-bg p-2 scheme-dark sm:grid-cols-2"
              companyId={company.company_id}
              onNavigate={closeMenu}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          <CurrencyBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function CompanyOptions({ activeCompanyId }: { activeCompanyId: string }) {
  const companies = useCompanies();
  if (!companies.data) return null;
  return (
    <>
      {companies.data
        .filter((company) => company.company_id !== activeCompanyId)
        .map((company) => (
          <option key={company.company_id} value={company.company_id}>
            {company.name}
          </option>
        ))}
    </>
  );
}

export function CompanyLayout() {
  const { companyId } = useParams();
  const { isAuthenticated } = useAuth();
  const companies = useCompanies(isAuthenticated);
  const user = useCurrentUser(isAuthenticated);

  if (companies.isPending || user.isPending) {
    return <LoadingState label="Opening your company workspace" />;
  }
  if (companies.isError || user.isError) {
    const retry = () => {
      void companies.refetch();
      void user.refetch();
    };
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <Card className="space-y-4 p-6">
          <ErrorMessage>
            {companies.error instanceof Error
              ? companies.error.message
              : user.error instanceof Error
                ? user.error.message
                : "Your company workspace could not load."}
          </ErrorMessage>
          <Button onClick={retry} variant="secondary">Try again</Button>
        </Card>
      </main>
    );
  }

  const company = companies.data.find((item) => item.company_id === companyId);
  if (!company) return <Navigate to="/companies" replace />;

  return (
    <CompanyProvider company={company}>
      <CompanyWorkspace company={company} email={user.data.email} />
    </CompanyProvider>
  );
}
