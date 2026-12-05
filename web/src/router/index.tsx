import { createBrowserRouter } from 'react-router-dom'
import Placeholder from '@/views/Placeholder'
import AddressBookPage from '@/views/addresses/AddressBookPage'
import LoginPage from '@/views/auth/LoginPage'
import RegisterPage from '@/views/auth/RegisterPage'
import CampaignPage from '@/views/campaign/CampaignPage'
import CatalogPage from '@/views/catalog/CatalogPage'
import ProductDetailPage from '@/views/catalog/ProductDetailPage'
import ProductsRedirect from '@/views/catalog/ProductsRedirect'
import AnnouncementDetailPage from '@/views/content/AnnouncementDetailPage'
import AnnouncementListPage from '@/views/content/AnnouncementListPage'
import EventDetailPage from '@/views/content/EventDetailPage'
import EventListPage from '@/views/content/EventListPage'
import HomePage from '@/views/home/HomePage'
import ItemLibraryPage from '@/views/items/ItemLibraryPage'
import OrderDetailPage from '@/views/orders/OrderDetailPage'
import OrderListPage from '@/views/orders/OrderListPage'
import SettingsPage from '@/views/settings/SettingsPage'
import FulfillmentListPage from '@/views/trade/FulfillmentListPage'
import RefundDetailPage from '@/views/trade/RefundDetailPage'
import { AppShell } from '@/components/layout/AppShell'
import RequireAuth from './RequireAuth'

export const router = createBrowserRouter([
  { path: '/', element: <AppShell layout="full-bleed"><HomePage /></AppShell> },
  { path: '/virtual', element: <AppShell><CatalogPage kind="VIRTUAL" /></AppShell> },
  { path: '/merch', element: <AppShell><CatalogPage kind="PHYSICAL" /></AppShell> },
  { path: '/products', element: <AppShell><ProductsRedirect /></AppShell> },
  {
    path: '/products/:productId',
    element: (
      <AppShell>
        <ProductDetailPage />
      </AppShell>
    ),
  },
  { path: '/campaigns/:campaignId', element: <CampaignPage /> },
  {
    path: '/orders',
    element: (
      <RequireAuth>
        <AppShell>
          <OrderListPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/orders/:orderNo',
    element: (
      <RequireAuth>
        <AppShell>
          <OrderDetailPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/items',
    element: (
      <RequireAuth>
        <AppShell>
          <ItemLibraryPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/fulfillments',
    element: (
      <RequireAuth>
        <AppShell>
          <FulfillmentListPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/refunds/:refundNo',
    element: (
      <RequireAuth>
        <AppShell>
          <RefundDetailPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/announcements',
    element: (
      <AppShell>
        <AnnouncementListPage />
      </AppShell>
    ),
  },
  {
    path: '/announcements/:announcementId',
    element: (
      <AppShell>
        <AnnouncementDetailPage />
      </AppShell>
    ),
  },
  {
    path: '/events',
    element: (
      <AppShell>
        <EventListPage />
      </AppShell>
    ),
  },
  {
    path: '/events/:eventId',
    element: (
      <AppShell>
        <EventDetailPage />
      </AppShell>
    ),
  },
  { path: '/login', element: <AppShell><LoginPage /></AppShell> },
  { path: '/register', element: <AppShell><RegisterPage /></AppShell> },
  {
    path: '/addresses',
    element: (
      <RequireAuth>
        <AppShell>
          <AddressBookPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/settings',
    element: (
      <RequireAuth>
        <AppShell>
          <SettingsPage />
        </AppShell>
      </RequireAuth>
    ),
  },
  {
    path: '/admin',
    element: (
      <RequireAuth>
        <Placeholder title="运营后台" note="商品、配额、发货、退款审核" />
      </RequireAuth>
    ),
  },
])
