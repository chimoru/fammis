import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './auth/authContext.ts'
import { hasStoredAdultLogin, isAdultEmail } from './auth/storedLogin.ts'
import ParentLayout from './components/ParentLayout.tsx'
import ParentSkeleton from './components/ParentSkeleton.tsx'
import { AuthScreen, Button, ErrorText, FullScreenLoader } from './components/ui.tsx'
import { useMe } from './data/members.ts'
import { errorMessage } from './lib/errors.ts'
import { signOut } from './lib/supabase.ts'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.tsx'
import LoginPage from './pages/auth/LoginPage.tsx'
import SetPasswordPage from './pages/auth/SetPasswordPage.tsx'
import CreateHouseholdPage from './pages/CreateHouseholdPage.tsx'
import HomePage from './pages/HomePage.tsx'
import InstallPage from './pages/InstallPage.tsx'
import KidDeviceScreen from './pages/kid/KidDeviceScreen.tsx'
import KidHomePage from './pages/kid/KidHomePage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import WeekPlanPage from './pages/plan/WeekPlanPage.tsx'
import ImportPage from './pages/recipes/ImportPage.tsx'
import RecipeFormPage from './pages/recipes/RecipeFormPage.tsx'
import RecipeLibraryPage from './pages/recipes/RecipeLibraryPage.tsx'
import RecipePage from './pages/recipes/RecipePage.tsx'
import FamilyPage from './pages/settings/FamilyPage.tsx'
import KidDevicesPage from './pages/settings/KidDevicesPage.tsx'
import ShoppingListPage from './pages/shopping/ShoppingListPage.tsx'
import ShoppingListsPage from './pages/shopping/ShoppingListsPage.tsx'
import PantryPage from './pages/settings/PantryPage.tsx'
import SettingsPage from './pages/settings/SettingsPage.tsx'
import ChildTasksPage from './pages/tasks/ChildTasksPage.tsx'
import ManageTasksPage from './pages/tasks/ManageTasksPage.tsx'
import TaskFormPage from './pages/tasks/TaskFormPage.tsx'
import TasksOverviewPage from './pages/tasks/TasksOverviewPage.tsx'

export default function App() {
  const { session, loading, mustSetPassword, kidDevice, adultLogin } = useAuth()

  if (loading) return !mustSetPassword && hasStoredAdultLogin() ? <ParentSkeleton /> : <FullScreenLoader />

  // Kids' device with nobody signed in: profile picker / automatic sign-in.
  if (!session && kidDevice && !adultLogin) return <KidDeviceScreen />

  if (!session) {
    return (
      <Routes>
        <Route path="/glomt-losenord" element={<ForgotPasswordPage />} />
        <Route path="/installera" element={<InstallPage />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    )
  }

  // After an invite or password-reset link, the user must choose a password first.
  if (mustSetPassword) return <SetPasswordPage />

  return <SignedInApp />
}

function SignedInApp() {
  const { session } = useAuth()
  const { data: me, isLoading, error, refetch } = useMe()

  if (isLoading) return isAdultEmail(session?.user.email) ? <ParentSkeleton /> : <FullScreenLoader />

  // Only when there is nothing to show: a failed background refresh (a short network
  // drop) must not replace the page with an error screen.
  if (error && me === undefined) {
    return (
      <AuthScreen title="Något gick fel">
        <ErrorText>{errorMessage(error)}</ErrorText>
        <Button onClick={() => refetch()}>Försök igen</Button>
        <Button variant="secondary" onClick={() => signOut()}>
          Logga ut
        </Button>
      </AuthScreen>
    )
  }

  // Signed in but not part of a household yet: first-time setup.
  if (!me) return <CreateHouseholdPage />

  if (me.role === 'child') return <KidHomePage me={me} />

  return (
    <Routes>
      <Route element={<ParentLayout />}>
        <Route index element={<HomePage />} />
        <Route path="recept" element={<RecipeLibraryPage />} />
        <Route path="recept/ny" element={<RecipeFormPage />} />
        <Route path="recept/importera" element={<ImportPage />} />
        <Route path="recept/:id" element={<RecipePage />} />
        <Route path="recept/:id/redigera" element={<RecipeFormPage />} />
        <Route path="veckoplan" element={<WeekPlanPage />} />
        <Route path="inkop" element={<ShoppingListsPage />} />
        <Route path="inkop/:id" element={<ShoppingListPage />} />
        <Route path="uppgifter" element={<TasksOverviewPage />} />
        <Route path="uppgifter/hantera" element={<ManageTasksPage />} />
        <Route path="uppgifter/ny" element={<TaskFormPage />} />
        <Route path="uppgifter/:taskId/redigera" element={<TaskFormPage />} />
        <Route path="uppgifter/barn/:memberId" element={<ChildTasksPage />} />
        <Route path="installningar" element={<SettingsPage />} />
        <Route path="installningar/familj" element={<FamilyPage />} />
        <Route path="installningar/basvaror" element={<PantryPage />} />
        <Route path="installningar/barnens-enhet" element={<KidDevicesPage />} />
        <Route path="installera" element={<InstallPage />} />
        {/* Old links from the login flow land on the start page. */}
        <Route path="glomt-losenord" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
