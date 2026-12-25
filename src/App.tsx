/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { HelpdeskProvider } from './context/HelpdeskContext';
import AdminLogin from './views/AdminLogin';
import AdminDashboard from './views/AdminDashboard';
import ClientDemo from './views/ClientDemo';
import WidgetEmbed from './views/WidgetEmbed';
import ManagedPlans from './views/ManagedPlans';
import AgentMessengerPage from './views/AgentMessengerPage';
import TosSignPage from './views/TosSignPage';
import OfflineIndicator from './components/OfflineIndicator';

export default function App() {
  return (
    <HelpdeskProvider>
      <OfflineIndicator />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<ClientDemo />} />
          <Route path="/plans" element={<ManagedPlans />} />
          <Route path="/widget-embed" element={<WidgetEmbed />} />
          <Route path="/tos" element={<TosSignPage />} />
          <Route path="/tos/:token" element={<TosSignPage />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/messenger" element={<AgentMessengerPage />} />
        </Routes>
      </BrowserRouter>
    </HelpdeskProvider>
  );
}

