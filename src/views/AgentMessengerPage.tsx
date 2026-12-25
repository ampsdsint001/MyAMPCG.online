import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHelpdesk } from '../context/HelpdeskContext';
import FloatingAgentMessenger from '../components/FloatingAgentMessenger';

export default function AgentMessengerPage() {
  const { authToken, authReady } = useHelpdesk();
  const navigate = useNavigate();

  useEffect(() => {
    if (authReady && !authToken) {
      navigate('/admin/login');
    }
  }, [authReady, authToken, navigate]);

  if (!authReady || !authToken) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-200 flex items-center justify-center text-sm font-medium">
        Checking session…
      </div>
    );
  }

  return <FloatingAgentMessenger fullPageMode defaultOpen />;
}
