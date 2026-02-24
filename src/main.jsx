import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/index.css';

// Debug logging
console.log('[Travel Book] Starting app...');
console.log('[Travel Book] Telegram WebApp:', window.Telegram?.WebApp);
console.log('[Travel Book] initData:', window.Telegram?.WebApp?.initData ? 'present' : 'empty');

// Error boundary component
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Travel Book] Error caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', textAlign: 'center' }}>
          <h1>Ошибка загрузки</h1>
          <p style={{ color: 'red' }}>{this.state.error?.message}</p>
          <button onClick={() => window.location.reload()}>Перезагрузить</button>
        </div>
      );
    }
    return this.props.children;
  }
}

try {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter basename="/travelbot">
          <App />
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
  console.log('[Travel Book] App rendered successfully');
} catch (error) {
  console.error('[Travel Book] Failed to render app:', error);
  document.getElementById('root').innerHTML = `
    <div style="padding: 20px; text-align: center;">
      <h1>Ошибка запуска</h1>
      <p style="color: red;">${error.message}</p>
    </div>
  `;
}
