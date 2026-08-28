import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AppShell } from './layout/app-shell';
import { RequireAuth } from './features/auth/require-auth';
import { Spinner } from './components/ui/spinner';

// Every page is a separate chunk: a single entry bundle shipped Recharts — which only
// the dashboard uses — to the login screen and every other route.
const LoginPage = lazy(() => import('./features/auth/login-page').then((m) => ({ default: m.LoginPage })));
const SharePage = lazy(() =>
  import('./features/orders/share/share-order-page').then((m) => ({ default: m.SharePage })),
);
const DashboardPage = lazy(() =>
  import('./features/dashboard/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const OrderListPage = lazy(() =>
  import('./features/orders/list/order-list-page').then((m) => ({ default: m.OrderListPage })),
);
const NewOrderPage = lazy(() =>
  import('./features/orders/create/new-order-page').then((m) => ({ default: m.NewOrderPage })),
);
const OrderDetailPage = lazy(() =>
  import('./features/orders/detail/order-detail-page').then((m) => ({ default: m.OrderDetailPage })),
);
const SettingsPage = lazy(() =>
  import('./features/settings/settings-page').then((m) => ({ default: m.SettingsPage })),
);
const NotFoundPage = lazy(() => import('./layout/not-found-page').then((m) => ({ default: m.NotFoundPage })));

function withSuspense(element: ReactNode): ReactNode {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-24">
          <Spinner size="lg" />
        </div>
      }
    >
      {element}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  { path: '/login', element: withSuspense(<LoginPage />) },
  // Public read-only view of a shared order — deliberately outside RequireAuth and AppShell.
  { path: '/share/:token', element: withSuspense(<SharePage />) },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'dashboard', element: withSuspense(<DashboardPage />) },
          { path: 'orders', element: withSuspense(<OrderListPage />) },
          { path: 'orders/new', element: withSuspense(<NewOrderPage />) },
          { path: 'orders/:number', element: withSuspense(<OrderDetailPage />) },
          { path: 'settings', element: withSuspense(<SettingsPage />) },
          { path: '*', element: withSuspense(<NotFoundPage />) },
        ],
      },
    ],
  },
]);
