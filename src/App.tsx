import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { AuthProvider } from '@/contexts/AuthContext'
import { CompanyProvider } from '@/contexts/CompanyContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { AcceptInvitePage } from '@/pages/AcceptInvitePage'
import { ConfigMissingPage } from '@/pages/ConfigMissingPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { SignupPage } from '@/pages/auth/SignupPage'
import { CreateCompanyPage } from '@/pages/onboarding/CreateCompanyPage'
import { AuditPage } from '@/pages/settings/AuditPage'
import { CompanySettingsPage } from '@/pages/settings/CompanySettingsPage'
import { PlanPage } from '@/pages/settings/PlanPage'
import { ProfilePage } from '@/pages/settings/ProfilePage'
import { SettingsLayout } from '@/pages/settings/SettingsLayout'
import { TeamPage } from '@/pages/settings/TeamPage'
import { GuestOnly, RequireAuth, RequireCompany, RequirePermission, RequirePlatformAdmin } from '@/routes/guards'
import { AdminPage } from '@/pages/admin/AdminPage'
import { ContactPage } from '@/pages/crm/ContactPage'
import { CrmPage } from '@/pages/crm/CrmPage'
import { FinancePage } from '@/pages/finance/FinancePage'
import { ReportsPage } from '@/pages/reports/ReportsPage'
import { TasksPage } from '@/pages/tasks/TasksPage'

export default function App() {
  if (!isSupabaseConfigured) return <ConfigMissingPage />

  return (
    <AuthProvider>
      <CompanyProvider>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/entrar" element={<LoginPage />} />
            <Route path="/cadastro" element={<SignupPage />} />
            <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
          </Route>
          <Route path="/redefinir-senha" element={<ResetPasswordPage />} />

          <Route element={<RequireAuth />}>
            <Route path="/convite/:token" element={<AcceptInvitePage />} />
            <Route path="/empresa/nova" element={<CreateCompanyPage />} />
            <Route element={<RequirePlatformAdmin />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>

            <Route element={<RequireCompany />}>
              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="financeiro" element={<RequirePermission permission="finance.view"><FinancePage /></RequirePermission>} />
                <Route path="clientes" element={<RequirePermission permission="crm.view"><CrmPage /></RequirePermission>} />
                <Route path="clientes/:id" element={<RequirePermission permission="crm.view"><ContactPage /></RequirePermission>} />
                <Route path="tarefas" element={<RequirePermission permission="tasks.view"><TasksPage /></RequirePermission>} />
                <Route path="relatorios" element={<RequirePermission permission="reports.view"><ReportsPage /></RequirePermission>} />
                <Route path="configuracoes" element={<SettingsLayout />}>
                  <Route index element={<Navigate to="perfil" replace />} />
                  <Route path="empresa" element={<CompanySettingsPage />} />
                  <Route path="equipe" element={<RequirePermission permission="members.view"><TeamPage /></RequirePermission>} />
                  <Route path="plano" element={<RequirePermission permission="billing.view"><PlanPage /></RequirePermission>} />
                  <Route path="atividades" element={<RequirePermission permission="audit.view"><AuditPage /></RequirePermission>} />
                  <Route path="perfil" element={<ProfilePage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </CompanyProvider>
    </AuthProvider>
  )
}
