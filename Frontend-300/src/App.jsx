import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SnackbarProvider } from './components/Snackbar';
import Layout from './components/Layout/Layout';
import ProtectedRoute from './components/Layout/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import Errors from './pages/Errors';
import Clients from './pages/Clients';
import Settings from './pages/Settings';
import Master from './pages/Master';
import Seller from './pages/Seller';
import Configure from './pages/Configure';
import LogFile from './pages/LogFile';

function App() {
  return (
    <SnackbarProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          
          {/* Main Application Routes guarded by Layout and ProtectedRoute */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="invoices" element={<Invoices initialDocumentType="invoice" />} />
              <Route path="creditnote" element={<Invoices initialDocumentType="creditNote" />} />
               <Route path="purchase" element={<Invoices initialDocumentType="purchase" />} />
              <Route path="ap-creditnote" element={<Invoices initialDocumentType="apCreditNote" />} />
              <Route path="errors" element={<Errors />} />
             <Route path="settings" element={<Settings />} />
             <Route path="configure" element={<Configure />}>
                <Route index element={<Navigate to="master" replace />} />
                <Route path="master" element={<Master />} />
                <Route path="seller" element={<Seller />} />
                <Route path="buyer" element={<Clients />} />
              </Route>
              <Route path="logs" element={<LogFile />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </SnackbarProvider>
  );
}

export default App;
