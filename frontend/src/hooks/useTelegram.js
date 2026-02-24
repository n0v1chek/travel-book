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
      try {
        tg.ready();
      } catch (e) {
        console.warn('Telegram ready() failed:', e);
      }

      // Полноэкранный режим без сворачивания - обернуто в try-catch
      try {
        if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
      } catch (e) {
        console.warn('disableVerticalSwipes not supported');
      }

      try {
        if (tg.requestFullscreen) tg.requestFullscreen();
      } catch (e) {
        console.warn('requestFullscreen not supported');
      }

      try {
        tg.expand();
      } catch (e) {
        console.warn('expand() failed:', e);
      }

      setWebApp(tg);
      setUser(tg.initDataUnsafe?.user || null);
      setColorScheme(tg.colorScheme || 'light');
      setIsReady(true);

      // Update theme
      try {
        document.documentElement.style.setProperty('--tg-theme-bg-color', tg.themeParams?.bg_color || '#FAFAF9');
        document.documentElement.style.setProperty('--tg-theme-text-color', tg.themeParams?.text_color || '#1A1A2E');
        document.documentElement.style.setProperty('--tg-theme-hint-color', tg.themeParams?.hint_color || '#64748b');
        document.documentElement.style.setProperty('--tg-theme-button-color', tg.themeParams?.button_color || '#2D7A6E');
      } catch (e) {
        console.warn('Theme params update failed:', e);
      }

      // Listen for theme changes
      try {
        tg.onEvent('themeChanged', () => {
          setColorScheme(tg.colorScheme || 'light');
        });
      } catch (e) {
        console.warn('onEvent themeChanged failed:', e);
      }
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
      try {
        webApp.showAlert(message);
      } catch (e) {
        alert(message);
      }
    } else {
      alert(message);
    }
  }, [webApp]);

  const showConfirm = useCallback((message, callback) => {
    // Support both callback and Promise patterns
    if (callback) {
      // Legacy callback pattern
      if (webApp) {
        try {
          webApp.showConfirm(message, callback);
        } catch (e) {
          const result = confirm(message);
          callback(result);
        }
      } else {
        const result = confirm(message);
        callback(result);
      }
    } else {
      // Promise pattern for async/await
      return new Promise((resolve) => {
        if (webApp) {
          try {
            webApp.showConfirm(message, resolve);
          } catch (e) {
            const result = confirm(message);
            resolve(result);
          }
        } else {
          const result = confirm(message);
          resolve(result);
        }
      });
    }
  }, [webApp]);

  const hapticFeedback = useCallback((type = 'light') => {
    // Disabled - no vibration
  }, []);

  const close = useCallback(() => {
    // Send data to restore keyboard on Android
    if (webApp) {
      try {
        webApp.sendData("close");
      } catch (e) {
        console.warn("sendData failed:", e);
      }
    }
    if (webApp) {
      try {
        webApp.close();
      } catch (e) {
        console.warn('close() failed:', e);
      }
    }
  }, [webApp]);

  const openLink = useCallback((url, options = {}) => {
    if (webApp) {
      try {
        webApp.openLink(url, options);
      } catch (e) {
        window.open(url, '_blank');
      }
    } else {
      window.open(url, '_blank');
    }
  }, [webApp]);

  const setMainButton = useCallback((text, onClick, isVisible = true) => {
    if (webApp?.MainButton) {
      try {
        if (isVisible) {
          webApp.MainButton.setText(text);
          webApp.MainButton.onClick(onClick);
          webApp.MainButton.show();
        } else {
          webApp.MainButton.hide();
        }
      } catch (e) {
        console.warn('MainButton operation failed:', e);
      }
    }
  }, [webApp]);

  const hideMainButton = useCallback(() => {
    if (webApp?.MainButton) {
      try {
        webApp.MainButton.hide();
      } catch (e) {
        // Ignore
      }
    }
  }, [webApp]);

  const setBackButton = useCallback((onClick, isVisible = true) => {
    if (webApp?.BackButton) {
      try {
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
      } catch (e) {
        console.warn('BackButton operation failed:', e);
      }
    }
  }, [webApp]);

  const hideBackButton = useCallback(() => {
    if (webApp?.BackButton) {
      try {
        // Remove handler if exists
        if (backButtonCallbackRef.current) {
          webApp.BackButton.offClick(backButtonCallbackRef.current);
          backButtonCallbackRef.current = null;
        }
        webApp.BackButton.hide();
      } catch (e) {
        // Ignore
      }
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
