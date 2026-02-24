import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Определяем уровень вложенности страницы
const getPageLevel = (pathname) => {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/country/')) return 1;
  if (pathname.startsWith('/city/')) return 2;
  if (pathname.startsWith('/place/')) return 3;
  if (pathname.startsWith('/admin')) return 1;
  // Остальные страницы на уровне 1
  return 1;
};

const useNavigationDirection = () => {
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const [direction, setDirection] = useState('forward');

  useEffect(() => {
    const prevPath = prevPathRef.current;
    const currentPath = location.pathname;

    if (prevPath !== currentPath) {
      const prevLevel = getPageLevel(prevPath);
      const currentLevel = getPageLevel(currentPath);

      // Определяем направление
      if (currentLevel > prevLevel) {
        setDirection('forward');
      } else if (currentLevel < prevLevel) {
        setDirection('back');
      } else {
        // Тот же уровень - смотрим на историю или считаем forward
        setDirection('forward');
      }

      prevPathRef.current = currentPath;
    }
  }, [location.pathname]);

  return direction;
};

export default useNavigationDirection;
