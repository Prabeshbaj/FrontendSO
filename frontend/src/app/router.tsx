import { createBrowserRouter, Navigate } from 'react-router'
import { LoginCallback } from '@/auth/LoginCallback'
import { RequireAuth } from '@/auth/RequireAuth'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ReviewPage } from '@/pages/review/ReviewPage'
import { ReviewsPage } from '@/pages/reviews/ReviewsPage'
import { UploadPage } from '@/pages/uploads/UploadPage'
import { VendorsPage } from '@/pages/vendors/VendorsPage'
import { AppShell } from '@/theme/components'

export const routes = [
  { path: '/login/callback', element: <LoginCallback /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Navigate to="/reviews" replace /> },
          { path: 'reviews', element: <ReviewsPage /> },
          { path: 'reviews/:reportId', element: <ReviewPage /> },
          { path: 'vendors', element: <VendorsPage /> },
          { path: 'uploads', element: <UploadPage /> },
          { path: '*', element: <PlaceholderPage title="Page not found" text="Check the address and try again." /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
