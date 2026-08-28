import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AppShell } from './layout/app-shell';
import { NotFoundPage } from './layout/not-found-page';
import { RequireAuth } from './features/auth/require-auth';
import { LoginPage } from './features/auth/login-page';
import { SettingsPage } from './features/settings/settings-page';
import { DashboardPage } from './features/dashboard/dashboard-page';
import { OrderListPage } from './features/orders/list/order-list-page';
import { OrderDetailPage } from './features/orders/detail/order-detail-page';
import { NewOrderPage } from './features/orders/create/new-order-page';

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'orders', element: <OrderListPage /> },
          { path: 'orders/new', element: <NewOrderPage /> },
          { path: 'orders/:number', element: <OrderDetailPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
