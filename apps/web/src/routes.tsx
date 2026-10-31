import { Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { DepartmentLayout } from "@/layouts/DepartmentLayout";
import { ItLayout } from "@/layouts/ItLayout";
import { RequireDepartment } from "@/features/auth/components/RequireDepartment";
import { LoginPage } from "@/features/auth/LoginPage";
import { ForgotPasswordPage } from "@/features/auth/ForgotPasswordPage";
import { SetPasswordPage } from "@/features/auth/SetPasswordPage";
import { AccountSecurityPage } from "@/features/auth/AccountSecurityPage";
import { OverviewPage } from "@/features/compliance/OverviewPage";
import { RenewalsPage } from "@/features/compliance/RenewalsPage";
import { CalendarPage } from "@/features/calendar/CalendarPage";
import { AllCertificatesPage } from "@/features/compliance/AllCertificatesPage";
import { ReminderLogPage } from "@/features/reminders/ReminderLogPage";
import { EmployeesPage } from "@/features/employees/EmployeesPage";
import { EmployeeProfilePage } from "@/features/employees/EmployeeProfilePage";
import { WorkPassesPage } from "@/features/employees/WorkPassesPage";
import { PassportsPage } from "@/features/employees/PassportsPage";
import { EmployeeCertsPage } from "@/features/employee-certificates/EmployeeCertsPage";
import { CompanyCertsPage } from "@/features/company-certificates/CompanyCertsPage";
import { CertTypesPage } from "@/features/certification-types/CertTypesPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { EquipmentPage } from "@/features/equipment/EquipmentPage";
import { ProcurementPage } from "@/features/procurement/ProcurementPage";
import { CATEGORIES, type ProcurementCategory } from "@/features/procurement/api";
import { ItOverviewPage } from "@/features/it/ItOverviewPage";
import { UsersPage } from "@/features/users/UsersPage";
import { AuditLogPage } from "@/features/audit/AuditLogPage";

const HR_TABS = [
  { to: "/hr/employees", label: "Employees" },
  { to: "/hr/office-staff-work-passes", label: "Office staff work passes" },
  { to: "/hr/worker-work-passes", label: "Worker work passes" },
  { to: "/hr/passports", label: "Passports" },
  { to: "/hr/office-staff-certificates", label: "Office staff certificates" },
  { to: "/hr/worker-certificates", label: "Worker certificates" },
  { to: "/hr/renewals", label: "Renewals" },
];

const ADMINISTRATIVE_TABS = [
  { to: "/administrative/all-certificates", label: "All certificates" },
  { to: "/administrative/company-certificates", label: "Company certificates" },
  { to: "/administrative/certification-types", label: "Certification types" },
  { to: "/administrative/projects", label: "Projects & sites" },
  { to: "/administrative/equipment", label: "Equipment / Machine" },
  { to: "/administrative/renewals", label: "Renewals" },
];

const PROCUREMENT_CATEGORIES = Object.keys(CATEGORIES) as ProcurementCategory[];

const PROCUREMENT_TABS = PROCUREMENT_CATEGORIES.map((c) => ({
  to: `/procurement/${c}`,
  label: CATEGORIES[c].label,
}));

// Old URLs, kept so bookmarks still work
const LEGACY_REDIRECTS: Record<string, string> = {
  "/employees": "/hr/employees",
  "/office-staff-certificates": "/hr/office-staff-certificates",
  "/worker-certificates": "/hr/worker-certificates",
  "/company-certificates": "/administrative/company-certificates",
  "/certification-types": "/administrative/certification-types",
  "/users": "/it/users",
  "/administrative/machines": "/administrative/equipment",
  "/renewals": "/hr/renewals",
  "/hr/work-passes": "/hr/worker-work-passes",
};

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/it/login" element={<LoginPage portal="it" />} />
      {/* Emailed links and "forgot password": no session needed */}
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<SetPasswordPage mode="reset" />} />
      <Route path="/accept-invite" element={<SetPasswordPage mode="invite" />} />

      <Route element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/reminders" element={<ReminderLogPage />} />
        <Route path="/account" element={<AccountSecurityPage />} />

        <Route
          path="/hr"
          element={
            <RequireDepartment department="hr">
              <DepartmentLayout
                title="Human Resource"
                description="Employees, work passes, passports and employee certifications."
                tabs={HR_TABS}
              />
            </RequireDepartment>
          }
        >
          <Route index element={<Navigate to="employees" replace />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="employees/:id" element={<EmployeeProfilePage />} />
          <Route
            path="office-staff-work-passes"
            element={
              <WorkPassesPage
                key="office_staff"
                employeeType="office_staff"
                title="Office staff work passes"
              />
            }
          />
          <Route
            path="worker-work-passes"
            element={
              <WorkPassesPage key="worker" employeeType="worker" title="Worker work passes" />
            }
          />
          <Route path="passports" element={<PassportsPage />} />
          <Route path="renewals" element={<RenewalsPage key="hr" department="hr" />} />
          <Route
            path="office-staff-certificates"
            element={
              <EmployeeCertsPage
                key="office_staff"
                employeeType="office_staff"
                title="Office staff certificates"
              />
            }
          />
          <Route
            path="worker-certificates"
            element={
              <EmployeeCertsPage key="worker" employeeType="worker" title="Worker certificates" />
            }
          />
        </Route>

        <Route
          path="/administrative"
          element={
            <RequireDepartment department="administrative">
              <DepartmentLayout
                title="Administrative"
                description="Company-wide certificates, the certification catalog, projects and equipment / machines."
                tabs={ADMINISTRATIVE_TABS}
              />
            </RequireDepartment>
          }
        >
          <Route index element={<Navigate to="all-certificates" replace />} />
          <Route path="all-certificates" element={<AllCertificatesPage />} />
          <Route path="company-certificates" element={<CompanyCertsPage />} />
          <Route path="certification-types" element={<CertTypesPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route
            path="renewals"
            element={<RenewalsPage key="administrative" department="administrative" />}
          />
        </Route>

        <Route
          path="/procurement"
          element={
            <RequireDepartment department="procurement">
              <DepartmentLayout
                title="Procurement"
                description="Material and service purchases by trade, from request to delivery."
                tabs={PROCUREMENT_TABS}
              />
            </RequireDepartment>
          }
        >
          <Route index element={<Navigate to="architectural" replace />} />
          {PROCUREMENT_CATEGORIES.map((c) => (
            <Route key={c} path={c} element={<ProcurementPage category={c} />} />
          ))}
        </Route>
      </Route>

      <Route path="/it" element={<ItLayout />}>
        <Route index element={<ItOverviewPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="audit-log" element={<AuditLogPage />} />
        <Route path="account" element={<AccountSecurityPage />} />
      </Route>

      {Object.entries(LEGACY_REDIRECTS).map(([from, to]) => (
        <Route key={from} path={from} element={<Navigate to={to} replace />} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
