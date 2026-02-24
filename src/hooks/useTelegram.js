import { useEffect, useState, useCallback, useRef } from 'react';

export const useTelegram = () => {
  const [webApp, setWebApp] = useState(null);
  const [user, setUser] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [colorScheme, setColorScheme] = useState('light');
  const backButtonCallbackRef = useRef(null);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;

    if (tg) {
      tg.ready();
      tg.expand();

      setWebApp(tg);
      setUser(tg.initDataUnsafe?.user || null);
      setColorScheme(tg.colorScheme || 'light');
      setIsReady(true);

      // Update theme
      document.documentElement.style.setProperty('--tg-theme-bg-color', tg.themeParams.bg_color || '#FAFAF9');
      document.documentElement.style.setProperty('--tg-theme-text-color', tg.themeParams.text_color || '#1A1A2E');
      document.documentElement.style.setProperty('--tg-theme-hint-color', tg.themeParams.hint_color || '#64748b');
      document.documentElement.style.setProperty('--tg-theme-button-color', tg.themeParams.button_color || '#2D7A6E');

      // Listen for theme changes
      tg.onEvent('themeChanged', () => {
        setColorScheme(tg.colorScheme || 'light');
      });
    } else {
      // Running outside Telegram (development)
      setIsReady(true);
      setUser({
        id: 123456789,
        first_name: 'Test',
        last_name: 'User',
        username: 'testuser',
      });
    }
  }, []);

  const showAlert = useCallback((message) => {
    if (webApp) {
      webApp.showAlert(message);
    } else {
      alert(message);
    }
  }, [webApp]);

  const showConfirm = useCallback((message, callback) => {
    if (webApp) {
      webApp.showConfirm(message, callback);
    } else {
      const result = confirm(message);
      callback(result);
    }
  }, [webApp]);

  const hapticFeedback = useCallback((type = 'light') => {
    if (webApp?.HapticFeedback) {
      webApp.HapticFeedback.impactOccurred(type);
    }
  }, [webApp]);

  const close = useCallback(() => {
    if (webApp) {
      webApp.close();
    }
  }, [webApp]);

  const openLink = useCallback((url, options = {}) => {
    if (webApp) {
      webApp.openLink(url, options);
    } else {
      window.open(url, '_blank');
    }
  }, [webApp]);

  const setMainButton = useCallback((text, onClick, isVisible = true) => {
    if (webApp?.MainButton) {
      if (isVisible) {
        webApp.MainButton.setText(text);
        webApp.MainButton.onClick(onClick);
        webApp.MainButton.show();
      } else {
        webApp.MainButton.hide();
      }
    }
  }, [webApp]);

  const hideMainButton = useCallback(() => {
    if (webApp?.MainButton) {
      webApp.MainButton.hide();
    }
  }, [webApp]);

  const setBackButton = useCallback((onClick, isVisible = true) => {
    if (webApp?.BackButton) {
      // Remove previous handler if exists
      if (backButtonCallbackRef.current) {
        webApp.BackButton.offClick(backButtonCallbackRef.current);
      }

      if (isVisible && onClick) {
        backButtonCallbackRef.current = onClick;
        webApp.BackButton.onClick(onClick);
        webApp.BackButton.show();
      } else {
        backButtonCallbackRef.current = null;
        webApp.BackButton.hide();
      }
    }
  }, [webApp]);

  const hideBackButton = useCallback(() => {
    if (webApp?.BackButton) {
      // Remove handler if exists
      if (backButtonCallbackRef.current) {
        webApp.BackButton.offClick(backButtonCallbackRef.current);
        backButtonCallbackRef.current = null;
      }
      webApp.BackButton.hide();
    }
  }, [webApp]);

  return {
    webApp,
    user,
    isReady,
    colorScheme,
    showAlert,
    showConfirm,
    hapticFeedback,
    close,
    openLink,
    setMainButton,
    hideMainButton,
    setBackButton,
    hideBackButton,
  };
};

export default useTelegram;
